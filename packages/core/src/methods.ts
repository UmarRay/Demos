import { z } from 'zod'
import { open, secured, slow, type AuthedCtx, type Ctx, type System } from './api'
import { checkPassword, hashPassword, hashToken } from './auth'
import { AppError, addDays, dayOf, pad, randomId } from './base'
import {
  ORDER_STAGES, STAGES, VISIT_KINDS, VISIT_STATUS,
  type Activity, type Appointment, type Company, type Customer, type Line, type Order, type PublicUser, type Purchase,
  type Quote, type QuoteVersion, type Session, type Settings, type Supplier, type User,
} from './model'
import { can } from './permissions'
import { hideCosts, isExpired, keepCost, latest, mine, orderFor, owned, publicLines, published, quoteFor, stateOf, totalsFor, versionTotals } from './quotes'
import * as s from './schemas'
import { computeTotals, discountPct } from './totals'

const SESSION_DAYS = 14
export const DEFAULT_SETTINGS: Settings = {
  country: '', currency: 'USD', taxName: { ar: 'ضريبة', en: 'Tax' }, taxPct: 0, taxInclusive: false, unit: 'cm', lang: 'ar',
  phone: '', email: '', address: { ar: '', en: '' }, intro: { ar: '', en: '' }, terms: { ar: '', en: '' },
  depositPct: 50, validDays: 14, openHour: 9, closeHour: 18, visitMins: 60, daysOff: [5], publicPrices: true,
}

export function nextNumber(ctx: { store: Ctx['store']; company?: Company }, prefix: string) {
  const c = ctx.store.get<Company>('companies', ctx.company!.id)!
  c.counters[prefix] = (c.counters[prefix] ?? 1000) + 1
  ctx.store.put('companies', c)
  return `${prefix}-${c.counters[prefix]}`
}
const strip = ({ hash: _, ...u }: User): PublicUser => u
const rulesOf = (c: Company): QuoteVersion['rules'] => {
  const { taxPct, taxInclusive, depositPct, currency, taxName, terms } = c.settings
  return { taxPct, taxInclusive, depositPct, currency, taxName, terms }
}
const newVersion = (n: number, ctx: Ctx, base?: QuoteVersion): QuoteVersion => ({
  n, status: 'draft', lines: base?.lines ?? [], discount: base?.discount ?? { kind: 'pct', value: 0 }, note: base?.note ?? '',
  rules: base?.rules ?? rulesOf(ctx.company!), picked: [], createdAt: ctx.now.toISOString(), views: 0,
})
export function draftQuote(ctx: Ctx, customerId: string, ownerId: string, lines: Line[]): Quote {
  return {
    id: randomId(), companyId: ctx.company!.id, number: nextNumber(ctx, 'Q'), customerId, ownerId, token: randomId(24),
    createdAt: ctx.now.toISOString(), versions: [{ ...newVersion(1, ctx), lines }], messages: [],
  }
}
function bumpStage(ctx: Ctx, customerId: string, stage: Customer['stage']) {
  const c = ctx.store.get<Customer>('customers', customerId)
  if (c && STAGES.indexOf(stage) > STAGES.indexOf(c.stage)) ctx.store.put('customers', { ...c, stage })
  else if (c && c.stage === 'lost') ctx.store.put('customers', { ...c, stage })
}

/** A customer's open work follows them when they move to another salesperson. */
function assign(ctx: Ctx, customer: Customer, ownerId: string) {
  ctx.store.put('customers', { ...customer, ownerId })
  for (const coll of ['quotes', 'orders']) {
    for (const r of ctx.store.list<Quote | Order>(coll, customer.companyId)) if (r.customerId === customer.id) ctx.store.put(coll, { ...r, ownerId })
  }
}

export function companyBySlug(ctx: Ctx, slug: string) {
  const c = ctx.store.findBy<Company>('companies', 'slug', slug)
  if (!c?.active) throw new AppError('not_found', 404)
  return c
}
const front = (c: Company) => {
  const { phone, email, address, intro, currency, unit, lang, publicPrices, country, openHour, closeHour, daysOff } = c.settings
  return { slug: c.slug, name: c.name, phone, email, address, intro, currency, unit, lang, publicPrices, country, openHour, closeHour, daysOff }
}

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const overlaps = (a: Appointment, start: string, mins: number) => {
  if (a.status === 'cancelled' || a.start.slice(0, 10) !== start.slice(0, 10)) return false
  const x = minutes(a.start.slice(11)), y = minutes(start.slice(11))
  return x < y + mins && y < x + a.mins
}
/** Free visit times on one day. As many visits fit at once as there are people who sell. */
export function freeSlots(ctx: Ctx, c: Company, date: string) {
  const { openHour, closeHour, visitMins, daysOff } = c.settings
  const today = dayOf(ctx.now)
  if (date < today || date > dayOf(addDays(ctx.now, 60)) || daysOff.includes(new Date(`${date}T12:00`).getDay())) return []
  const team = Math.max(1, ctx.store.list<User>('users', c.id).filter(u => u.active && u.role === 'sales').length)
  const booked = ctx.store.list<Appointment>('appointments', c.id)
  const out: string[] = []
  for (let m = openHour * 60; m + visitMins <= closeHour * 60; m += visitMins) {
    const hhmm = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
    if (date === today && m <= ctx.now.getHours() * 60 + ctx.now.getMinutes()) continue
    if (booked.filter(a => overlaps(a, `${date}T${hhmm}`, visitMins)).length < team) out.push(hhmm)
  }
  return out
}

function byToken(ctx: Ctx, token: string) {
  const q = ctx.store.findBy<Quote>('quotes', 'token', token)
  const v = q && published(q)
  const company = q && ctx.store.get<Company>('companies', q.companyId)
  if (!q || !v || !company?.active) throw new AppError('not_found', 404)
  return { q, v, company }
}

/** Approval locks the version and opens the order in the same step. */
function approve(system: System, ctx: Ctx, q: Quote, v: QuoteVersion, picked: string[], signedBy: string, signature?: string) {
  const options = v.lines.filter(l => l.status === 'optional').map(l => l.id)
  Object.assign(v, { status: 'approved', picked: picked.filter(p => options.includes(p)), decidedAt: ctx.now.toISOString(), signedBy, signature })
  q.versions = q.versions.filter(x => x.n <= v.n) // an unsent newer draft is void
  const lines = v.lines.filter(l => l.status === 'included' || l.status === 'internal' || v.picked.includes(l.id))
    .map(l => ({ ...l, calc: { ...l.calc, specs: l.calc.specs.filter(x => !x.offer) } }))
  const order: Order = {
    id: randomId(), companyId: q.companyId, number: nextNumber(ctx, 'O'), quoteId: q.id, versionN: v.n, customerId: q.customerId, ownerId: q.ownerId,
    createdAt: ctx.now.toISOString(), stage: 'confirmed', history: [{ at: ctx.now.toISOString(), by: signedBy, stage: 'confirmed' }],
    lines, totals: versionTotals(v), currency: v.rules.currency, due: system.due?.(ctx.store, q) ?? dayOf(addDays(ctx.now, 21)), payments: [], workNote: '',
  }
  ctx.store.put('orders', order)
  ctx.store.put('quotes', q)
  bumpStage(ctx, q.customerId, 'won')
  ctx.log('quote.approved', q.number)
  return order
}

const customerInput = z.object({
  id: s.id.optional(), name: s.need, phone: s.short, email: s.email, address: s.short, source: s.short,
  stage: z.enum(STAGES), ownerId: s.id.nullish(),
})
const lineShape = z.object({
  id: s.id, room: s.short, qty: z.number().int().min(1).max(999), status: z.enum(['included', 'optional', 'draft', 'internal']), note: s.long, input: z.unknown(),
})
const payment = z.object({ id: s.id, amount: z.number().int().min(1).max(1e12), method: z.enum(['cash', 'card', 'transfer']) })

export function coreMethods(system: System) {
  const price = (ctx: { store: Ctx['store']; company?: Company }, input: unknown) => {
    const p = system.lineInput.safeParse(input)
    if (!p.success) throw new AppError('invalid', 422, p.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; '))
    return system.price(ctx.store, ctx.company!, p.data)
  }
  /** Visitors choose from the catalog. Free lines, where a person types the price, are for staff. */
  const visitorInput = (raw: unknown) => {
    const p = (system.visitorInput ?? system.lineInput).safeParse(raw)
    if (!p.success || (p.data && typeof p.data === 'object' && ('price' in p.data || 'cost' in p.data))) throw new AppError('invalid', 422)
    return p.data as unknown
  }
  const names = (ctx: AuthedCtx) => new Map(ctx.store.list<Customer>('customers', ctx.company.id).map(c => [c.id, c.name]))
  const today = (ctx: Ctx) => dayOf(ctx.now)
  const row = (ctx: AuthedCtx, q: Quote, who: Map<string, string>) => {
    const v = latest(q)
    return {
      id: q.id, number: q.number, customerId: q.customerId, customer: who.get(q.customerId) ?? '', ownerId: q.ownerId, createdAt: q.createdAt,
      n: v.n, state: stateOf(v, today(ctx)), total: totalsFor(ctx, v).total, currency: v.rules.currency, sentAt: v.sentAt, validUntil: v.validUntil,
      viewedAt: v.viewedAt, waiting: q.messages.at(-1)?.from === 'customer',
    }
  }
  const people = (ctx: AuthedCtx) => ctx.store.list<User>('users', ctx.company.id).map(u => ({ id: u.id, name: u.name, role: u.role, active: u.active }))
  const checkPerson = (ctx: AuthedCtx, userId: string | null | undefined) => {
    if (userId && ctx.store.get<User>('users', userId)?.companyId !== ctx.company.id) throw new AppError('not_found', 404)
  }
  const startSession = async (ctx: Ctx, user: User) => {
    const token = randomId(40)
    ctx.store.put<Session>('sessions', { id: await hashToken(token), companyId: user.companyId, userId: user.id, expires: ctx.now.getTime() + SESSION_DAYS * 864e5 })
    ctx.session = token
    return strip(user)
  }

  return {
    // ---------- sign-in ----------
    'auth.me': open(s.none, ctx => ({
      demo: ctx.demo, user: ctx.user ? strip(ctx.user) : null,
      company: ctx.company ? { id: ctx.company.id, slug: ctx.company.slug, name: ctx.company.name, settings: ctx.company.settings } : null,
    })),
    'auth.login': slow(open(z.object({ email: s.need, password: z.string().max(200) }), async (ctx, i) => {
      const user = ctx.store.findBy<User>('users', 'email', i.email.toLowerCase())
      const ok = await checkPassword(i.password, user?.hash ?? `pbkdf2$600000$00$${'0'.repeat(64)}`)
      const company = user && ctx.store.get<Company>('companies', user.companyId)
      if (!ok || !user?.active || (user.role !== 'platform' && !company?.active)) throw new AppError('bad_login', 401)
      return startSession(ctx, user)
    })),
    /** Demo only: enter as a role without a password. */
    'auth.demo': slow(open(z.object({ role: z.enum(['owner', 'manager', 'sales', 'workshop', 'platform']) }), async (ctx, i) => {
      // Only the seeded people of the sample company, who have no password; never an account someone made.
      const home = i.role === 'platform' ? 'platform' : ctx.store.findBy<Company>('companies', 'slug', 'demo')?.id
      const user = ctx.demo && home ? ctx.store.list<User>('users', home).find(u => u.role === i.role && u.active && !u.hash) : undefined
      if (!user) throw new AppError('not_found', 404)
      return startSession(ctx, user)
    })),
    'auth.logout': open(s.none, ctx => { ctx.session = null }),

    // ---------- customers ----------
    'team.list': secured('user', s.none, people),
    'customers.list': secured('sales', s.none, ctx => mine(ctx, ctx.store.list<Customer>('customers', ctx.company.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
    'customers.get': secured('sales', z.object({ id: s.id }), (ctx, i) => {
      const customer = owned<Customer>(ctx, 'customers', i.id)
      const who = new Map([[customer.id, customer.name]])
      return {
        customer,
        quotes: mine(ctx, ctx.store.list<Quote>('quotes', ctx.company.id)).filter(q => q.customerId === i.id).map(q => row(ctx, q, who)),
        orders: mine(ctx, ctx.store.list<Order>('orders', ctx.company.id)).filter(o => o.customerId === i.id).map(o => orderFor(ctx, o)),
        visits: ctx.store.list<Appointment>('appointments', ctx.company.id).filter(a => a.customerId === i.id).sort((a, b) => b.start.localeCompare(a.start)),
      }
    }),
    'customers.save': secured('sales', customerInput, (ctx, { id, ownerId, ...i }) => {
      checkPerson(ctx, ownerId)
      const old = id ? owned<Customer>(ctx, 'customers', id) : undefined
      const c: Customer = {
        ...(old ?? { id: randomId(), companyId: ctx.company.id, notes: [], createdAt: ctx.now.toISOString(), ownerId: ctx.user.id }), ...i,
      }
      if (!old) ctx.log('customer.created', c.name)
      ctx.store.put('customers', c)
      if (can(ctx.user.role, 'sales.all') && ownerId && ownerId !== c.ownerId) { assign(ctx, c, ownerId); c.ownerId = ownerId }
      return c
    }),
    'customers.note': secured('sales', z.object({ id: s.id, text: s.long.min(1) }), (ctx, i) => {
      const c = owned<Customer>(ctx, 'customers', i.id)
      c.notes.unshift({ at: ctx.now.toISOString(), by: ctx.user.name, text: i.text })
      return ctx.store.put('customers', c)
    }),

    // ---------- appointments ----------
    'visits.list': secured(['sales', 'orders'], z.object({ from: s.day, to: s.day }), (ctx, i) => {
      const people = new Map(ctx.store.list<Customer>('customers', ctx.company.id).map(c => [c.id, c]))
      return ctx.store.list<Appointment>('appointments', ctx.company.id)
        .filter(a => a.start.slice(0, 10) >= i.from && a.start.slice(0, 10) <= i.to)
        .filter(a => can(ctx.user.role, 'sales.all') || a.userId === ctx.user.id || (can(ctx.user.role, 'sales') && people.get(a.customerId)?.ownerId === ctx.user.id))
        .sort((a, b) => a.start.localeCompare(b.start))
        .map(a => { const c = people.get(a.customerId); return { ...a, customer: c?.name ?? '', phone: c?.phone ?? '', address: c?.address ?? '' } })
    }),
    'visits.save': secured('sales', z.object({
      id: s.id.optional(), customerId: s.id, userId: s.id.nullable(), kind: z.enum(VISIT_KINDS), start: s.stamp,
      mins: z.number().int().min(15).max(480), status: z.enum(VISIT_STATUS), note: s.long,
    }), (ctx, i) => {
      const customer = owned<Customer>(ctx, 'customers', i.customerId)
      checkPerson(ctx, i.userId)
      const old = i.id ? owned<Appointment>(ctx, 'appointments', i.id) : undefined
      if (old && old.customerId !== i.customerId) throw new AppError('invalid', 422)
      const others = ctx.store.list<Appointment>('appointments', ctx.company.id).filter(a => a.id !== i.id && a.userId === i.userId)
      if (i.userId && i.status !== 'cancelled' && others.some(a => overlaps(a, i.start, i.mins))) throw new AppError('busy', 409)
      if (!customer.ownerId && i.userId) assign(ctx, customer, i.userId)
      bumpStage(ctx, i.customerId, i.kind === 'measure' && i.status === 'done' ? 'measured' : 'contacted')
      return ctx.store.put<Appointment>('appointments', { ...i, id: old?.id ?? randomId(), companyId: ctx.company.id })
    }),

    // ---------- quotes ----------
    'quotes.list': secured('sales', s.none, ctx => {
      const who = names(ctx)
      return mine(ctx, ctx.store.list<Quote>('quotes', ctx.company.id)).map(q => row(ctx, q, who)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    }),
    'quotes.get': secured('sales', z.object({ id: s.id }), (ctx, i) => {
      const q = owned<Quote>(ctx, 'quotes', i.id)
      const order = ctx.store.list<Order>('orders', ctx.company.id).find(o => o.quoteId === q.id)
      return { quote: quoteFor(ctx, q), customer: ctx.store.get<Customer>('customers', q.customerId)!, state: stateOf(latest(q), today(ctx)), orderId: order?.id ?? null }
    }),
    'quotes.price': secured('sales', z.object({ input: z.unknown() }), (ctx, i) => {
      const c = price(ctx, i.input)
      return can(ctx.user.role, 'costs') ? c : hideCosts(c)
    }),
    'quotes.create': secured('sales', z.object({ customerId: s.id, copyOf: s.id.optional() }), (ctx, i) => {
      const customer = owned<Customer>(ctx, 'customers', i.customerId)
      const src = i.copyOf ? latest(owned<Quote>(ctx, 'quotes', i.copyOf)) : undefined
      const lines = src?.lines.map(l => ({ ...l, id: randomId(), calc: price(ctx, l.input) })) ?? []
      const q = draftQuote(ctx, i.customerId, customer.ownerId ?? ctx.user.id, lines)
      if (!customer.ownerId) assign(ctx, customer, ctx.user.id)
      ctx.log('quote.created', q.number)
      return { id: ctx.store.put('quotes', q).id }
    }),
    /**
     * Saves the open draft. Editing after sending starts a new version and keeps the old one.
     * Lines whose input did not change keep the price they were saved with, unless reprice is set.
     */
    'quotes.save': secured('sales', z.object({
      id: s.id, n: z.number().int(), lines: z.array(lineShape).max(300), note: s.long, reprice: z.boolean().default(false),
      discount: z.object({ kind: z.enum(['pct', 'amount']), value: z.number().min(0).max(1e12) }),
    }), (ctx, i) => {
      const q = owned<Quote>(ctx, 'quotes', i.id)
      let v = latest(q)
      if (v.n !== i.n) throw new AppError('stale', 409)
      if (v.status === 'approved') throw new AppError('locked', 409)
      if (v.status !== 'draft') q.versions.push((v = newVersion(v.n + 1, ctx, structuredClone(v))))
      const before = new Map(v.lines.map(l => [l.id, l]))
      if (i.reprice) v.rules = rulesOf(ctx.company)
      const lines = i.lines.map((l): Line => {
        const old = before.get(l.id)
        const input = keepCost(ctx, system.lineInput.parse(l.input), old?.input)
        const same = old && !i.reprice && JSON.stringify(old.input) === JSON.stringify(input)
        return { ...l, input: same ? old.input : input, calc: same ? old.calc : price(ctx, input) }
      })
      const gross = computeTotals(lines.map(l => ({ ...l, unitPrice: l.calc.unitPrice, unitCost: 0 })), { kind: 'pct', value: 0 }, v.rules).subtotal
      if (discountPct(i.discount, gross) > ctx.user.maxDiscountPct + 1e-9 && i.discount.value > 0) throw new AppError('discount', 403, String(ctx.user.maxDiscountPct))
      Object.assign(v, { lines, discount: i.discount, note: i.note })
      ctx.store.put('quotes', q)
      return quoteFor(ctx, q)
    }),
    'quotes.send': secured('sales', z.object({ id: s.id }), (ctx, i) => {
      const q = owned<Quote>(ctx, 'quotes', i.id)
      const v = latest(q)
      if (v.status === 'approved' || v.status === 'declined') throw new AppError('locked', 409)
      if (v.lines.some(l => l.status === 'draft')) throw new AppError('has_drafts', 409)
      if (v.lines.some(l => l.calc.problems.length)) throw new AppError('has_problems', 409)
      if (!v.lines.some(l => l.status === 'included' || l.status === 'optional')) throw new AppError('empty', 409)
      for (const x of q.versions) if (x.n < v.n && x.status === 'sent') x.status = 'superseded'
      Object.assign(v, { status: 'sent', sentAt: ctx.now.toISOString(), validUntil: dayOf(addDays(ctx.now, ctx.company.settings.validDays)) })
      ctx.store.put('quotes', q)
      bumpStage(ctx, q.customerId, 'quoted')
      ctx.log('quote.sent', q.number)
      return quoteFor(ctx, q)
    }),
    /** For customers who agree by phone or in the shop. */
    'quotes.approve': secured('sales', z.object({ id: s.id, by: s.need, picked: z.array(s.id) }), (ctx, i) => {
      const q = owned<Quote>(ctx, 'quotes', i.id)
      const v = latest(q)
      if (v.status !== 'sent') throw new AppError('not_sent', 409)
      if (isExpired(v, today(ctx))) throw new AppError('expired', 409)
      return { orderId: approve(system, ctx, q, v, i.picked, i.by).id }
    }),
    'quotes.reply': secured('sales', z.object({ id: s.id, text: s.long.min(1) }), (ctx, i) => {
      const q = owned<Quote>(ctx, 'quotes', i.id)
      q.messages.push({ at: ctx.now.toISOString(), from: 'staff', by: ctx.user.name, text: i.text })
      ctx.store.put('quotes', q)
      return quoteFor(ctx, q)
    }),

    // ---------- orders ----------
    'orders.list': secured(['orders', 'sales'], s.none, ctx => {
      const who = names(ctx)
      const all = ctx.store.list<Order>('orders', ctx.company.id)
      return (can(ctx.user.role, 'orders') ? all : mine(ctx, all)).sort((a, b) => a.due.localeCompare(b.due))
        .map(o => ({ ...orderFor(ctx, o), customer: who.get(o.customerId) ?? '' }))
    }),
    'orders.get': secured(['orders', 'sales'], z.object({ id: s.id }), (ctx, i) => {
      const o = owned<Order>(ctx, 'orders', i.id, can(ctx.user.role, 'orders'))
      const suppliers = new Map(ctx.store.list<Supplier>('suppliers', ctx.company.id).map(x => [x.id, x.name]))
      return {
        order: orderFor(ctx, o), customer: ctx.store.get<Customer>('customers', o.customerId)!,
        purchases: can(ctx.user.role, 'orders')
          ? ctx.store.list<Purchase>('purchases', ctx.company.id).filter(p => p.orderId === o.id).map(p => ({ ...p, supplier: suppliers.get(p.supplierId) ?? '' })) : [],
      }
    }),
    'orders.update': secured('orders', z.object({ id: s.id, stage: z.enum(ORDER_STAGES), due: s.day, workNote: s.long }), (ctx, i) => {
      const o = owned<Order>(ctx, 'orders', i.id, true)
      if (o.stage !== i.stage) {
        o.history.push({ at: ctx.now.toISOString(), by: ctx.user.name, stage: i.stage })
        ctx.log(`order.${i.stage}`, o.number)
      }
      ctx.store.put('orders', { ...o, stage: i.stage, due: i.due, workNote: i.workNote })
    }),
    /** The payment id comes from the form, so a double tap records it once. */
    'orders.pay': secured('sales', payment.extend({ orderId: s.id }), (ctx, { orderId, ...p }) => {
      const o = owned<Order>(ctx, 'orders', orderId)
      if (o.payments.some(x => x.id === p.id)) return
      if (o.payments.reduce((n, x) => n + x.amount, 0) + p.amount > o.totals.total) throw new AppError('overpaid', 409)
      o.payments.push({ ...p, at: ctx.now.toISOString(), by: ctx.user.name })
      ctx.store.put('orders', o)
      ctx.log('order.paid', o.number)
    }),
    /** One draft per supplier with everything the order needs. */
    'orders.purchase': secured('orders', z.object({ id: s.id }), (ctx, i) => {
      const o = owned<Order>(ctx, 'orders', i.id, true)
      if (ctx.store.list<Purchase>('purchases', ctx.company.id).some(p => p.orderId === o.id)) throw new AppError('exists', 409)
      const bySupplier = new Map<string, Purchase['items']>()
      for (const l of o.lines) for (const m of l.calc.materials) {
        const items = bySupplier.get(m.supplierId) ?? []
        const same = items.find(x => x.label.ar === m.label.ar && x.label.en === m.label.en && x.unit === m.unit)
        if (same) same.qty = Math.round((same.qty + m.qty * l.qty) * 100) / 100
        else items.push({ label: m.label, unit: m.unit, qty: Math.round(m.qty * l.qty * 100) / 100 })
        bySupplier.set(m.supplierId, items)
      }
      if (!bySupplier.size) throw new AppError('empty', 409)
      for (const [supplierId, items] of bySupplier) {
        ctx.store.put<Purchase>('purchases', { id: randomId(), companyId: ctx.company.id, number: nextNumber(ctx, 'P'), orderId: o.id, supplierId, status: 'draft', createdAt: ctx.now.toISOString(), items })
      }
    }),
    'purchases.update': secured('orders', z.object({ id: s.id, status: z.enum(['draft', 'ordered', 'received']) }), (ctx, i) => {
      ctx.store.put('purchases', { ...owned<Purchase>(ctx, 'purchases', i.id), status: i.status })
    }),

    // ---------- administration ----------
    'suppliers.list': secured('user', s.none, ctx => ctx.store.list<Supplier>('suppliers', ctx.company.id)),
    'suppliers.save': secured('catalog', z.object({ id: s.id.optional(), name: s.need, contact: s.short, phone: s.short, email: s.email, leadDays: z.number().int().min(0).max(365) }), (ctx, i) => {
      if (i.id) owned<Supplier>(ctx, 'suppliers', i.id)
      return ctx.store.put<Supplier>('suppliers', { ...i, id: i.id ?? randomId(), companyId: ctx.company.id })
    }),
    'users.list': secured('admin', s.none, ctx => ctx.store.list<User>('users', ctx.company.id).map(strip)),
    'users.save': slow(secured('admin', z.object({
      id: s.id.optional(), name: s.need, email: z.email().max(200), role: z.enum(['owner', 'manager', 'sales', 'workshop']),
      active: z.boolean(), maxDiscountPct: s.percent, password: z.union([z.literal(''), z.string().min(8).max(200)]),
    }), async (ctx, { password, ...i }) => {
      const old = i.id ? owned<User>(ctx, 'users', i.id) : undefined
      if (!old && !password) throw new AppError('need_password', 422)
      const email = i.email.toLowerCase()
      const hash = password ? await hashPassword(password) : old!.hash
      return ctx.store.atomic(() => {
        const taken = ctx.store.findBy<User>('users', 'email', email)
        if (taken && taken.id !== old?.id) throw new AppError('email_taken', 409)
        const owners = ctx.store.list<User>('users', ctx.company.id).filter(u => u.role === 'owner' && u.active && u.id !== old?.id)
        if (old?.role === 'owner' && (i.role !== 'owner' || !i.active) && !owners.length) throw new AppError('last_owner', 409)
        if (old && password) for (const x of ctx.store.list<Session>('sessions', ctx.company.id)) if (x.userId === old.id) ctx.store.del('sessions', x.id)
        ctx.log('user.saved', i.name)
        return strip(ctx.store.put<User>('users', { ...i, email, hash, id: old?.id ?? randomId(), companyId: ctx.company.id }))
      })
    })),
    'settings.save': secured('admin', z.object({ name: s.name2, settings: s.settings }), (ctx, i) => {
      ctx.store.put('companies', { ...ctx.store.get<Company>('companies', ctx.company.id)!, ...i })
      ctx.log('settings.saved', '')
    }),
    'activity.list': secured('admin', s.none, ctx => ctx.store.list<Activity>('activity', ctx.company.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200)),
    'reports.get': secured('reports', z.object({ from: s.day, to: s.day }), (ctx, i) => {
      const within = (iso?: string) => !!iso && dayOf(new Date(iso)) >= i.from && dayOf(new Date(iso)) <= i.to
      const { currency } = ctx.company.settings
      const costs = can(ctx.user.role, 'costs')
      const orders = ctx.store.list<Order>('orders', ctx.company.id).filter(o => within(o.createdAt))
      // Amounts in another currency (after a settings change) are never added together.
      const same = orders.filter(o => o.currency === currency)
      const quotes = ctx.store.list<Quote>('quotes', ctx.company.id).filter(q => within(published(q)?.sentAt))
      const states = quotes.map(q => ({ q, v: published(q)! })).map(({ q, v }) => ({ q, v, state: stateOf(v, today(ctx)) }))
      const sum = (l: Order[], f: (o: Order) => number) => l.reduce((n, o) => n + f(o), 0)
      const group = (key: (o: Order) => string) => Object.entries(Object.groupBy(same, key)).map(([k, l]) => ({ key: k, count: l!.length, total: sum(l!, o => o.totals.total) }))
      const products = new Map<string, { title: Line['calc']['title']; qty: number; total: number }>()
      for (const o of same) for (const l of o.lines) if (l.status !== 'internal') {
        const p = products.get(l.calc.title.en + l.calc.title.ar) ?? { title: l.calc.title, qty: 0, total: 0 }
        p.qty += l.qty; p.total += l.qty * l.calc.unitPrice
        products.set(l.calc.title.en + l.calc.title.ar, p)
      }
      const approved = states.filter(x => x.state === 'approved').length
      const net = sum(same, o => o.totals.net), margin = sum(same, o => o.totals.margin)
      return {
        currency, sales: sum(same, o => o.totals.total), orders: orders.length, otherCurrency: orders.length - same.length,
        paid: sum(same, o => o.payments.reduce((n, p) => n + p.amount, 0)),
        margin: costs ? margin : null, marginPct: costs && net > 0 ? (margin / net) * 100 : null,
        sent: quotes.length, approved, winRate: quotes.length ? (approved / quotes.length) * 100 : 0,
        openValue: states.filter(x => (x.state === 'sent' || x.state === 'viewed') && x.v.rules.currency === currency).reduce((n, x) => n + versionTotals(x.v).total, 0),
        funnel: (['sent', 'viewed', 'approved', 'declined', 'expired'] as const).map(k => ({ key: k, count: states.filter(x => x.state === k).length })),
        months: group(o => dayOf(new Date(o.createdAt)).slice(0, 7)).sort((a, b) => a.key.localeCompare(b.key)),
        sellers: group(o => o.ownerId).map(g => ({ ...g, name: ctx.store.get<User>('users', g.key)?.name ?? '' })).sort((a, b) => b.total - a.total),
        products: [...products.values()].sort((a, b) => b.total - a.total).slice(0, 8),
      }
    }),

    // ---------- platform (runs all companies) ----------
    'platform.list': secured('platform', s.none, ctx => ctx.store.all<Company>('companies').map(c => ({
      id: c.id, slug: c.slug, name: c.name, active: c.active, createdAt: c.createdAt, country: c.settings.country, currency: c.settings.currency,
      users: ctx.store.list('users', c.id).length, quotes: ctx.store.list('quotes', c.id).length, orders: ctx.store.list('orders', c.id).length,
    }))),
    'platform.create': slow(secured('platform', z.object({
      name: s.name2, slug: z.string().regex(/^[a-z0-9]{2,30}$/), country: s.short, currency: s.settings.shape.currency,
      ownerName: s.need, ownerEmail: z.email().max(200), password: z.string().min(8).max(200),
    }), async (ctx, i) => {
      const hash = await hashPassword(i.password)
      return ctx.store.atomic(() => {
        if (ctx.store.findBy('companies', 'slug', i.slug)) throw new AppError('slug_taken', 409)
        if (ctx.store.findBy('users', 'email', i.ownerEmail.toLowerCase())) throw new AppError('email_taken', 409)
        const cid = randomId()
        const company: Company = { id: cid, companyId: cid, slug: i.slug, name: i.name, active: true, createdAt: ctx.now.toISOString(), counters: {}, settings: { ...DEFAULT_SETTINGS, country: i.country, currency: i.currency } }
        ctx.store.put('companies', company)
        ctx.store.put<User>('users', { id: randomId(), companyId: cid, name: i.ownerName, email: i.ownerEmail.toLowerCase(), hash, role: 'owner', active: true, maxDiscountPct: 100 })
        system.setup?.(ctx.store, company)
        return { id: cid }
      })
    })),
    'platform.toggle': secured('platform', z.object({ id: s.id, active: z.boolean() }), (ctx, i) => {
      const c = ctx.store.get<Company>('companies', i.id)
      if (!c) throw new AppError('not_found', 404)
      ctx.store.put('companies', { ...c, active: i.active })
    }),

    // ---------- public site ----------
    'site.company': open(z.object({ slug: s.short }), (ctx, i) => front(companyBySlug(ctx, i.slug))),
    'site.slots': open(z.object({ slug: s.short, date: s.day }), (ctx, i) => freeSlots(ctx, companyBySlug(ctx, i.slug), i.date)),
    /** A visitor's request: becomes a new customer, a requested visit and, if they priced windows, a draft quote. */
    'site.request': open(z.object({
      slug: s.short, name: s.need, phone: z.string().trim().regex(/^[+\d][\d\s()-]{5,24}$/), email: s.email, address: s.short, note: s.long,
      visit: s.stamp.nullable(), windows: z.array(z.object({ room: s.short, qty: z.number().int().min(1).max(50), input: z.unknown() })).max(30),
    }), (ctx, i) => {
      const company = companyBySlug(ctx, i.slug)
      ctx.company = company
      if (i.visit && !freeSlots(ctx, company, i.visit.slice(0, 10)).includes(i.visit.slice(11))) throw new AppError('slot_gone', 409)
      const customer: Customer = {
        id: randomId(), companyId: company.id, name: i.name, phone: i.phone, email: i.email, address: i.address, source: 'website', ownerId: null, stage: 'lead',
        notes: i.note ? [{ at: ctx.now.toISOString(), by: i.name, text: i.note }] : [], createdAt: ctx.now.toISOString(),
      }
      ctx.store.put('customers', customer)
      if (i.visit) ctx.store.put<Appointment>('appointments', { id: randomId(), companyId: company.id, customerId: customer.id, userId: null, kind: 'measure', start: i.visit, mins: company.settings.visitMins, status: 'requested', note: '' })
      if (i.windows.length) {
        const lines = i.windows.map((w): Line => {
          const input = visitorInput(w.input)
          return { id: randomId(), room: w.room, qty: w.qty, status: 'included', note: '', input, calc: price(ctx, input) }
        })
        ctx.store.put('quotes', draftQuote(ctx, customer.id, '', lines))
      }
      ctx.log('site.request', i.name)
      return { ok: true }
    }),
    'site.quote': open(z.object({ token: s.id }), (ctx, i) => {
      const { q, v, company } = byToken(ctx, i.token)
      if (!ctx.user) { // staff previews do not count as views
        v.views++
        v.viewedAt ??= ctx.now.toISOString()
        ctx.store.put('quotes', q)
      }
      const order = ctx.store.list<Order>('orders', q.companyId).find(o => o.quoteId === q.id)
      return {
        company: front(company), number: q.number, n: v.n, state: stateOf(v, today(ctx)), customer: ctx.store.get<Customer>('customers', q.customerId)?.name ?? '',
        lines: publicLines(v.lines, system.publicInput), discount: v.discount, note: v.note, rules: v.rules, picked: v.picked, sentAt: v.sentAt, validUntil: v.validUntil,
        signedBy: v.signedBy, decidedAt: v.decidedAt, signature: v.signature, messages: q.messages, demo: ctx.demo,
        order: order ? { number: order.number, stage: order.stage, due: order.due, paid: order.payments.reduce((n, p) => n + p.amount, 0), total: order.totals.total, deposit: order.totals.deposit } : null,
      }
    }),
    'site.decide': open(z.object({
      token: s.id, n: z.number().int(), approve: z.boolean(), name: s.short, reason: s.long, picked: z.array(s.id).max(300),
      signature: z.string().max(300_000).regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/).optional(),
    }), (ctx, i) => {
      const { q, v, company } = byToken(ctx, i.token)
      ctx.company = company
      if (v.n !== i.n) throw new AppError('stale', 409)
      if (v.status !== 'sent') throw new AppError('locked', 409)
      if (isExpired(v, today(ctx))) throw new AppError('expired', 409)
      if (i.approve) {
        if (!i.name || !i.signature) throw new AppError('need_signature', 422)
        approve(system, ctx, q, v, i.picked, i.name, i.signature)
      } else {
        Object.assign(v, { status: 'declined', decidedAt: ctx.now.toISOString(), reason: i.reason })
        ctx.store.put('quotes', q)
        ctx.log('quote.declined', q.number)
      }
    }),
    'site.message': open(z.object({ token: s.id, text: s.long.min(1).max(1000) }), (ctx, i) => {
      const { q } = byToken(ctx, i.token)
      if (q.messages.length >= 200) throw new AppError('invalid', 422)
      q.messages.push({ at: ctx.now.toISOString(), from: 'customer', by: ctx.store.get<Customer>('customers', q.customerId)?.name ?? '', text: i.text })
      ctx.store.put('quotes', q)
    }),
    /** Demo only: stands where a payment provider will go. No card is ever asked for. */
    'site.payDemo': open(z.object({ token: s.id }), (ctx, i) => {
      if (!ctx.demo) throw new AppError('not_found', 404)
      const { q } = byToken(ctx, i.token)
      const o = ctx.store.list<Order>('orders', q.companyId).find(x => x.quoteId === q.id)
      if (!o) throw new AppError('not_found', 404)
      if (o.payments.length) throw new AppError('exists', 409)
      o.payments.push({ id: randomId(), at: ctx.now.toISOString(), amount: o.totals.deposit, method: 'demo', by: '' })
      ctx.store.put('orders', o)
    }),
  }
}
export type CoreMethods = ReturnType<typeof coreMethods>
