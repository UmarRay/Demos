import {
  AppError, companyBySlug, draftQuote, latest, limited, open, owned, pct, published, randomId, schemas as s, secured, stateOf, versionTotals, dayOf,
  type AuthedCtx, type Ctx, type Customer, type Line, type Order, type Quote, type Rec, type Store, type Supplier, type Text,
} from '@sys/core'
import { z } from 'zod'
import {
  DEFAULT_RULES, KITS, STATIONS, mapCosts,
  type Catalog, type Color, type Extra, type Glass, type HardwareSet, type Partner, type PriceChange, type ProfileSystem, type Progress, type Rules, type StockItem, type StockMove,
} from './catalog'
import { jobsOf, needs } from './cutting'
import { priceLine } from './engine'
import { unitInput } from './input'

export const readCatalog = (store: Store, companyId: string): Catalog => ({
  systems: store.list<ProfileSystem>('systems', companyId), glass: store.list<Glass>('glass', companyId), colors: store.list<Color>('colors', companyId),
  hardware: store.list<HardwareSet>('hardware', companyId), extras: store.list<Extra>('extras', companyId),
  rules: store.list<Rules>('rules', companyId)[0] ?? { ...DEFAULT_RULES, id: '', companyId },
})
const PRICED = ['systems', 'glass', 'hardware', 'extras'] as const
const none = () => 0
/** Sellers and the workshop choose from the catalog. Costs and markups stay with those who may see them. */
export const withoutCosts = (c: Catalog): Catalog => ({
  systems: c.systems.map(x => mapCosts('systems', x, none)), glass: c.glass.map(x => mapCosts('glass', x, none)), hardware: c.hardware.map(x => mapCosts('hardware', x, none)),
  extras: c.extras.map(x => mapCosts('extras', x, none)), colors: c.colors.map(x => ({ ...x, one: 0, both: 0 })), rules: { ...DEFAULT_RULES, waste: 0, id: '', companyId: c.rules.companyId, safetyInDoors: c.rules.safetyInDoors, markup: { profiles: 0, glass: 0, hardware: 0, extras: 0, labour: 0 } },
})
/** What the public site and dealers read: what is on offer, without money, supplier links or part codes. */
export function publicCatalog(all: Catalog): Catalog {
  const c = withoutCosts(all)
  const systems = c.systems.filter(x => x.active && x.isPublic)
  const ids = new Set(systems.map(x => x.id)), on = (x: { systemIds: string[] }) => x.systemIds.some(id => ids.has(id))
  return {
    systems: systems.map(x => ({ ...x, supplierId: '', profiles: Object.fromEntries(Object.entries(x.profiles).map(([k, p]) => [k, { ...p, code: k }])) as unknown as ProfileSystem['profiles'] })),
    glass: c.glass.filter(x => x.active && x.isPublic).map(x => ({ ...x, supplierId: '', code: '' })), colors: c.colors.filter(x => x.active && on(x)).map(x => ({ ...x, code: '' })),
    hardware: c.hardware.filter(x => x.active && x.isPublic && on(x)).map(x => ({ ...x, supplierId: '', kits: x.kits.map(k => ({ ...k, code: '' })) })),
    extras: c.extras.filter(on).map(x => ({ ...x, supplierId: '', choices: x.choices.map(k => ({ ...k, code: '' })) })), rules: c.rules,
  }
}

// ---------- what a catalog form may send ----------
const mm = z.number().int().min(0).max(20_000)
const code = z.string().trim().min(1).max(40)
const num = (max: number) => z.number().min(0).max(max)
const profile = z.object({ code, name: s.name2, face: mm.max(400), cost: s.money, kg: num(50) })
const ids = z.array(s.id).max(200)
const system = z.object({
  id: s.id.optional(), name: s.name2, about: s.text, material: z.enum(['pvc', 'alu']), kind: z.enum(['casement', 'sliding']), supplierId: s.id, active: z.boolean(), isPublic: z.boolean(),
  profiles: z.object({ frame: profile, sash: profile, mullion: profile, bead: profile, doorSash: profile.optional(), meeting: profile.optional(), threshold: profile.optional(), steel: profile.optional() }),
  depth: mm, uf: num(10), rwMax: num(80), overlap: mm.max(60), bite: mm.max(60), weld: mm.max(20), tenon: mm.max(100), bar: mm.min(1000), saw: mm.max(20), gasket: s.money, glassMin: num(100), glassMax: num(100),
  minW: mm, maxW: mm, minH: mm, maxH: mm, minSashW: mm, maxSashW: mm, minSashH: mm, maxSashH: mm,
}).refine(x => x.minW <= x.maxW && x.minH <= x.maxH && x.minSashW <= x.maxSashW && x.minSashH <= x.maxSashH && x.glassMin <= x.glassMax, 'smallest is above largest')
const glass = z.object({
  id: s.id.optional(), code, name: s.name2, kind: z.enum(['glass', 'panel']), build: s.short, mm: num(100), kg: num(200), ug: num(10), psi: num(1), rw: num(80), cost: s.money, maxM2: num(20), safety: z.boolean(),
  hex: z.string().regex(/^#[0-9a-f]{6}$/i), supplierId: s.id, active: z.boolean(), isPublic: z.boolean(),
})
const color = z.object({ id: s.id.optional(), code: code.regex(/^[^/|]+$/), name: s.name2, hex: z.string().regex(/^#[0-9a-f]{6}$/i), one: num(500), both: num(500), systemIds: ids, active: z.boolean() })
const hardware = z.object({
  id: s.id.optional(), name: s.name2, supplierId: s.id, systemIds: ids, active: z.boolean(), isPublic: z.boolean(),
  kits: z.array(z.object({ kit: z.enum(KITS), code, cost: s.money, maxKg: num(1000), maxW: mm, maxH: mm })).max(KITS.length).refine(k => new Set(k.map(x => x.kit)).size === k.length, 'each kit once'),
})
const extra = z.object({
  id: s.id.optional(), name: s.name2, supplierId: s.id, systemIds: ids, required: z.boolean(),
  choices: z.array(z.object({ id: s.id, code: z.string().trim().max(40), name: s.name2, cost: s.money, per: z.enum(['item', 'mWidth', 'm2', 'mPerim']), min: num(1000), maxW: mm, box: mm.max(600) })).min(1).max(30),
})
const rules = z.object({
  markup: z.object({ profiles: num(1000), glass: num(1000), hardware: num(1000), extras: num(1000), labour: num(1000) }), waste: s.percent,
  labourUnit: s.money, labourSash: s.money, labourM2: s.money, minGlass: num(10), safetyInDoors: z.boolean(),
})

// ---------- saving with history ----------
function change(ctx: AuthedCtx, what: string, name: Text, before: PriceChange['before']) {
  ctx.store.put<PriceChange>('priceChanges', { id: randomId(), companyId: ctx.company.id, at: ctx.now.toISOString(), by: ctx.user.name, what, name, undone: false, before })
}
function saver<T extends { id?: string; name: Text; supplierId?: string; systemIds?: string[] }>(coll: string, input: z.ZodType<T>, action: string) {
  return secured('catalog', input, (ctx, i) => {
    if (i.supplierId) owned<Supplier>(ctx, 'suppliers', i.supplierId)
    for (const id of i.systemIds ?? []) owned<ProfileSystem>(ctx, 'systems', id)
    const old = i.id ? owned<Rec>(ctx, coll, i.id) : undefined
    const rec = { ...i, id: old?.id ?? randomId(), companyId: ctx.company.id } as Rec
    if (old && JSON.stringify({ ...old, ...rec }) !== JSON.stringify(old)) change(ctx, 'edit', i.name, [{ coll, rec: old }])
    ctx.log(action, i.name.ar || i.name.en)
    return { id: ctx.store.put(coll, rec).id }
  })
}

// ---------- dealers ----------
function partnerBy(ctx: Ctx, slug: string, token: string) {
  const company = companyBySlug(ctx, slug)
  const partner = ctx.store.list<Partner>('partners', company.id).find(p => p.token === token && p.active)
  if (!partner) throw new AppError('not_found', 404)
  ctx.company = company
  return { company, partner }
}
const door = { slug: s.short, token: z.string().regex(/^[0-9a-z]{8,40}$/) }

// ---------- workshop ----------
const jobOrder = (ctx: AuthedCtx, id: string) => owned<Order>(ctx, 'orders', id, true)
const progressOf = (ctx: AuthedCtx, orderId: string): Progress => ctx.store.get<Progress>('progress', orderId) ?? { id: orderId, companyId: ctx.company.id, done: {}, issued: false }
const stockFor = (ctx: AuthedCtx, code: string, color: string) => ctx.store.list<StockItem>('stock', ctx.company.id).find(x => x.code === code && x.color === color)
function moveStock(ctx: AuthedCtx, item: StockItem, delta: number, reason: StockMove['reason'], orderId?: string) {
  if (item.qty + delta < 0) throw new AppError('short', 409)
  ctx.store.put<StockItem>('stock', { ...item, qty: item.qty + delta })
  ctx.store.put<StockMove>('stockMoves', { id: randomId(), companyId: ctx.company.id, itemId: item.id, delta, reason, orderId, at: ctx.now.toISOString(), by: ctx.user.name })
}

export const windowMethods = {
  'catalog.get': secured('user', s.none, ctx => {
    const c = readCatalog(ctx.store, ctx.company.id)
    return ['owner', 'manager'].includes(ctx.user.role) ? c : withoutCosts(c)
  }),
  'systems.save': saver('systems', system, 'system.saved'),
  'glass.save': saver('glass', glass, 'glass.saved'),
  'colors.save': saver('colors', color, 'color.saved'),
  'hardware.save': saver('hardware', hardware, 'hardware.saved'),
  'extras.save': saver('extras', extra, 'option.saved'),
  'rules.save': secured('catalog', rules, (ctx, i) => {
    const old = ctx.store.list<Rules>('rules', ctx.company.id)[0]
    if (old) change(ctx, 'edit', { ar: 'قواعد التسعير', en: 'Pricing rules' }, [{ coll: 'rules', rec: old }])
    ctx.store.put<Rules>('rules', { ...i, id: old?.id ?? randomId(), companyId: ctx.company.id })
    ctx.log('rules.saved', '')
  }),
  /** Raises or lowers what material costs, for one supplier or all of them. */
  'prices.raise': secured('catalog', z.object({ colls: z.array(z.enum(PRICED)).min(1), supplierId: s.id.or(z.literal('')), percent: z.number().gt(-100).max(1000) }), (ctx, i) => {
    const before = i.colls.flatMap(coll => ctx.store.list<Rec & { supplierId: string }>(coll, ctx.company.id).filter(r => !i.supplierId || r.supplierId === i.supplierId).map(rec => ({ coll: coll as string, rec: rec as Rec })))
    if (!before.length) throw new AppError('empty', 409)
    for (const { coll, rec } of before) ctx.store.put(coll, mapCosts(coll, rec, n => Math.round(n * (1 + i.percent / 100))))
    const who = i.supplierId ? ctx.store.get<Supplier>('suppliers', i.supplierId)?.name ?? '' : ''
    change(ctx, `${i.percent > 0 ? '+' : ''}${i.percent}%`, who ? { ar: who, en: who } : { ar: 'كل الموردين', en: 'All suppliers' }, before)
    ctx.log('prices.adjusted', who)
    return { count: before.length }
  }),
  /** New costs from a supplier list, matched by part code. */
  'prices.update': secured('catalog', z.object({ rows: z.array(z.object({ code, cost: s.money })).min(1).max(5000) }), (ctx, i) => {
    const want = new Map(i.rows.map(r => [r.code.toLowerCase(), r.cost])), found = new Set<string>()
    const before: PriceChange['before'] = []
    for (const coll of PRICED) for (const rec of ctx.store.list<Rec>(coll, ctx.company.id)) {
      const next = mapCosts(coll, rec, (n, c) => { const k = c.toLowerCase(), to = c ? want.get(k) : undefined; if (to === undefined) return n; found.add(k); return to })
      if (JSON.stringify(next) !== JSON.stringify(rec)) { before.push({ coll, rec }); ctx.store.put(coll, next) }
    }
    if (before.length) { change(ctx, 'list', { ar: `${found.size} بند من قائمة`, en: `${found.size} items from a list` }, before); ctx.log('prices.imported', String(found.size)) }
    return { found: found.size, unknown: i.rows.filter(r => !found.has(r.code.toLowerCase())).map(r => r.code) }
  }),
  'prices.history': secured('catalog', s.none, ctx => ctx.store.list<PriceChange>('priceChanges', ctx.company.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50).map(({ before, ...c }) => ({ ...c, count: before.length }))),
  /** Puts records back as they were before one change. Newer changes to the same records go first. */
  'prices.undo': secured('catalog', z.object({ id: s.id }), (ctx, i) => {
    const c = owned<PriceChange>(ctx, 'priceChanges', i.id)
    const touched = new Set(c.before.map(b => b.rec.id))
    const newer = ctx.store.list<PriceChange>('priceChanges', ctx.company.id).some(x => !x.undone && x.at > c.at && x.before.some(b => touched.has(b.rec.id)))
    if (c.undone || newer) throw new AppError('undo_newer', 409)
    for (const b of c.before) ctx.store.put(b.coll, b.rec)
    ctx.store.put('priceChanges', { ...c, undone: true })
    ctx.log('prices.undone', c.name.ar || c.name.en)
  }),

  // ---------- workshop and store ----------
  'production.get': secured('orders', z.object({ orderId: s.id }), (ctx, i) => {
    const order = jobOrder(ctx, i.orderId), progress = progressOf(ctx, order.id)
    return { progress, needs: needs(jobsOf(order.lines)).map(n => ({ ...n, have: stockFor(ctx, n.code, n.color)?.qty ?? 0 })) }
  }),
  'production.list': secured('orders', s.none, ctx => Object.fromEntries(ctx.store.list<Progress>('progress', ctx.company.id).map(p => [p.id, p]))),
  'production.mark': secured('orders', z.object({ orderId: s.id, unit: z.string().regex(/^[0-9a-z]{1,40}\.\d{1,3}$/), station: z.enum(STATIONS), on: z.boolean() }), (ctx, i) => {
    const order = jobOrder(ctx, i.orderId), p = progressOf(ctx, order.id)
    const [lineId, n] = i.unit.split('.')
    const line = order.lines.find(l => l.id === lineId)
    if (!line || Number(n) < 1 || Number(n) > line.qty) throw new AppError('not_found', 404)
    const had = p.done[i.unit] ?? []
    p.done[i.unit] = i.on ? [...new Set([...had, i.station])] : had.filter(x => x !== i.station)
    ctx.store.put('progress', p)
    return p
  }),
  /** Takes an order's bars and kits out of the store, all of them or nothing. */
  'production.issue': secured('orders', z.object({ orderId: s.id }), (ctx, i) => {
    const order = jobOrder(ctx, i.orderId), p = progressOf(ctx, order.id)
    if (p.issued) throw new AppError('exists', 409)
    const list = needs(jobsOf(order.lines))
    if (!list.length) throw new AppError('empty', 409)
    for (const n of list) { const item = stockFor(ctx, n.code, n.color); if (!item) throw new AppError('short', 409); moveStock(ctx, item, -n.need, 'issue', order.id) }
    ctx.store.put('progress', { ...p, issued: true })
    ctx.log('stock.issued', order.number)
  }),
  'stock.list': secured('orders', s.none, ctx => {
    const items = ctx.store.list<StockItem>('stock', ctx.company.id), names = new Map(items.map(x => [x.id, x.name]))
    const orders = new Map(ctx.store.list<Order>('orders', ctx.company.id).map(o => [o.id, o.number]))
    return { items: items.sort((a, b) => a.code.localeCompare(b.code)), moves: ctx.store.list<StockMove>('stockMoves', ctx.company.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60).map(m => ({ ...m, name: names.get(m.itemId)!, order: m.orderId ? orders.get(m.orderId) ?? '' : '' })) }
  }),
  /** Receives or corrects stock. A part seen for the first time gets its own card. */
  'stock.move': secured('orders', z.object({ code, color: s.short, name: s.name2, unit: z.enum(['bar', 'pc']), min: z.number().int().min(0).max(1e6).optional(), delta: z.number().int().min(-1e6).max(1e6), reason: z.enum(['receive', 'count']) }), (ctx, i) => {
    const old = stockFor(ctx, i.code, i.color)
    const item: StockItem = { ...(old ?? { id: randomId(), companyId: ctx.company.id, code: i.code, color: i.color, qty: 0 }), name: i.name, unit: i.unit, min: i.min ?? old?.min ?? 0 }
    if (i.delta) moveStock(ctx, item, i.delta, i.reason); else ctx.store.put('stock', item)
    ctx.log('stock.moved', i.code)
  }),

  // ---------- dealers, from the office ----------
  'partners.list': secured('sales.all', s.none, ctx => ctx.store.list<Partner>('partners', ctx.company.id).map(p => ({ ...p, quotes: ctx.store.list<Quote>('quotes', ctx.company.id).filter(q => q.customerId === p.customerId).length }))),
  'partners.save': secured('sales.all', z.object({ id: s.id.optional(), name: s.need, contact: s.short, phone: s.short, discountPct: s.percent, active: z.boolean(), newLink: z.boolean().default(false) }), (ctx, { newLink, ...i }) => {
    const old = i.id ? owned<Partner>(ctx, 'partners', i.id) : undefined
    // The same limit as on a quote: nobody hands out more than they may give.
    if (i.discountPct > ctx.user.maxDiscountPct && i.discountPct !== old?.discountPct) throw new AppError('discount', 403, String(ctx.user.maxDiscountPct))
    let customerId = old?.customerId
    if (!customerId) {
      customerId = randomId()
      ctx.store.put<Customer>('customers', { id: customerId, companyId: ctx.company.id, name: i.name, phone: i.phone, email: '', address: '', source: 'partner', ownerId: ctx.user.id, stage: 'contacted', notes: [], createdAt: ctx.now.toISOString() })
    }
    ctx.log('partner.saved', i.name)
    return ctx.store.put<Partner>('partners', { ...i, id: old?.id ?? randomId(), companyId: ctx.company.id, customerId, token: old && !newLink ? old.token : randomId(28), createdAt: old?.createdAt ?? ctx.now.toISOString() })
  }),

  // ---------- public ----------
  'site.catalog': open(z.object({ slug: s.short }), (ctx, i) => publicCatalog(readCatalog(ctx.store, companyBySlug(ctx, i.slug).id))),
  'site.estimate': open(z.object({ slug: s.short, input: unitInput }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    const calc = priceLine(onSale(readCatalog(ctx.store, c.id)), i.input)
    return { price: c.settings.publicPrices ? calc.unitPrice : null, problems: calc.problems, title: calc.title, uw: calc.make?.uw ?? 0, rw: calc.make?.rw ?? 0, kg: calc.make?.kg ?? 0 }
  }),
  'partner.get': limited(60, open(z.object(door), (ctx, i) => {
    const { company, partner } = partnerBy(ctx, i.slug, i.token)
    const orders = ctx.store.list<Order>('orders', company.id)
    return {
      name: partner.name, discountPct: partner.discountPct, currency: company.settings.currency,
      list: ctx.store.list<Quote>('quotes', company.id).filter(q => q.customerId === partner.customerId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(q => {
        const sent = published(q), v = sent ?? latest(q)
        // Until the shop confirms, the dealer sees their own request at the price they sent it.
        return { number: q.number, createdAt: q.createdAt, note: q.versions[0].note, total: versionTotals(v).total, currency: v.rules.currency, state: sent ? stateOf(sent, dayOf(ctx.now)) : 'draft' as const, link: sent ? q.token : null, stage: orders.find(o => o.quoteId === q.id)?.stage ?? null }
      }),
    }
  })),
  'partner.price': open(z.object({ ...door, input: unitInput }), (ctx, i) => {
    const { company, partner } = partnerBy(ctx, i.slug, i.token)
    const calc = priceLine(onSale(readCatalog(ctx.store, company.id)), i.input)
    return { list: calc.unitPrice, price: calc.unitPrice - pct(calc.unitPrice, partner.discountPct), problems: calc.problems, title: calc.title, uw: calc.make?.uw ?? 0, rw: calc.make?.rw ?? 0, kg: calc.make?.kg ?? 0 }
  }),
  /** A dealer's order arrives as a draft quote with their discount, ready for the shop to check and confirm. */
  'partner.submit': limited(10, open(z.object({ ...door, reference: s.short, lines: z.array(z.object({ room: s.short, qty: z.number().int().min(1).max(200), input: unitInput })).min(1).max(100) }), (ctx, i) => {
    const { company, partner } = partnerBy(ctx, i.slug, i.token)
    const cat = onSale(readCatalog(ctx.store, company.id))
    const lines = i.lines.map((l): Line => ({ id: randomId(), ...l, status: 'included', note: '', calc: priceLine(cat, l.input) }))
    if (lines.some(l => l.calc.problems.length)) throw new AppError('has_problems', 409)
    const q = draftQuote(ctx, partner.customerId, ctx.store.get<Customer>('customers', partner.customerId)?.ownerId ?? '', lines)
    Object.assign(q.versions[0], { discount: { kind: 'pct', value: partner.discountPct }, note: i.reference })
    ctx.store.put('quotes', q)
    ctx.log('partner.order', `${partner.name} ${q.number}`)
    return { number: q.number }
  })),
}
/** The full catalog cut down to what outsiders may order, with its real costs for pricing. */
function onSale(c: Catalog): Catalog {
  return { ...c, systems: c.systems.filter(x => x.isPublic), glass: c.glass.filter(x => x.isPublic), hardware: c.hardware.filter(x => x.isPublic) }
}
