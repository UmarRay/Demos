import {
  AppError, can, companyBySlug, draftQuote, freeSlots, limited, mine, open, owned, pct, randomId, schemas as s, secured,
  type Appointment, type Company, type Ctx, type Customer, type Line, type Money, type Order, type Rec, type Store, type Supplier, type User,
} from '@sys/core'
import { z } from 'zod'
import { PERS, SHOWS, defaultPricing, type Catalog, type Dealer, type Finish, type Item, type Model, type Opening, type OptionGroup, type Pricing, type Region, type Rule } from './catalog'
import { check, monthly, priceLine } from './engine'
import { designInput, type Design } from './input'

/** A design someone saved. The id is the shared link; the key, kept in the visitor's browser, allows new versions. */
export interface SavedDesign extends Rec {
  key: string; name: string; dealerId: string; ownerId: string | null; customerId: string | null; quoteId: string | null
  versions: { n: number; at: string; by: string; input: Design }[]
}
/** A finished design the shop shows as a starting point. */
export interface Plan extends Rec { name: { ar: string; en: string }; about: { ar: string; en: string }; input: Design; isPublic: boolean }

export const setup = (store: Store, company: Company) => { store.put<Pricing>('pricing', defaultPricing(company.id)) }
export const readCatalog = (store: Store, companyId: string): Catalog => ({
  models: store.list<Model>('models', companyId), finishes: store.list<Finish>('finishes', companyId), openings: store.list<Opening>('openings', companyId),
  items: store.list<Item>('items', companyId), options: store.list<OptionGroup>('options', companyId), rules: store.list<Rule>('rules', companyId),
  regions: store.list<Region>('regions', companyId), pricing: store.get<Pricing>('pricing', companyId) ?? defaultPricing(companyId),
})
/** Sellers and visitors get prices to show, never purchase costs. */
export const withoutCosts = (c: Catalog): Catalog => ({
  ...c,
  models: c.models.map(m => ({ ...m, costPct: 0, heights: m.heights.map(h => ({ ...h, costPerM: 0 })), roofs: m.roofs.map(r => ({ ...r, costPerM2: 0 })), innerWall: { ...m.innerWall, costPerM: 0, doorCost: 0 } })),
  finishes: c.finishes.map(f => ({ ...f, cost: 0 })), openings: c.openings.map(o => ({ ...o, cost: 0 })), items: c.items.map(i => ({ ...i, cost: 0 })),
  options: c.options.map(o => ({ ...o, choices: o.choices.map(x => ({ ...x, cost: 0 })) })), regions: c.regions.map(r => ({ ...r, deliveryCost: 0 })),
})
/**
 * What the public designer may read: no suppliers, no markups and no prices at all. Visitors get the
 * total from site.estimate, exact, as a range or not at all. Parts and models that are not on offer stay
 * in, switched off and models without their name, because an older quote may still have to be drawn.
 */
export function publicCatalog(c: Catalog): Catalog {
  const open = withoutCosts(c), hidden = <T extends object>(x: T) => ({ ...x, supplierId: '' })
  return {
    models: open.models.map(m => {
      const on = m.active && m.isPublic
      return {
        ...hidden(m), active: on, ...(!on && { name: { ar: '', en: '' }, about: { ar: '', en: '' } }), included: on ? m.included : [], innerWall: { perM: 0, costPerM: 0, door: 0, doorCost: 0 },
        // A size that is made keeps a zero in the table; one that is not made stays null.
        table: { ...m.table, prices: m.table.prices.map(r => r.map(p => (p === null ? null : 0))) }, heights: m.heights.map(h => ({ ...h, perM: 0 })), roofs: m.roofs.map(r => ({ ...r, perM2: 0 })),
      }
    }),
    finishes: open.finishes.map(f => ({ ...hidden(f), rate: 0 })), openings: open.openings.map(o => ({ ...hidden(o), price: 0 })), items: open.items.map(i => ({ ...hidden(i), price: 0 })),
    options: open.options.map(o => ({ ...hidden(o), choices: o.choices.map(x => ({ ...x, price: 0 })) })),
    rules: open.rules.filter(r => r.active), regions: open.regions.filter(r => r.active).map(r => ({ ...r, markupPct: 0, delivery: 0 })),
    pricing: { ...defaultPricing(''), show: c.pricing.show, rent: { ...c.pricing.rent, yearlyPct: 0 } },
  }
}

const len = z.number().int().min(1).max(40_000)
const rising = (a: number[]) => a.every((n, i) => i === 0 || n > a[i - 1])
const oneEach = (a: { id: string }[]) => new Set(a.map(x => x.id)).size === a.length
const shape = z.enum(['gable', 'hip', 'mono', 'flat', 'round'])
const ids = z.array(s.id).max(200)
const base = { id: s.id.optional(), name: s.name2 }
const model = z.object({
  ...base, about: s.text, kind: z.enum(['house', 'office', 'caravan', 'store']), supplierId: s.id, active: z.boolean(), isPublic: z.boolean(), wheels: z.boolean(), costPct: s.percent,
  table: z.object({ lengths: z.array(len.min(1000)).min(1).max(40).refine(rising, 'lengths must rise'), widths: z.array(len.min(1000)).min(1).max(40).refine(rising, 'widths must rise'), prices: z.array(z.array(s.money.nullable())).min(1) })
    .refine(t => t.prices.length === t.widths.length && t.prices.every(r => r.length === t.lengths.length), 'the table does not match its sizes'),
  heights: z.array(z.object({ mm: len.min(1800).max(8000), perM: s.money, costPerM: s.money })).min(1).max(12).refine(h => new Set(h.map(x => x.mm)).size === h.length, 'each height once'),
  roofs: z.array(z.object({ shape, perM2: s.money, costPerM2: s.money })).min(1).max(5).refine(r => new Set(r.map(x => x.shape)).size === r.length, 'each roof once'),
  included: z.array(z.object({ openingId: s.id, qty: z.number().int().min(1).max(50) })).max(20).refine(l => new Set(l.map(x => x.openingId)).size === l.length, 'each opening once'),
  innerWall: z.object({ perM: s.money, costPerM: s.money, door: s.money, doorCost: s.money }),
})
const finish = z.object({
  ...base, part: z.enum(['wall', 'roof', 'floor', 'trim']), pattern: z.enum(['ribs', 'boards', 'smooth', 'tiles', 'planks']), modelIds: ids, supplierId: s.id, active: z.boolean(), rate: s.money, cost: s.money,
  colors: z.array(z.object({ id: s.id, name: s.name2, hex: z.string().regex(/^#[0-9a-f]{6}$/i) })).min(1).max(60).refine(oneEach, 'each colour once'),
})
const opening = z.object({
  ...base, look: z.enum(['door', 'glassdoor', 'double', 'slider', 'shutter', 'window', 'round']), w: len.min(200).max(8000), h: len.min(200).max(6000), sill: z.number().int().min(0).max(4000),
  modelIds: ids, supplierId: s.id, active: z.boolean(), price: s.money, cost: s.money,
})
const item = z.object({
  ...base, look: z.enum(['bed', 'bunk', 'sofa', 'table', 'desk', 'kitchen', 'bath', 'closet']), w: len.min(200).max(8000), d: len.min(200).max(8000), h: len.min(200).max(4000),
  modelIds: ids, supplierId: s.id, active: z.boolean(), price: s.money, cost: s.money,
})
const option = z.object({
  ...base, modelIds: ids, required: z.boolean(), supplierId: s.id,
  choices: z.array(z.object({ id: s.id, name: s.name2, price: s.money, cost: s.money, per: z.enum(PERS), shows: z.enum(SHOWS) })).min(1).max(30).refine(oneEach, 'each choice once'),
})
const cond = z.discriminatedUnion('on', [
  z.object({ on: z.literal('roof'), id: shape }), z.object({ on: z.literal('choice'), group: s.id, id: s.id }), z.object({ on: z.literal('opening'), id: s.id }), z.object({ on: z.literal('item'), id: s.id }),
  z.object({ on: z.literal('length'), min: len }), z.object({ on: z.literal('width'), min: len }), z.object({ on: z.literal('height'), min: len }),
])
const rule = z.object({ id: s.id.optional(), modelIds: ids, when: cond, effect: z.enum(['need', 'ban']), then: cond, message: s.name2, active: z.boolean() })
const region = z.object({ ...base, codes: z.array(z.string().trim().min(1).max(20)).max(500), markupPct: z.number().min(-50).max(200), delivery: s.money, deliveryCost: s.money, active: z.boolean() })
const pricing = z.object({
  markupPct: z.number().min(-90).max(500), surcharge: z.object({ name: s.text, pct: s.percent }), show: z.enum(['exact', 'range']), rangePct: z.number().min(1).max(50),
  rent: z.object({ on: z.boolean(), months: z.array(z.number().int().min(1).max(240)).min(1).max(6), yearlyPct: s.percent }),
})
const dealer = z.object({
  ...base, code: z.string().regex(/^[a-z0-9]{2,20}$/).refine(c => c !== 'direct', 'reserved'), phone: s.short, address: s.text, userId: s.id, regionIds: ids, commissionPct: s.percent, active: z.boolean(),
})

/** Saves one catalog record after checking that everything it points at belongs to the same company. */
function saver<T extends z.ZodType<{ id?: string; name?: { ar: string; en: string } }>>(coll: string, shapeOf: T, action: string) {
  return secured('catalog', shapeOf, (ctx, i) => {
    const r = i as { id?: string; supplierId?: string; modelIds?: string[]; included?: { openingId: string }[]; name?: { ar: string; en: string }; message?: { ar: string; en: string } }
    if (r.id) owned<Rec>(ctx, coll, r.id)
    if (r.supplierId) owned<Supplier>(ctx, 'suppliers', r.supplierId)
    for (const id of r.modelIds ?? []) owned<Model>(ctx, 'models', id)
    for (const x of r.included ?? []) owned<Opening>(ctx, 'openings', x.openingId)
    const name = r.name ?? r.message
    ctx.log(action, name?.ar || name?.en || '')
    return ctx.store.put<Rec>(coll, { ...i, id: r.id ?? randomId(), companyId: ctx.company.id })
  })
}
const round = (n: number) => Math.max(0, Math.round(n))
/** Applies f to every selling price a model has. */
export const mapPrices = (m: Model, f: (n: number) => number): Model => ({
  ...m, table: { ...m.table, prices: m.table.prices.map(r => r.map(p => (p === null ? null : round(f(p))))) },
})

const dealerByCode = (ctx: Ctx, company: Company, code: string) => ctx.store.list<Dealer>('dealers', company.id).find(d => d.code === code && d.active)
const needDealer = (ctx: Ctx, company: Company, code: string) => {
  if (!code) return undefined
  const d = dealerByCode(ctx, company, code)
  if (!d) throw new AppError('not_found', 404)
  return d
}
/** Work that came through a dealer belongs to the dealer's person, unless that person has left. */
const dealerOwner = (ctx: Ctx, d: Dealer | undefined) => (d && ctx.store.get<User>('users', d.userId)?.active ? d.userId : null)
const latestInput = (d: SavedDesign) => d.versions[d.versions.length - 1].input
const nearest = (n: number, step: number) => Math.round(n / step) * step

export interface Shown { kind: 'exact' | 'range' | 'hidden'; price: Money; high: Money; rent: { months: number; amount: Money }[] }
/** Turns the real price into what the shop chose to show. */
export function shownPrice(company: Company, p: Pricing, price: Money): Shown {
  if (!company.settings.publicPrices) return { kind: 'hidden', price: 0, high: 0, rent: [] }
  if (p.show === 'range') {
    // Rounded to about two figures, so that the exact price cannot be worked back.
    const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(price, 1))) - 1), off = (price * p.rangePct) / 100
    return { kind: 'range', price: nearest(price - off, step), high: nearest(price + off, step), rent: [] }
  }
  return { kind: 'exact', price, high: price, rent: p.rent.on ? p.rent.months.map(months => ({ months, amount: monthly(price, months, p.rent.yearlyPct) })) : [] }
}
const visitor = { slug: s.short, dealer: z.string().regex(/^[a-z0-9]{0,20}$/) }
const designId = z.string().regex(/^[0-9a-z]{16}$/)

export const prefabMethods = {
  'catalog.get': secured('user', s.none, ctx => { const c = readCatalog(ctx.store, ctx.company.id); return can(ctx.user.role, 'costs') ? c : withoutCosts(c) }),
  'models.save': saver('models', model, 'model.saved'),
  'finishes.save': saver('finishes', finish, 'finish.saved'),
  'openings.save': saver('openings', opening, 'opening.saved'),
  'items.save': saver('items', item, 'item.saved'),
  'options.save': saver('options', option, 'option.saved'),
  'rules.save': saver('rules', rule, 'rule.saved'),
  'regions.save': saver('regions', region, 'region.saved'),
  'rules.remove': secured('catalog', z.object({ id: s.id }), (ctx, i) => { ctx.store.del('rules', owned<Rule>(ctx, 'rules', i.id).id) }),
  'pricing.save': secured('catalog', pricing, (ctx, i) => { ctx.log('pricing.saved', ''); return ctx.store.put<Pricing>('pricing', { ...i, id: ctx.company.id, companyId: ctx.company.id }) }),
  'models.adjust': secured('catalog', z.object({ modelIds: z.array(s.id).min(1).max(200), pct: z.number().gt(-100).max(500) }), (ctx, i) => {
    for (const id of new Set(i.modelIds)) {
      const old = owned<Model>(ctx, 'models', id)
      ctx.store.put('models', mapPrices(old, n => n * (1 + i.pct / 100)))
      ctx.log('prices.adjusted', old.name.ar || old.name.en)
    }
  }),

  // ---------- ready plans ----------
  'plans.list': secured('sales', s.none, ctx => ctx.store.list<Plan>('plans', ctx.company.id)),
  'plans.save': secured('catalog', z.object({ ...base, about: s.text, input: designInput, isPublic: z.boolean() }), (ctx, i) => {
    if (i.id) owned<Plan>(ctx, 'plans', i.id)
    owned<Model>(ctx, 'models', i.input.modelId)
    if (check(readCatalog(ctx.store, ctx.company.id), i.input).length) throw new AppError('has_problems', 409)
    ctx.log('plan.saved', i.name.ar || i.name.en)
    return ctx.store.put<Plan>('plans', { ...i, input: { ...i.input, regionId: '' }, id: i.id ?? randomId(), companyId: ctx.company.id })
  }),
  'plans.remove': secured('catalog', z.object({ id: s.id }), (ctx, i) => { ctx.store.del('plans', owned<Plan>(ctx, 'plans', i.id).id) }),

  // ---------- saved designs ----------
  'designs.list': secured('sales', s.none, ctx => {
    const dealers = new Map(ctx.store.list<Dealer>('dealers', ctx.company.id).map(d => [d.id, d.name])), people = new Map(ctx.store.list<Customer>('customers', ctx.company.id).map(c => [c.id, c.name]))
    return mine(ctx, ctx.store.list<SavedDesign>('designs', ctx.company.id)).map(({ key: _, versions, ...d }) => ({
      ...d, dealer: dealers.get(d.dealerId) ?? null, customer: d.customerId ? people.get(d.customerId) ?? '' : '', n: versions.length, at: versions.at(-1)!.at, input: versions.at(-1)!.input,
    })).sort((a, b) => b.at.localeCompare(a.at))
  }),
  'designs.get': secured('sales', z.object({ id: s.id }), (ctx, i) => { const { key: _, ...d } = owned<SavedDesign>(ctx, 'designs', i.id); return d }),
  /** Staff changes are a new version, so the visitor's own design is never lost. */
  'designs.save': secured('sales', z.object({ id: s.id.optional(), name: s.short, input: designInput }), (ctx, i) => {
    const old = i.id ? owned<SavedDesign>(ctx, 'designs', i.id) : undefined
    const d: SavedDesign = old ?? { id: randomId(16), companyId: ctx.company.id, key: randomId(24), name: '', dealerId: '', ownerId: ctx.user.id, customerId: null, quoteId: null, versions: [] }
    d.versions.push({ n: d.versions.length + 1, at: ctx.now.toISOString(), by: ctx.user.name, input: i.input })
    d.name = i.name
    const { key: _, ...out } = ctx.store.put('designs', d)
    return out
  }),
  'designs.quote': secured('sales', z.object({ id: s.id, customerId: s.id }), (ctx, i) => {
    const d = owned<SavedDesign>(ctx, 'designs', i.id), customer = owned<Customer>(ctx, 'customers', i.customerId), ownerId = customer.ownerId ?? ctx.user.id
    if (!customer.ownerId) ctx.store.put('customers', { ...customer, ownerId })
    const q = draftQuote(ctx, customer.id, ownerId, [designLine(ctx, ctx.company, latestInput(d), d.name)])
    ctx.store.put('quotes', q)
    ctx.store.put('designs', { ...d, customerId: customer.id, quoteId: q.id, ownerId })
    ctx.log('quote.created', q.number)
    return { id: q.id }
  }),

  // ---------- dealers ----------
  'dealers.list': secured('catalog', s.none, ctx => {
    const { currency } = ctx.company.settings
    const orders = ctx.store.list<Order>('orders', ctx.company.id).filter(o => o.currency === currency), customers = ctx.store.list<Customer>('customers', ctx.company.id)
    return ctx.store.list<Dealer>('dealers', ctx.company.id).map(d => {
      const sold = orders.filter(o => o.ownerId === d.userId), net = sold.reduce((n, o) => n + o.totals.net, 0)
      return { ...d, leads: customers.filter(c => c.ownerId === d.userId).length, orders: sold.length, net, commission: pct(net, d.commissionPct) }
    })
  }),
  'dealers.save': secured('admin', dealer, (ctx, i) => {
    if (i.id) owned<Dealer>(ctx, 'dealers', i.id)
    // A dealer signs in as a salesperson, who only ever sees their own customers.
    if (owned<User>(ctx, 'users', i.userId).role !== 'sales') throw new AppError('dealer_role', 422)
    for (const id of i.regionIds) owned<Region>(ctx, 'regions', id)
    const others = ctx.store.list<Dealer>('dealers', ctx.company.id).filter(d => d.id !== i.id)
    if (others.some(d => d.code === i.code)) throw new AppError('slug_taken', 409)
    if (others.some(d => d.userId === i.userId)) throw new AppError('dealer_user', 409)
    ctx.log('dealer.saved', i.name.ar || i.name.en)
    return ctx.store.put<Dealer>('dealers', { ...i, id: i.id ?? randomId(), companyId: ctx.company.id })
  }),

  // ---------- public site ----------
  'site.catalog': open(z.object({ slug: s.short }), (ctx, i) => publicCatalog(readCatalog(ctx.store, companyBySlug(ctx, i.slug).id))),
  'site.shop': open(z.object(visitor), (ctx, i) => {
    const company = companyBySlug(ctx, i.slug), d = needDealer(ctx, company, i.dealer)
    const cat = readCatalog(ctx.store, company.id), shown = new Set(cat.models.filter(m => m.active && m.isPublic).map(m => m.id))
    return {
      dealer: d ? { name: d.name, phone: d.phone, address: d.address, regionIds: d.regionIds } : null,
      plans: ctx.store.list<Plan>('plans', company.id).filter(p => p.isPublic && shown.has(p.input.modelId) && !check(cat, p.input).length)
        .map(p => ({ id: p.id, name: p.name, about: p.about, input: p.input, shown: shownPrice(company, cat.pricing, priceLine(cat, p.input).unitPrice) })),
    }
  }),
  'site.estimate': open(z.object({ slug: s.short, input: designInput }), (ctx, i) => {
    const company = companyBySlug(ctx, i.slug), cat = readCatalog(ctx.store, company.id)
    if (!cat.models.some(m => m.id === i.input.modelId && m.active && m.isPublic)) throw new AppError('not_found', 404)
    const calc = priceLine(cat, i.input)
    return { problems: calc.problems, specs: calc.specs.filter(x => !x.staff), shown: shownPrice(company, cat.pricing, calc.unitPrice) }
  }),
  'site.save': limited(20, open(z.object({ ...visitor, id: designId.optional(), key: s.short, name: s.short, input: designInput }), (ctx, i) => {
    const company = companyBySlug(ctx, i.slug), dealer = needDealer(ctx, company, i.dealer)
    if (ctx.store.get<Model>('models', i.input.modelId)?.companyId !== company.id) throw new AppError('invalid', 422)
    const old = i.id ? ctx.store.get<SavedDesign>('designs', i.id) : undefined
    // Whoever opened a shared link has no key, so their changes become a design of their own.
    const same = old && old.companyId === company.id && old.key === i.key ? old : undefined
    if (same && JSON.stringify(latestInput(same)) === JSON.stringify(i.input) && same.name === i.name) return { id: same.id, key: same.key }
    const d: SavedDesign = same ?? { id: randomId(16), companyId: company.id, key: randomId(24), name: '', dealerId: dealer?.id ?? '', ownerId: dealerOwner(ctx, dealer), customerId: null, quoteId: null, versions: [] }
    d.name = i.name
    d.versions = [...d.versions.slice(-49), { n: (d.versions.at(-1)?.n ?? 0) + 1, at: ctx.now.toISOString(), by: '', input: i.input }]
    ctx.store.put('designs', d)
    return { id: d.id, key: d.key }
  })),
  'site.design': open(z.object({ slug: s.short, id: designId }), (ctx, i) => {
    const company = companyBySlug(ctx, i.slug), d = ctx.store.get<SavedDesign>('designs', i.id)
    if (!d || d.companyId !== company.id) throw new AppError('not_found', 404)
    return { id: d.id, name: d.name, input: latestInput(d) }
  }),
  /** A visitor asks for a quote on their design: a lead, a draft quote and, if they want one, a site visit. */
  'site.request': open(z.object({
    ...visitor, name: s.need, phone: z.string().trim().regex(/^[+\d][\d\s()-]{5,24}$/), email: s.email, address: s.short, note: s.long, visit: s.stamp.nullable(),
    design: z.object({ id: designId, key: s.short }).nullable(), title: s.short, qty: z.number().int().min(1).max(50), input: designInput,
  }), (ctx, i) => {
    const company = companyBySlug(ctx, i.slug), dealer = needDealer(ctx, company, i.dealer), ownerId = dealerOwner(ctx, dealer)
    ctx.company = company
    if (i.visit && !freeSlots(ctx, company, i.visit.slice(0, 10)).includes(i.visit.slice(11))) throw new AppError('slot_gone', 409)
    const line = designLine(ctx, company, i.input, i.title)
    if (!readCatalog(ctx.store, company.id).models.some(m => m.id === i.input.modelId && m.active && m.isPublic)) throw new AppError('invalid', 422)
    if (line.calc.problems.length) throw new AppError('design_problems', 409)
    const customer = ctx.store.put<Customer>('customers', {
      id: randomId(), companyId: company.id, name: i.name, phone: i.phone, email: i.email, address: i.address, source: dealer ? 'dealer' : 'website', ownerId, stage: 'lead',
      notes: i.note ? [{ at: ctx.now.toISOString(), by: i.name, text: i.note }] : [], createdAt: ctx.now.toISOString(),
    })
    if (i.visit) ctx.store.put<Appointment>('appointments', { id: randomId(), companyId: company.id, customerId: customer.id, userId: ownerId, kind: 'measure', start: i.visit, mins: company.settings.visitMins, status: 'requested', note: '' })
    const q = ctx.store.put('quotes', draftQuote(ctx, customer.id, ownerId ?? '', [{ ...line, qty: i.qty }]))
    const saved = i.design ? ctx.store.get<SavedDesign>('designs', i.design.id) : undefined
    if (saved && saved.companyId === company.id && saved.key === i.design!.key) ctx.store.put('designs', { ...saved, customerId: customer.id, quoteId: q.id })
    ctx.log('site.request', i.name)
    return { ok: true }
  }),
}
const designLine = (ctx: { store: Store }, company: Company, input: Design, room: string): Line => ({ id: randomId(), room, qty: 1, status: 'included', note: '', input, calc: priceLine(readCatalog(ctx.store, company.id), input) })
