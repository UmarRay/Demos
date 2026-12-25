import {
  AppError, ORDER_STAGES, can, companyBySlug, computeTotals, dayOf, hideCosts, latest, limited, mine, nextNumber, open, owned, pct, publicLines, published, randomId, schemas as s, secured, versionTotals,
  type AuthedCtx, type Calc, type Company, type Ctx, type Customer, type Line, type Order, type Purchase, type Quote, type Store, type Supplier, type User,
} from '@sys/core'
import { z } from 'zod'
import { EFFECTS, LOOKS, NO_HOURS, PHASE, PHASES, ROOMS, type Bundle, type Catalog, type Item, type Phase, type Plan, type Rates, type Trade } from './catalog'
import { engineer, partsOf, priceLine, soldHours, tradeOf } from './engine'
import { bundleInput, hours, lineInput, type LineInput } from './input'
import type { Change, Device, Review, Stock, StockMove, Task, Ticket, Time } from './records'

export const EMPTY_RATES: Omit<Rates, 'id' | 'companyId'> = {
  labour: { design: { price: 0, cost: 0 }, install: { price: 0, cost: 0 }, program: { price: 0, cost: 0 }, manage: { price: 0, cost: 0 } },
  extras: [], marginPct: 35, schedule: [{ name: { ar: 'عند التسليم', en: 'On handover' }, pct: 100, stage: 'installed' }],
}
export const readCatalog = (store: Store, companyId: string): Catalog => ({
  trades: store.list<Trade>('trades', companyId).sort((a, b) => a.order - b.order),
  items: store.list<Item>('items', companyId), bundles: store.list<Bundle>('bundles', companyId), plans: store.list<Plan>('plans', companyId),
  rates: store.get<Rates>('rates', companyId) ?? { ...EMPTY_RATES, id: companyId, companyId },
})
/** Everyone in the company sees prices and hours. Purchase cost and margin need the costs permission. */
export const withoutCosts = (c: Catalog): Catalog => ({
  ...c, items: c.items.map(i => ({ ...i, cost: 0 })), plans: c.plans.map(p => ({ ...p, cost: 0 })),
  rates: { ...c.rates, marginPct: 0, extras: c.rates.extras.map(x => ({ ...x, costPct: 0 })), labour: Object.fromEntries(PHASES.map(p => [p, { price: c.rates.labour[p].price, cost: 0 }])) as Rates['labour'] },
})
const PROJECT = ['orders', 'sales'] as const
/** A technician works on every project of the company; a salesperson only on their own. */
const project = (ctx: AuthedCtx, id: string) => owned<Order>(ctx, 'orders', id, can(ctx.user.role, 'orders'))
const now = (ctx: Ctx) => ctx.now.toISOString()
const listFor = <T extends { companyId: string; id: string; orderId: string }>(ctx: { store: Store }, coll: string, o: Order) => ctx.store.list<T>(coll, o.companyId).filter(x => x.orderId === o.id)

// ---------- change orders ----------
/** The project as it will be once a change is accepted. Returned equipment is credited at the price the customer paid, after their discount. */
export function applyChange(store: Store, o: Order, c: Pick<Change, 'lines' | 'returns' | 'feePct'>) {
  const v = store.get<Quote>('quotes', o.quoteId)!.versions.find(x => x.n === o.versionN)!
  const first = versionTotals(v)
  const rate = first.subtotal ? first.discount / first.subtotal : 0
  const added = new Set(listFor<Change>({ store }, 'changes', o).filter(x => x.status === 'approved').flatMap(x => x.lines.map(l => l.id)))
  let discount = o.totals.discount, credit = 0
  const lines = structuredClone(o.lines)
  for (const r of c.returns) {
    const l = lines.find(x => x.id === r.lineId)
    if (!l || l.qty < r.qty) throw new AppError('stale', 409)
    const gross = l.calc.unitPrice * r.qty
    const off = added.has(l.id) ? 0 : Math.round(gross * rate)
    l.qty -= r.qty; discount -= off; credit += gross - off
  }
  const fee = pct(credit, c.feePct)
  const label = { ar: 'رسم إرجاع أجهزة', en: 'Restocking fee' }
  const extra: Line[] = fee ? [{ id: randomId(), room: '', qty: 1, status: 'included', note: '', input: { type: 'custom', title: label.ar, price: fee, cost: 0, tradeId: '' }, calc: { title: label, unitPrice: fee, unitCost: 0, specs: [], problems: [], materials: [], breakdown: [{ label, qty: 1, unit: 'pc', rate: fee, amount: fee, cost: 0, tag: 'other' }] } }] : []
  const after = [...lines.filter(l => l.qty > 0), ...c.lines, ...extra]
  const totals = computeTotals(after.map(l => ({ ...l, unitPrice: l.calc.unitPrice, unitCost: l.calc.unitCost })), { kind: 'amount', value: Math.max(0, discount) }, v.rules, after.map(l => l.id))
  return { lines: after, totals: { ...totals, deposit: o.totals.deposit }, credit, fee, delta: totals.total - o.totals.total, cost: totals.cost - o.totals.cost }
}
/** What a change adds or takes off. A decided change keeps the amount that was decided. */
function changeView(store: Store, o: Order, c: Change) {
  const returned = c.returns.map(r => { const l = o.lines.find(x => x.id === r.lineId); return { ...r, title: l?.calc.title ?? r.title, room: l?.room ?? r.room } })
  if (c.outcome) return { ...c.outcome, returned, stale: false }
  try {
    const { credit, fee, delta, cost } = applyChange(store, o, c)
    return { credit, fee, delta, cost, returned, stale: false }
  } catch { return { credit: 0, fee: 0, delta: 0, cost: 0, returned, stale: true } }
}
/** Links the stored order's materials for lines added after the supplier orders were made. */
function buyExtra(ctx: Ctx, o: Order, lines: Line[]) {
  const by = new Map<string, Purchase['items']>()
  for (const l of lines) for (const m of l.calc.materials) by.set(m.supplierId, [...(by.get(m.supplierId) ?? []), { label: m.label, unit: m.unit, qty: m.qty * l.qty }])
  for (const [supplierId, items] of by) ctx.store.put<Purchase>('purchases', { id: randomId(), companyId: o.companyId, number: nextNumber({ store: ctx.store, company: ctx.store.get<Company>('companies', o.companyId) }, 'P'), orderId: o.id, supplierId, status: 'draft', createdAt: now(ctx), items })
}
function decide(ctx: Ctx, c: Change, approve: boolean, by: string, signature?: string, reason = '') {
  const o = ctx.store.get<Order>('orders', c.orderId)!
  if (c.status !== 'sent' || o.stage === 'installed') throw new AppError('locked', 409)
  if (!approve) { ctx.store.put<Change>('changes', { ...c, status: 'declined', decidedAt: now(ctx), signedBy: by, reason }); ctx.log('change.declined', c.number); return }
  const { lines, totals, credit, fee, delta, cost } = applyChange(ctx.store, o, c)
  ctx.store.put('orders', { ...o, lines, totals })
  ctx.store.put<Change>('changes', { ...c, status: 'approved', decidedAt: now(ctx), signedBy: by, signature, outcome: { credit, fee, delta, cost } })
  if (ctx.store.list<Purchase>('purchases', o.companyId).some(p => p.orderId === o.id)) buyExtra(ctx, o, c.lines)
  if (listFor(ctx, 'devices', o).length) syncDevices(ctx, { ...o, lines })
  ctx.log('change.approved', c.number)
}

// ---------- installed equipment ----------
/** One record per tracked piece. Records that already carry a serial number or an install date are never removed. */
function syncDevices(ctx: Ctx, o: Order) {
  const cat = readCatalog(ctx.store, o.companyId)
  const have = listFor<Device>(ctx, 'devices', o)
  const want = new Map<string, { line: Line; item: Item; n: number }>()
  for (const line of o.lines) if (line.status !== 'internal') for (const { item, qty } of partsOf(cat, line.input as LineInput)) if (item.tracked) {
    const key = `${line.id} ${item.id}`
    want.set(key, { line, item, n: (want.get(key)?.n ?? 0) + qty * line.qty })
  }
  for (const [key, w] of want) {
    const here = have.filter(d => `${d.lineId} ${d.itemId}` === key).length
    for (let i = here; i < w.n; i++) ctx.store.put<Device>('devices', { id: randomId(), companyId: o.companyId, orderId: o.id, customerId: o.customerId, lineId: w.line.id, itemId: w.item.id, name: w.item.name, model: `${w.item.brand} ${w.item.sku}`.trim(), look: w.item.look, room: w.line.room, serial: '', note: '', installedAt: '', warrantyMonths: w.item.warrantyMonths })
  }
  const seen = new Map<string, number>()
  for (const d of have.sort((a, b) => Number(!a.serial && !a.installedAt) - Number(!b.serial && !b.installedAt))) {
    const key = `${d.lineId} ${d.itemId}`, n = (seen.get(key) ?? 0) + 1
    seen.set(key, n)
    if (n > (want.get(key)?.n ?? 0) && !d.serial && !d.installedAt) ctx.store.del('devices', d.id)
  }
}
export const warrantyEnd = (d: Pick<Device, 'installedAt' | 'warrantyMonths'>) => {
  if (!d.installedAt || !d.warrantyMonths) return ''
  const [y, m, day] = d.installedAt.split('-').map(Number)
  const last = new Date(y, m - 1 + d.warrantyMonths + 1, 0).getDate()
  return dayOf(new Date(y, m - 1 + d.warrantyMonths, Math.min(day, last)))
}
/** The day the service plan in a project runs out, counted from handover. Empty until then. */
function planOf(store: Store, o: Order) {
  const line = o.lines.find(l => (l.input as LineInput).type === 'plan')
  if (!line) return null
  const months = (line.input as Extract<LineInput, { type: 'plan' }>).months
  const start = o.history.findLast(h => h.stage === 'installed')?.at
  return { name: line.calc.title, months, until: start && o.stage === 'installed' ? warrantyEnd({ installedAt: dayOf(new Date(start)), warrantyMonths: months }) : '' }
}
const covered = (store: Store, o: Order, d: Device | undefined, today: string) => (!!d && warrantyEnd(d) >= today) || (planOf(store, o)?.until ?? '') >= today

/** The first payment, then the balance by the company's schedule. Payments fill the steps in order. */
export function paymentSteps(o: Order, rates: Rates) {
  const { total, deposit } = o.totals
  const paid = o.payments.reduce((n, p) => n + p.amount, 0)
  const rest = total - Math.min(deposit, total)
  let given = 0
  const steps = [{ name: { ar: 'الدفعة الأولى', en: 'First payment' }, amount: Math.min(deposit, total), stage: 'confirmed' as Order['stage'] }, ...rates.schedule.map((x, i) => {
    const amount = i === rates.schedule.length - 1 ? rest - given : pct(rest, x.pct)
    given += amount
    return { name: x.name, amount, stage: x.stage }
  })].filter(x => x.amount !== 0)
  let before = 0
  return steps.map(x => {
    before += x.amount
    return { ...x, state: paid >= before ? 'paid' as const : ORDER_STAGES.indexOf(o.stage) >= ORDER_STAGES.indexOf(x.stage) ? 'due' as const : 'later' as const }
  })
}
const progress = (tasks: Task[]) => { const all = tasks.reduce((n, x) => n + (x.hours || 1), 0); return all ? Math.round((tasks.filter(x => x.done).reduce((n, x) => n + (x.hours || 1), 0) / all) * 100) : null }

// ---------- what the browser may send ----------
const n = z.number().min(0).max(100_000)
const item = z.object({
  id: s.id.optional(), name: s.name2, about: s.text, brand: s.short, sku: s.short, tradeId: s.id, supplierId: s.id, look: z.enum(LOOKS), price: s.money, cost: s.money, active: z.boolean(), hours, tracked: z.boolean(),
  tech: z.object({ watts: n, units: n, unitsOut: n, ports: n, portsOut: n, poe: n, poeOut: n }), warrantyMonths: z.number().int().min(0).max(240),
})
const bundle = z.object({
  id: s.id.optional(), name: s.name2, about: s.text, tradeId: s.id, look: z.enum(LOOKS), discountPct: s.percent, active: z.boolean(), isPublic: z.boolean(), effect: z.enum(EFFECTS),
  parts: z.array(z.object({ itemId: s.id, qty: z.number().int().min(1).max(999) })).min(1).max(60), rooms: z.array(z.enum(ROOMS.map(r => r.id) as [string, ...string[]])).max(20),
})
const plan = z.object({ id: s.id.optional(), name: s.name2, about: s.text, monthly: s.money, cost: s.money, visitsPerYear: z.number().int().min(0).max(52), replyHours: z.number().int().min(1).max(720), active: z.boolean(), isPublic: z.boolean() })
const rate = z.object({ price: s.money, cost: s.money })
const rates = z.object({
  labour: z.object({ design: rate, install: rate, program: rate, manage: rate }), marginPct: z.number().min(0).max(95),
  extras: z.array(z.object({ id: s.id, name: s.name2, on: z.enum(['equipment', 'labour']), pct: s.percent, costPct: s.percent })).max(12),
  schedule: z.array(z.object({ name: s.name2, pct: s.percent, stage: z.enum(ORDER_STAGES) })).min(1).max(8).refine(l => Math.abs(l.reduce((a, x) => a + x.pct, 0) - 100) < 0.001, 'the steps must add up to 100'),
})
const changeLine = z.object({ id: s.id, room: s.short, qty: z.number().int().min(1).max(999), status: z.enum(['included', 'optional', 'draft', 'internal']), note: s.long, input: lineInput })
const minutes = z.number().int().min(1).max(24 * 60)

const putNew = <T extends { id: string; companyId: string }>(ctx: AuthedCtx, coll: string, i: object & { id?: string }, action: string, name: string) => {
  if (i.id) owned(ctx, coll, i.id)
  ctx.log(action, name)
  return ctx.store.put(coll, { ...i, id: i.id ?? randomId(), companyId: ctx.company.id } as unknown as T)
}
const person = (ctx: AuthedCtx, id: string | null) => { if (id && ctx.store.get<User>('users', id)?.companyId !== ctx.company.id) throw new AppError('not_found', 404) }
const fingerprint = (lines: Line[]) => JSON.stringify(lines.map(l => [l.room, l.qty, l.status, l.input]))
const ticketFor = (ctx: AuthedCtx, id: string) => owned<Ticket>(ctx, 'tickets', id, can(ctx.user.role, 'orders'))
/** The order behind a customer's private link. */
function byLink(ctx: Ctx, token: string) {
  const q = ctx.store.findBy<Quote>('quotes', 'token', token)
  const company = q && ctx.store.get<Company>('companies', q.companyId)
  if (!q || !published(q) || !company?.active) throw new AppError('not_found', 404)
  ctx.company = company
  return { q, company, o: ctx.store.list<Order>('orders', q.companyId).find(x => x.quoteId === q.id) }
}
const mustOrder = (o: Order | undefined) => { if (!o) throw new AppError('not_found', 404); return o }

export const smartMethods = {
  // ---------- catalog ----------
  'catalog.get': secured('user', s.none, ctx => {
    const c = readCatalog(ctx.store, ctx.company.id)
    return can(ctx.user.role, 'costs') ? c : withoutCosts(c)
  }),
  'items.save': secured('catalog', item, (ctx, i) => {
    owned<Supplier>(ctx, 'suppliers', i.supplierId); owned<Trade>(ctx, 'trades', i.tradeId)
    return putNew<Item>(ctx, 'items', i, 'item.saved', i.name.ar || i.name.en)
  }),
  /** Adds and updates items from a supplier's list, matched by model number. Hours and figures of known items stay as they are. */
  'items.import': secured('catalog', z.object({
    supplierId: s.id, tradeId: s.id, rows: z.array(z.object({ sku: s.need, brand: s.short, name: s.short, cost: s.money.nullable(), price: s.money.nullable() })).min(1).max(5000),
  }), (ctx, i) => {
    owned<Supplier>(ctx, 'suppliers', i.supplierId); owned<Trade>(ctx, 'trades', i.tradeId)
    const { items, rates } = readCatalog(ctx.store, ctx.company.id)
    const known = new Map(items.filter(x => x.supplierId === i.supplierId && x.sku).map(x => [x.sku.toLowerCase(), x]))
    let added = 0, changed = 0
    for (const r of i.rows) {
      const old = known.get(r.sku.toLowerCase())
      const cost = r.cost ?? old?.cost ?? 0
      const price = r.price ?? old?.price ?? Math.round(cost / (1 - rates.marginPct / 100))
      if (old && old.cost === cost && old.price === price) continue
      const next: Item = old ? { ...old, cost, price } : {
        id: randomId(), companyId: ctx.company.id, name: { ar: r.name || r.sku, en: r.name || r.sku }, about: { ar: '', en: '' }, brand: r.brand, sku: r.sku, tradeId: i.tradeId, supplierId: i.supplierId, look: 'hub', price, cost,
        active: true, hours: { ...NO_HOURS }, tech: { watts: 0, units: 0, unitsOut: 0, ports: 0, portsOut: 0, poe: 0, poeOut: 0 }, tracked: false, warrantyMonths: 0,
      }
      old ? changed++ : added++
      known.set(r.sku.toLowerCase(), ctx.store.put<Item>('items', next))
    }
    ctx.log('prices.imported', ctx.store.get<Supplier>('suppliers', i.supplierId)!.name)
    return { added, changed }
  }),
  'bundles.save': secured('catalog', bundle, (ctx, i) => {
    owned<Trade>(ctx, 'trades', i.tradeId)
    for (const p of i.parts) owned<Item>(ctx, 'items', p.itemId)
    return putNew<Bundle>(ctx, 'bundles', i, 'bundle.saved', i.name.ar || i.name.en)
  }),
  'plans.save': secured('catalog', plan, (ctx, i) => putNew<Plan>(ctx, 'plans', i, 'plan.saved', i.name.ar || i.name.en)),
  'trades.save': secured('catalog', z.object({ id: s.id.optional(), name: s.name2, color: z.string().regex(/^#[0-9a-f]{6}$/i), order: z.number().int().min(0).max(999) }), (ctx, i) => putNew<Trade>(ctx, 'trades', i, 'trade.saved', i.name.ar || i.name.en)),
  'rates.save': secured('catalog', rates, (ctx, i) => { ctx.log('rates.saved', ''); return ctx.store.put<Rates>('rates', { ...i, id: ctx.company.id, companyId: ctx.company.id }) }),

  // ---------- engineering check of a quote ----------
  'review.get': secured('sales', z.object({ quoteId: s.id }), (ctx, i) => {
    const v = latest(owned<Quote>(ctx, 'quotes', i.quoteId))
    const r = ctx.store.get<Review>('reviews', i.quoteId)
    return { result: engineer(readCatalog(ctx.store, ctx.company.id), v.lines.filter(l => l.status !== 'optional')), review: r ? { by: r.by, at: r.at, note: r.note, current: r.print === fingerprint(v.lines) } : null }
  }),
  'review.sign': secured('orders', z.object({ quoteId: s.id, note: s.long }), (ctx, i) => {
    const q = owned<Quote>(ctx, 'quotes', i.quoteId, true)
    ctx.store.put<Review>('reviews', { id: q.id, companyId: q.companyId, by: ctx.user.name, at: now(ctx), note: i.note, print: fingerprint(latest(q).lines) })
    ctx.log('quote.reviewed', q.number)
  }),

  // ---------- project ----------
  'project.get': secured([...PROJECT], z.object({ id: s.id }), (ctx, i) => {
    const o = project(ctx, i.id)
    const cat = readCatalog(ctx.store, ctx.company.id)
    const sales = can(ctx.user.role, 'sales'), costs = can(ctx.user.role, 'costs')
    const tasks = listFor<Task>(ctx, 'tasks', o), time = listFor<Time>(ctx, 'time', o)
    const names = new Map(ctx.store.list<User>('users', ctx.company.id).map(u => [u.id, u.name]))
    const v = ctx.store.get<Quote>('quotes', o.quoteId)!.versions.find(x => x.n === o.versionN)!
    const changes = listFor<Change>(ctx, 'changes', o)
    const moved = new Set(changes.filter(c => c.status !== 'declined').flatMap(c => c.lines.map(l => l.id)))
    const spent = { ...NO_HOURS }
    for (const x of time) if (x.mins) spent[x.phase] += x.mins / 60
    const group = (key: (l: Line, tag: string) => string) => {
      const m = new Map<string, { key: string; price: number; cost: number }>()
      for (const l of o.lines) for (const r of l.calc.breakdown) {
        const k = key(l, r.tag ?? 'other'), g = m.get(k) ?? { key: k, price: 0, cost: 0 }
        if (l.status !== 'internal') g.price += r.amount * l.qty
        g.cost += r.cost * l.qty
        m.set(k, g)
      }
      return [...m.values()].sort((a, b) => b.price - a.price)
    }
    const plannedLabour = o.lines.reduce((n, l) => n + l.calc.breakdown.filter(r => PHASES.includes(r.tag as Phase)).reduce((k, r) => k + r.cost * l.qty, 0), 0)
    return {
      tasks: tasks.sort((a, b) => Number(a.done) - Number(b.done) || PHASES.indexOf(a.phase) - PHASES.indexOf(b.phase)), progress: progress(tasks),
      sold: soldHours(o.lines), spent, time: time.sort((a, b) => b.day.localeCompare(a.day) || b.id.localeCompare(a.id)).map(({ rate: _, ...x }) => ({ ...x, name: names.get(x.userId) ?? '' })),
      devices: listFor<Device>(ctx, 'devices', o).map(d => ({ ...d, until: warrantyEnd(d) })), plan: planOf(ctx.store, o),
      steps: sales ? paymentSteps(o, cat.rates) : [],
      options: sales ? v.lines.filter(l => l.status === 'optional' && !v.picked.includes(l.id) && !moved.has(l.id)).map(l => ({ id: l.id, title: l.calc.title, room: l.room, qty: l.qty, price: l.calc.unitPrice })) : [],
      changes: sales ? changes.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(c => {
        const { cost, ...view } = changeView(ctx.store, o, c)
        const { outcome: _, ...rest } = c
        return { ...rest, lines: costs ? c.lines : c.lines.map(l => ({ ...l, input: hide(l.input), calc: hideCosts(l.calc) })), ...view, cost: costs ? cost : null }
      }) : [],
      profit: costs ? {
        rooms: group(l => l.room), trades: group(l => tradeOf(cat, l.input as LineInput)), kinds: group((_, tag) => tag), net: o.totals.net, cost: o.totals.cost, margin: o.totals.margin, discount: o.totals.discount,
        plannedLabour, spentLabour: Math.round(time.reduce((k, x) => k + (x.mins / 60) * x.rate, 0)),
      } : null,
    }
  }),
  /** One task per room and kind of work, from the hours that were sold. Running it again adds only what is missing. */
  'tasks.plan': secured('orders', z.object({ orderId: s.id }), (ctx, i) => {
    const o = project(ctx, i.orderId)
    const have = new Set(listFor<Task>(ctx, 'tasks', o).map(x => `${x.phase} ${x.room}`))
    for (const room of new Set(o.lines.map(l => l.room))) {
      const h = soldHours(o.lines.filter(l => l.room === room))
      for (const phase of PHASES) if (h[phase] && !have.has(`${phase} ${room}`)) ctx.store.put<Task>('tasks', {
        id: randomId(), companyId: o.companyId, orderId: o.id, phase, room, hours: h[phase], userId: null, due: '', done: false, doneAt: '', doneBy: '', note: '',
        title: room ? { ar: `${PHASE[phase].ar}: ${room}`, en: `${PHASE[phase].en}: ${room}` } : PHASE[phase],
      })
    }
  }),
  'tasks.save': secured('orders', z.object({ id: s.id.optional(), orderId: s.id, title: s.name2, phase: z.enum(PHASES), room: s.short, hours: z.number().min(0).max(999), userId: s.id.nullable(), due: s.day.or(z.literal('')), note: s.long }), (ctx, i) => {
    project(ctx, i.orderId); person(ctx, i.userId)
    const old = i.id ? owned<Task>(ctx, 'tasks', i.id) : undefined
    if (old && old.orderId !== i.orderId) throw new AppError('invalid', 422)
    return ctx.store.put<Task>('tasks', { done: false, doneAt: '', doneBy: '', ...old, ...i, id: old?.id ?? randomId(), companyId: ctx.company.id })
  }),
  'tasks.done': secured('orders', z.object({ id: s.id, done: z.boolean() }), (ctx, i) => {
    const x = owned<Task>(ctx, 'tasks', i.id)
    ctx.store.put<Task>('tasks', { ...x, done: i.done, doneAt: i.done ? now(ctx) : '', doneBy: i.done ? ctx.user.name : '' })
  }),
  'tasks.remove': secured('orders', z.object({ id: s.id }), (ctx, i) => { owned<Task>(ctx, 'tasks', i.id); ctx.store.del('tasks', i.id) }),
  'tasks.mine': secured('orders', s.none, ctx => {
    const orders = new Map(ctx.store.list<Order>('orders', ctx.company.id).map(o => [o.id, o])), who = new Map(ctx.store.list<Customer>('customers', ctx.company.id).map(c => [c.id, c]))
    return ctx.store.list<Task>('tasks', ctx.company.id).filter(x => !x.done && (x.userId === ctx.user.id || (can(ctx.user.role, 'sales.all') && x.userId))).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
      .flatMap(x => { const o = orders.get(x.orderId), c = o && who.get(o.customerId); return o ? [{ ...x, number: o.number, customer: c?.name ?? '', address: c?.address ?? '' }] : [] })
  }),

  // ---------- time ----------
  'time.now': secured('orders', s.none, ctx => {
    const x = ctx.store.list<Time>('time', ctx.company.id).find(y => y.userId === ctx.user.id && y.started)
    const o = x && ctx.store.get<Order>('orders', x.orderId)
    return x ? { id: x.id, orderId: x.orderId, number: o?.number ?? '', phase: x.phase, started: x.started } : null
  }),
  'time.start': secured('orders', z.object({ orderId: s.id, phase: z.enum(PHASES) }), (ctx, i) => {
    const o = project(ctx, i.orderId)
    if (ctx.store.list<Time>('time', ctx.company.id).some(x => x.userId === ctx.user.id && x.started)) throw new AppError('clock_running', 409)
    ctx.store.put<Time>('time', { id: randomId(), companyId: o.companyId, orderId: o.id, userId: ctx.user.id, phase: i.phase, day: dayOf(ctx.now), mins: 0, started: now(ctx), note: '', rate: readCatalog(ctx.store, o.companyId).rates.labour[i.phase].cost })
  }),
  'time.stop': secured('orders', z.object({ note: s.long }), (ctx, i) => {
    const x = ctx.store.list<Time>('time', ctx.company.id).find(y => y.userId === ctx.user.id && y.started)
    if (!x) return
    const mins = Math.round((ctx.now.getTime() - Date.parse(x.started)) / 60_000)
    if (mins < 1) ctx.store.del('time', x.id)
    else ctx.store.put<Time>('time', { ...x, started: '', note: i.note, mins: Math.min(mins, 24 * 60) })
  }),
  'time.add': secured('orders', z.object({ orderId: s.id, phase: z.enum(PHASES), day: s.day, mins: minutes, note: s.long }), (ctx, i) => {
    const o = project(ctx, i.orderId)
    if (i.day > dayOf(ctx.now)) throw new AppError('invalid', 422)
    ctx.store.put<Time>('time', { ...i, id: randomId(), companyId: o.companyId, userId: ctx.user.id, started: '', rate: readCatalog(ctx.store, o.companyId).rates.labour[i.phase].cost })
  }),
  'time.remove': secured('orders', z.object({ id: s.id }), (ctx, i) => {
    const x = owned<Time>(ctx, 'time', i.id)
    if (x.userId !== ctx.user.id && !can(ctx.user.role, 'sales.all')) throw new AppError('forbidden', 403)
    ctx.store.del('time', x.id)
  }),

  // ---------- changes after approval ----------
  /** Opens a change, optionally starting from options the customer left out of the quote. */
  'changes.create': secured('sales', z.object({ orderId: s.id, name: s.need, options: z.array(s.id).max(300) }), (ctx, i) => {
    const o = owned<Order>(ctx, 'orders', i.orderId)
    if (o.stage === 'installed') throw new AppError('locked', 409)
    const v = ctx.store.get<Quote>('quotes', o.quoteId)!.versions.find(x => x.n === o.versionN)!
    const used = new Set([...o.lines, ...listFor<Change>(ctx, 'changes', o).filter(c => c.status !== 'declined').flatMap(c => c.lines)].map(l => l.id))
    const lines = v.lines.filter(l => l.status === 'optional' && i.options.includes(l.id) && !used.has(l.id)).map((l): Line => ({ ...l, status: 'included' }))
    ctx.store.put<Change>('changes', { id: randomId(), companyId: o.companyId, orderId: o.id, ownerId: o.ownerId, number: nextNumber(ctx, 'C'), name: i.name, note: '', status: 'draft', lines, returns: [], feePct: 0, createdAt: now(ctx) })
  }),
  'changes.save': secured('sales', z.object({ id: s.id, name: s.need, note: s.long, feePct: s.percent, lines: z.array(changeLine).max(200), returns: z.array(z.object({ lineId: s.id, qty: z.number().int().min(1).max(999) })).max(200) }), (ctx, i) => {
    const c = owned<Change>(ctx, 'changes', i.id)
    if (c.status !== 'draft') throw new AppError('locked', 409)
    const o = owned<Order>(ctx, 'orders', c.orderId)
    if (new Set(i.returns.map(r => r.lineId)).size !== i.returns.length) throw new AppError('invalid', 422)
    const cat = readCatalog(ctx.store, ctx.company.id), before = new Map(c.lines.map(l => [l.id, l])), taken = new Set(o.lines.map(l => l.id))
    const lines = i.lines.map((l): Line => {
      if (taken.has(l.id)) throw new AppError('invalid', 422)
      const old = before.get(l.id)
      const input = !can(ctx.user.role, 'costs') && 'cost' in l.input ? { ...l.input, cost: old && (old.input as LineInput).type === 'custom' ? (old.input as { cost: number }).cost : 0 } : l.input
      const same = old && JSON.stringify(old.input) === JSON.stringify(input)
      // The customer decides on a change as a whole, so it has no options inside it.
      return { ...l, status: l.status === 'internal' ? 'internal' : 'included', input, calc: same ? old.calc : priceLine(cat, input) }
    })
    const returns = i.returns.map(r => { const l = o.lines.find(x => x.id === r.lineId); if (!l || l.qty < r.qty) throw new AppError('stale', 409); return { ...r, title: l.calc.title, room: l.room } })
    ctx.store.put<Change>('changes', { ...c, name: i.name, note: i.note, feePct: i.feePct, lines, returns })
  }),
  'changes.send': secured('sales', z.object({ id: s.id }), (ctx, i) => {
    const c = owned<Change>(ctx, 'changes', i.id)
    const o = ctx.store.get<Order>('orders', c.orderId)!
    if (c.status !== 'draft' || o.stage === 'installed') throw new AppError('locked', 409)
    if (!c.lines.some(l => l.status === 'included') && !c.returns.length) throw new AppError('empty', 409)
    if (c.lines.some(l => l.calc.problems.length)) throw new AppError('has_problems', 409)
    applyChange(ctx.store, o, c)
    ctx.store.put<Change>('changes', { ...c, status: 'sent', sentAt: now(ctx) })
    ctx.log('change.sent', c.number)
  }),
  /** Takes a change back to edit it, before the customer decides. */
  'changes.recall': secured('sales', z.object({ id: s.id }), (ctx, i) => {
    const c = owned<Change>(ctx, 'changes', i.id)
    if (c.status !== 'sent') throw new AppError('locked', 409)
    ctx.store.put<Change>('changes', { ...c, status: 'draft', sentAt: undefined })
  }),
  'changes.remove': secured('sales', z.object({ id: s.id }), (ctx, i) => {
    if (owned<Change>(ctx, 'changes', i.id).status !== 'draft') throw new AppError('locked', 409)
    ctx.store.del('changes', i.id)
  }),
  /** For customers who agree by phone or on site. */
  'changes.approve': secured('sales', z.object({ id: s.id, by: s.need }), (ctx, i) => decide(ctx, owned<Change>(ctx, 'changes', i.id), true, i.by)),

  // ---------- installed equipment ----------
  'devices.sync': secured('orders', z.object({ orderId: s.id }), (ctx, i) => syncDevices(ctx, project(ctx, i.orderId))),
  'devices.save': secured('orders', z.object({ id: s.id, serial: s.short, room: s.short, note: s.long, installedAt: s.day.or(z.literal('')) }), (ctx, i) => {
    const d = owned<Device>(ctx, 'devices', i.id)
    if (i.serial && ctx.store.list<Device>('devices', d.companyId).some(x => x.id !== d.id && x.model === d.model && x.serial.toLowerCase() === i.serial.toLowerCase())) throw new AppError('serial_used', 409)
    ctx.store.put<Device>('devices', { ...d, ...i })
  }),

  // ---------- service ----------
  'tickets.list': secured([...PROJECT], s.none, ctx => {
    const all = ctx.store.list<Ticket>('tickets', ctx.company.id)
    const who = new Map(ctx.store.list<Customer>('customers', ctx.company.id).map(c => [c.id, c])), orders = new Map(ctx.store.list<Order>('orders', ctx.company.id).map(o => [o.id, o])), devices = new Map(ctx.store.list<Device>('devices', ctx.company.id).map(d => [d.id, d]))
    return (can(ctx.user.role, 'orders') ? all : mine(ctx, all)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(x => {
      const c = who.get(x.customerId), d = devices.get(x.deviceId ?? '')
      return { ...x, customer: c?.name ?? '', phone: c?.phone ?? '', address: c?.address ?? '', order: orders.get(x.orderId)?.number ?? '', device: d ? { name: d.name, room: d.room, model: d.model, serial: d.serial } : null }
    })
  }),
  'tickets.create': secured([...PROJECT], z.object({ orderId: s.id, deviceId: s.id.nullable(), text: s.long.min(1) }), (ctx, i) => openTicket(ctx, project(ctx, i.orderId), i.deviceId, i.text, 'staff', ctx.user.name)),
  'tickets.save': secured([...PROJECT], z.object({ id: s.id, status: z.enum(['open', 'scheduled', 'done']), userId: s.id.nullable(), visitId: s.id.nullable() }), (ctx, i) => {
    const x = ticketFor(ctx, i.id)
    person(ctx, i.userId)
    if (i.visitId) owned(ctx, 'appointments', i.visitId)
    if (x.status !== i.status) ctx.log(`ticket.${i.status}`, x.number)
    ctx.store.put<Ticket>('tickets', { ...x, ...i })
  }),
  'tickets.reply': secured([...PROJECT], z.object({ id: s.id, text: s.long.min(1) }), (ctx, i) => {
    const x = ticketFor(ctx, i.id)
    ctx.store.put<Ticket>('tickets', { ...x, messages: [...x.messages, { at: now(ctx), from: 'staff', by: ctx.user.name, text: i.text }] })
  }),

  // ---------- stock ----------
  'stock.list': secured('orders', s.none, ctx => {
    const names = new Map(ctx.store.list<Item>('items', ctx.company.id).map(x => [x.id, x])), orders = new Map(ctx.store.list<Order>('orders', ctx.company.id).map(o => [o.id, o.number]))
    return {
      stock: ctx.store.list<Stock>('stock', ctx.company.id).flatMap(x => { const it = names.get(x.itemId); return it ? [{ ...x, name: it.name, model: `${it.brand} ${it.sku}`.trim(), look: it.look }] : [] }),
      moves: ctx.store.list<StockMove>('stockMoves', ctx.company.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40).map(m => ({ ...m, name: names.get(m.itemId)?.name, order: orders.get(m.orderId ?? '') ?? '' })),
      orders: ctx.store.list<Order>('orders', ctx.company.id).filter(o => o.stage !== 'installed').map(o => ({ id: o.id, number: o.number })),
    }
  }),
  'stock.move': secured('orders', z.object({ itemId: s.id, place: s.need, change: z.number().int().min(-100_000).max(100_000).refine(x => x !== 0), orderId: s.id.nullable(), note: s.short }), (ctx, i) => {
    owned<Item>(ctx, 'items', i.itemId)
    if (i.orderId) project(ctx, i.orderId)
    const old = ctx.store.list<Stock>('stock', ctx.company.id).find(x => x.itemId === i.itemId && x.place === i.place)
    const qty = (old?.qty ?? 0) + i.change
    if (qty < 0) throw new AppError('no_stock', 409)
    ctx.store.put<Stock>('stock', { id: old?.id ?? randomId(), companyId: ctx.company.id, itemId: i.itemId, place: i.place, min: old?.min ?? 0, qty })
    ctx.store.put<StockMove>('stockMoves', { ...i, id: randomId(), companyId: ctx.company.id, at: now(ctx), by: ctx.user.name })
  }),
  'stock.min': secured('orders', z.object({ id: s.id, min: z.number().int().min(0).max(100_000) }), (ctx, i) => { ctx.store.put('stock', { ...owned<Stock>(ctx, 'stock', i.id), min: i.min }) }),

  // ---------- public site ----------
  'site.catalog': open(z.object({ slug: s.short }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    const cat = readCatalog(ctx.store, c.id)
    const show = c.settings.publicPrices
    return {
      trades: cat.trades.map(({ id, name, color }) => ({ id, name, color })),
      bundles: cat.bundles.filter(b => b.active && b.isPublic).map(b => {
        const calc = priceLine(cat, { type: 'bundle', bundleId: b.id })
        return calc.problems.length ? null : { id: b.id, name: b.name, about: b.about, tradeId: b.tradeId, look: b.look, rooms: b.rooms, effect: b.effect, price: show ? calc.unitPrice : null }
      }).filter(b => b !== null),
      plans: cat.plans.filter(p => p.active && p.isPublic).map(({ id, name, about, monthly, visitsPerYear, replyHours }) => ({ id, name, about, monthly: show ? monthly : null, visitsPerYear, replyHours })),
      /** Only what a picture on a customer's quote needs. */
      art: Object.fromEntries([...cat.items, ...cat.bundles].map(x => [x.id, { look: x.look, tradeId: x.tradeId }])),
    }
  }),
  'site.estimate': open(z.object({ slug: s.short, picks: z.array(z.object({ input: bundleInput, qty: z.number().int().min(1).max(50) })).max(100) }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    const cat = readCatalog(ctx.store, c.id)
    const sold = { ...cat, bundles: cat.bundles.filter(b => b.active && b.isPublic) }
    const calcs: [Calc, number][] = i.picks.map(p => [priceLine(sold, p.input), p.qty])
    if (calcs.some(([x]) => x.problems.length)) throw new AppError('invalid', 422)
    return { total: c.settings.publicPrices ? calcs.reduce((a, [x, qty]) => a + x.unitPrice * qty, 0) : null }
  }),
  /** The customer's side of a running project. */
  'site.project': open(z.object({ token: s.id }), (ctx, i) => {
    const { o } = byLink(ctx, i.token)
    if (!o) return null
    const today = dayOf(ctx.now), tasks = listFor<Task>(ctx, 'tasks', o)
    const visits = ctx.store.list<{ id: string; companyId: string; customerId: string; start: string; status: string; kind: 'measure' | 'install' | 'visit' }>('appointments', o.companyId)
    return {
      stage: o.stage, progress: progress(tasks), currency: o.currency, plan: planOf(ctx.store, o),
      phases: PHASES.map(p => { const l = tasks.filter(x => x.phase === p); return { phase: p, all: l.length, done: l.filter(x => x.done).length } }).filter(p => p.all),
      steps: paymentSteps(o, readCatalog(ctx.store, o.companyId).rates),
      visits: visits.filter(a => a.customerId === o.customerId && a.status === 'confirmed' && a.start.slice(0, 10) >= today).sort((a, b) => a.start.localeCompare(b.start)).map(a => ({ id: a.id, start: a.start, kind: a.kind })),
      changes: listFor<Change>(ctx, 'changes', o).filter(c => c.status !== 'draft').sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(c => {
        const { cost: _, returned, ...money } = changeView(ctx.store, o, c)
        return { id: c.id, number: c.number, name: c.name, note: c.note, status: c.status, lines: publicLines(c.lines), returned: returned.map(({ title, room, qty }) => ({ title, room, qty })), ...money, signedBy: c.signedBy, decidedAt: c.decidedAt }
      }),
      devices: listFor<Device>(ctx, 'devices', o).filter(d => d.installedAt).map(d => ({ id: d.id, name: d.name, model: d.model, look: d.look, room: d.room, serial: d.serial, installedAt: d.installedAt, until: warrantyEnd(d) })),
      tickets: listFor<Ticket>(ctx, 'tickets', o).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(({ id, number, deviceId, status, messages, createdAt }) => ({ id, number, deviceId, status, messages, createdAt })),
    }
  }),
  'site.changeDecide': limited(10, open(z.object({
    token: s.id, id: s.id, approve: z.boolean(), delta: z.number().int(), name: s.short, reason: s.long, signature: z.string().max(300_000).regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/).optional(),
  }), (ctx, i) => {
    const o = mustOrder(byLink(ctx, i.token).o)
    const c = ctx.store.get<Change>('changes', i.id)
    if (!c || c.orderId !== o.id || c.status === 'draft') throw new AppError('not_found', 404)
    if (i.approve && (!i.name || !i.signature)) throw new AppError('need_signature', 422)
    // The amount the customer saw is the amount they sign for.
    if (i.approve && c.status === 'sent' && changeView(ctx.store, o, c).delta !== i.delta) throw new AppError('stale', 409)
    decide(ctx, c, i.approve, i.name, i.signature, i.reason)
  })),
  'site.ticket': limited(5, open(z.object({ token: s.id, deviceId: s.id.nullable(), text: s.long.min(1).max(1000) }), (ctx, i) => {
    const { q, o } = byLink(ctx, i.token)
    if (listFor<Ticket>(ctx, 'tickets', mustOrder(o)).filter(x => x.status !== 'done').length >= 20) throw new AppError('invalid', 422)
    openTicket(ctx, o!, i.deviceId, i.text, 'customer', ctx.store.get<Customer>('customers', q.customerId)?.name ?? '')
  })),
  'site.ticketReply': limited(10, open(z.object({ token: s.id, id: s.id, text: s.long.min(1).max(1000) }), (ctx, i) => {
    const { q, o } = byLink(ctx, i.token)
    const x = ctx.store.get<Ticket>('tickets', i.id)
    if (!x || x.orderId !== mustOrder(o).id) throw new AppError('not_found', 404)
    if (x.messages.length >= 100) throw new AppError('invalid', 422)
    // An answer to a closed request opens it again.
    ctx.store.put<Ticket>('tickets', { ...x, status: x.status === 'done' ? 'open' : x.status, messages: [...x.messages, { at: now(ctx), from: 'customer', by: ctx.store.get<Customer>('customers', q.customerId)?.name ?? '', text: i.text }] })
  })),
}
const hide = (input: unknown) => (input && typeof input === 'object' && 'cost' in input ? { ...input, cost: 0 } : input)

function openTicket(ctx: Ctx, o: Order, deviceId: string | null, text: string, from: 'staff' | 'customer', by: string) {
  const d = deviceId ? ctx.store.get<Device>('devices', deviceId) : undefined
  if (deviceId && d?.orderId !== o.id) throw new AppError('not_found', 404)
  const x = ctx.store.put<Ticket>('tickets', {
    id: randomId(), companyId: o.companyId, number: nextNumber(ctx, 'S'), orderId: o.id, customerId: o.customerId, ownerId: o.ownerId, deviceId, status: 'open', userId: null, visitId: null,
    covered: covered(ctx.store, o, d, dayOf(ctx.now)), createdAt: now(ctx), messages: [{ at: now(ctx), from, by, text }],
  })
  ctx.log('ticket.open', x.number)
  return { id: x.id }
}
