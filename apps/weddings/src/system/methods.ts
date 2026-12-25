import {
  AppError, can, companyBySlug, draftQuote, freeSlots, latest, nextNumber, open, limited, owned, published, randomId, schemas as s, secured, stateOf, totalsFor, versionTotals,
  addDays, dayOf, type Appointment, type AuthedCtx, type Company, type Ctx, type Customer, type Line, type Order, type Quote, type Store, type Supplier,
} from '@sys/core'
import { z } from 'zod'
import { bySupplier, needs, paidFor } from './buying'
import { EVENT_KINDS, type Buy, type Catalog, type Design, type Ingredient, type Package, type Rental, type Rules, type WeddingEvent } from './catalog'
import { materialCosts, paymentPlan, priceLine } from './engine'
import { byToken, bookedOn, datedTasks, day, dayState, jobs, newEvent, readRules, rentalUse, warningsFor } from './events'
import { recipe, visitorInput, type LineInput } from './input'

const today = (ctx: Ctx) => dayOf(ctx.now)
export const readCatalog = (store: Store, companyId: string): Catalog => ({
  ingredients: store.list<Ingredient>('ingredients', companyId), designs: store.list<Design>('designs', companyId),
  rentals: store.list<Rental>('rentals', companyId), packages: store.list<Package>('packages', companyId), rules: readRules(store, companyId),
})
/** A multiplier next to a price gives the cost away, so sellers get neither. */
export const withoutCosts = (c: Catalog): Catalog => ({
  ...c, ingredients: c.ingredients.map(g => ({ ...g, cost: 0 })), designs: c.designs.map(d => ({ ...d, times: 0 })), rentals: c.rentals.map(r => ({ ...r, cost: 0 })),
  rules: { ...c.rules, times: { flower: 0, green: 0, supply: 0 }, labourPct: 0, hourCost: 0, tripCost: 0, kmCost: 0 },
})

const NONE = { ar: '', en: '' }
const front = <T extends { active: boolean; isPublic: boolean }>(x: T) => x.active && x.isPublic
/** The public site: names, pictures and prices. Recipes show which flowers, never how many. */
export function publicCatalog(c: Catalog, showPrices: boolean) {
  const price = (i: LineInput) => (showPrices ? priceLine(c, i).unitPrice : null)
  const shown = { designs: new Set(c.designs.filter(front).map(d => d.id)), rentals: new Set(c.rentals.filter(front).map(r => r.id)) }
  return {
    ingredients: c.ingredients.map(({ id, name, look, kind, hex }) => ({ id, name, look, kind, hex })),
    // A quote may hold a piece that the site does not offer: its picture is needed, its name is not.
    designs: c.designs.map(d => {
      const on = shown.designs.has(d.id)
      return { id: d.id, name: on ? d.name : NONE, about: on ? d.about : NONE, section: d.section, look: d.look, photo: d.photo, recipe: d.recipe.map(r => ({ id: r.id, qty: 1 })), shop: on && d.shop, isPublic: on, price: on ? price({ type: 'design', designId: d.id, size: 'regular', recipe: null, adjust: 0 }) : null }
    }),
    rentals: c.rentals.map(r => { const on = shown.rentals.has(r.id); return { id: r.id, name: on ? r.name : NONE, about: on ? r.about : NONE, look: r.look, photo: r.photo, isPublic: on, price: on ? price({ type: 'rental', rentalId: r.id, adjust: 0 }) : null } }),
    packages: c.packages.filter(front).map(p => ({ id: p.id, name: p.name, about: p.about, items: p.items.filter(i => (i.kind === 'design' ? shown.designs : shown.rentals).has(i.itemId)) })),
    seats: c.rules.seats, shopDays: c.rules.shopDays,
  }
}
export type PublicCatalog = ReturnType<typeof publicCatalog>

// ---------- shapes ----------
const image = z.string().max(260_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/)
const photo = image.or(z.literal(''))
const hex = z.string().regex(/^#[0-9a-f]{6}$/i)
const whole = z.number().int().min(0).max(100_000)
const date = s.day.or(z.literal(''))
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const ingredient = z.object({
  id: s.id.optional(), name: s.name2, kind: z.enum(['flower', 'green', 'supply']), hex, supplierId: s.id, cost: s.money, unit: z.enum(['stem', 'pc', 'm']),
  look: z.enum(['rose', 'peony', 'daisy', 'tulip', 'orchid', 'spray', 'round', 'frond', 'candle', 'vase', 'ribbon', 'foam']),
  pack: whole.min(1), waste: z.number().min(0).max(90), months: z.array(z.number().int().min(1).max(12)).max(12), active: z.boolean(),
})
const design = z.object({
  id: s.id.optional(), name: s.name2, about: s.text, section: z.enum(['personal', 'ceremony', 'reception']), photo, recipe: recipe.min(1),
  look: z.enum(['bouquet', 'boutonniere', 'low', 'tall', 'arch', 'aisle', 'garland', 'cake', 'stage']),
  mins: whole.max(10_000), times: z.number().min(0).max(20), fixed: s.money, active: z.boolean(), isPublic: z.boolean(), shop: z.boolean(),
})
const rental = z.object({
  id: s.id.optional(), name: s.name2, about: s.text, look: z.enum(['chair', 'frame', 'stand', 'lantern', 'table', 'backdrop']), photo,
  stock: whole, price: s.money, cost: s.money, active: z.boolean(), isPublic: z.boolean(),
})
const pack = z.object({
  id: s.id.optional(), name: s.name2, about: s.text, active: z.boolean(), isPublic: z.boolean(),
  items: z.array(z.object({ kind: z.enum(['design', 'rental']), itemId: s.id, qty: whole.min(1).max(500), per: z.enum(['event', 'table', 'guest']) })).min(1).max(40),
})
const later = z.array(z.object({ name: s.name2, pct: s.percent, days: whole.max(730) })).max(6)
const times = z.number().min(0.1).max(20)
const rules = z.object({
  times: z.object({ flower: times, green: times, supply: times }), labourPct: z.number().min(0).max(500), hourPrice: s.money, hourCost: s.money, tripPrice: s.money, tripCost: s.money, kmPrice: s.money, kmCost: s.money,
  roundTo: whole, maxAdjust: s.percent, outDays: whole.max(30), backDays: whole.max(30), eventsPerDay: whole.min(1).max(50), blocked: z.array(s.day).max(400), seats: whole.min(1).max(100), later,
  tasks: z.array(z.object({ text: s.need, days: whole.max(730) })).max(30), shopDays: whole.max(60),
})
const eventShape = z.object({
  kind: z.enum(EVENT_KINDS), date, time, venue: s.short, guests: whole.max(20_000), style: s.long, palette: z.array(hex).max(8), images: z.array(image).max(8), later,
  timeline: z.array(z.object({ id: s.id, time, what: s.need, who: s.short, shared: z.boolean() })).max(60),
  tasks: z.array(z.object({ id: s.id, text: s.need, due: date, done: z.boolean() })).max(60),
})
const contact = { slug: s.short, name: s.need, phone: z.string().trim().regex(/^[+\d][\d\s()-]{5,24}$/), email: s.email }
const wanted = z.array(z.object({ qty: z.number().int().min(1).max(999), input: visitorInput })).max(60)
const range = z.object({ from: s.day, to: s.day })

// ---------- helpers ----------
/** The event, for the seller who owns its quote and for everyone who runs orders. */
function jobFor(ctx: AuthedCtx, quoteId: string) {
  const quote = owned<Quote>(ctx, 'quotes', quoteId, can(ctx.user.role, 'orders'))
  return { quote, event: ctx.store.get<WeddingEvent>('events', quote.id), order: ctx.store.list<Order>('orders', ctx.company.id).find(o => o.quoteId === quote.id) }
}
/** Buying shows quantities to the workshop and money only to people who see costs. */
const buyFor = (ctx: AuthedCtx, b: Buy): Buy => can(ctx.user.role, 'costs') ? b : { ...b, items: b.items.map(i => ({ ...i, est: 0, paid: null })) }
const SECTION = { personal: { ar: 'باقات شخصية', en: 'Personal flowers' }, ceremony: { ar: 'المراسم', en: 'Ceremony' }, reception: { ar: 'الاستقبال', en: 'Reception' } }

/** A visitor's list as quote lines, grouped under the shop's own section names. */
function visitorLines(ctx: Ctx, company: Company, items: z.output<typeof wanted>): Line[] {
  const cat = readCatalog(ctx.store, company.id), lang = company.settings.lang
  return items.map(({ qty, input }) => {
    const item = input.type === 'design' ? cat.designs.find(d => d.id === input.designId) : cat.rentals.find(r => r.id === input.rentalId)
    if (!item || !front(item)) throw new AppError('invalid', 422)
    const room = 'section' in item ? SECTION[item.section][lang] : lang === 'ar' ? 'التأجير' : 'Rentals'
    return { id: randomId(), room, qty, status: 'included', note: '', input, calc: priceLine(cat, input) }
  })
}
function newCustomer(ctx: Ctx, i: { name: string; phone: string; email: string }, address: string, note: string): Customer {
  return ctx.store.put<Customer>('customers', {
    id: randomId(), companyId: ctx.company!.id, name: i.name, phone: i.phone, email: i.email, address, source: 'website', ownerId: null, stage: 'lead',
    notes: note ? [{ at: ctx.now.toISOString(), by: i.name, text: note }] : [], createdAt: ctx.now.toISOString(),
  })
}
const planFor = (q: Quote, e: WeddingEvent | undefined, order: Order | undefined, now: string) => {
  const t = order?.totals ?? versionTotals(published(q) ?? latest(q))
  return paymentPlan(t.total, t.deposit, e?.later ?? [], dayOf(new Date(order?.createdAt ?? now)), e?.date ?? '', order?.payments.reduce((n, p) => n + p.amount, 0) ?? 0)
}
const saver = <T extends { id: string; companyId: string }>(coll: string, action: string) => (ctx: AuthedCtx, i: Omit<T, 'id' | 'companyId'> & { id?: string }) => {
  if (i.id) owned<T>(ctx, coll, i.id)
  const name = (i as unknown as { name: { ar: string; en: string } }).name
  ctx.log(action, name.ar || name.en)
  return ctx.store.put<T>(coll, { ...i, id: i.id ?? randomId(), companyId: ctx.company.id } as unknown as T)
}

export const weddingMethods = {
  // ---------- catalog ----------
  'catalog.get': secured('user', s.none, ctx => {
    const c = readCatalog(ctx.store, ctx.company.id)
    return can(ctx.user.role, 'costs') ? c : withoutCosts(c)
  }),
  'ingredients.save': secured('catalog', ingredient, (ctx, i) => { owned<Supplier>(ctx, 'suppliers', i.supplierId); return saver<Ingredient>('ingredients', 'ingredient.saved')(ctx, i) }),
  'designs.save': secured('catalog', design, (ctx, i) => { for (const r of i.recipe) owned<Ingredient>(ctx, 'ingredients', r.id); return saver<Design>('designs', 'design.saved')(ctx, i) }),
  'rentals.save': secured('catalog', rental, saver<Rental>('rentals', 'rental.saved')),
  'packages.save': secured('catalog', pack, (ctx, i) => { for (const x of i.items) owned(ctx, x.kind === 'design' ? 'designs' : 'rentals', x.itemId); return saver<Package>('packages', 'package.saved')(ctx, i) }),
  'rules.save': secured('catalog', rules, (ctx, i) => { ctx.log('rules.saved', ''); return ctx.store.put<Rules>('rules', { ...i, id: ctx.company.id, companyId: ctx.company.id }) }),

  // ---------- events ----------
  'events.list': secured(['sales', 'orders'], range, (ctx, i) => {
    const people = new Map(ctx.store.list<Customer>('customers', ctx.company.id).map(c => [c.id, c.name]))
    const all = jobs(ctx, ctx.company.id), r = readRules(ctx.store, ctx.company.id), now = today(ctx)
    const seesAll = can(ctx.user.role, 'sales.all'), sells = can(ctx.user.role, 'sales')
    const events = all.filter(j => j.event?.date && j.event.date >= i.from && j.event.date <= i.to)
      .filter(j => seesAll || (sells ? j.quote.ownerId === ctx.user.id : !!j.order))
      .map(({ quote, event: e, order }) => ({
        id: quote.id, number: order?.number ?? quote.number, orderId: order?.id ?? null, customer: people.get(quote.customerId) ?? '', kind: e!.kind, date: e!.date, time: e!.time, venue: e!.venue, guests: e!.guests, palette: e!.palette,
        state: stateOf(latest(quote), now), stage: order?.stage ?? null, total: sells ? order?.totals.total ?? totalsFor(ctx, latest(quote)).total : null, currency: latest(quote).rules.currency,
        late: e!.tasks.filter(t => !t.done && t.due && t.due < now).length,
      })).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
    const full = [...new Set(all.flatMap(j => (j.event?.date && j.event.date >= i.from && j.event.date <= i.to ? [j.event.date] : [])))].filter(d => bookedOn(all, d) >= r.eventsPerDay)
    return { events, full, blocked: r.blocked.filter(d => d >= i.from && d <= i.to) }
  }),
  'events.get': secured(['sales', 'orders'], z.object({ quoteId: s.id }), (ctx, i) => {
    const { quote, event, order } = jobFor(ctx, i.quoteId)
    const lines = order?.lines ?? latest(quote).lines
    const rentals = [...lines.reduce((m, l) => { const x = l.input as LineInput; return x.type === 'rental' ? m.set(x.rentalId, (m.get(x.rentalId) ?? 0) + l.qty) : m }, new Map<string, number>())]
      .map(([id, qty]) => ({ id, qty, name: ctx.store.get<Rental>('rentals', id)?.name ?? NONE }))
    const r = readRules(ctx.store, ctx.company.id)
    return {
      event: event ?? newEvent(quote, r), isNew: !event, warnings: order?.stage === 'installed' ? [] : warningsFor(ctx, quote, event, lines), rentals,
      out: event?.date ? { from: day(event.date, -r.outDays), to: day(event.date, r.backDays) } : null,
      plan: can(ctx.user.role, 'sales') ? planFor(quote, event, order, ctx.now.toISOString()) : [],
    }
  }),
  'events.save': secured('sales', eventShape.extend({ quoteId: s.id }), (ctx, { quoteId, ...i }) => {
    const { quote, event, order } = jobFor(ctx, quoteId)
    const r = readRules(ctx.store, ctx.company.id)
    // Payment terms are part of what the customer signed.
    const e = datedTasks({ ...i, later: order ? event?.later ?? [] : i.later, returned: event?.returned, id: quote.id, companyId: quote.companyId, customerId: quote.customerId }, r)
    ctx.store.put('events', e)
    if (order && i.date && i.date !== event?.date) { ctx.store.put('orders', { ...order, due: i.date }); ctx.log('event.moved', order.number) }
  }),
  'events.task': secured(['sales', 'orders'], z.object({ quoteId: s.id, taskId: s.id, done: z.boolean() }), (ctx, i) => {
    const { event } = jobFor(ctx, i.quoteId)
    if (!event?.tasks.some(t => t.id === i.taskId)) throw new AppError('not_found', 404)
    ctx.store.put('events', { ...event, tasks: event.tasks.map(t => (t.id === i.taskId ? { ...t, done: i.done } : t)) })
  }),

  // ---------- rentals ----------
  'rentals.board': secured(['sales', 'orders'], z.object({ date: s.day }), (ctx, i) => {
    const use = rentalUse(jobs(ctx, ctx.company.id), readRules(ctx.store, ctx.company.id), i.date, today(ctx))
    return ctx.store.list<Rental>('rentals', ctx.company.id).filter(r => r.active).map(r => ({ id: r.id, name: r.name, stock: r.stock, ...(use.get(r.id) ?? { booked: 0, pending: 0 }) }))
  }),
  /** Closes the rental part of an event. Broken pieces leave the stock. */
  'rentals.return': secured('orders', z.object({ quoteId: s.id, broken: z.array(z.object({ rentalId: s.id, qty: whole })).max(100) }), (ctx, i) => {
    const { event, order } = jobFor(ctx, i.quoteId)
    if (!event || !order) throw new AppError('not_found', 404)
    if (event.returned) throw new AppError('exists', 409)
    const broken = i.broken.filter(b => b.qty > 0)
    for (const b of broken) {
      const sent = order.lines.reduce((n, l) => { const x = l.input as LineInput; return x.type === 'rental' && x.rentalId === b.rentalId ? n + l.qty : n }, 0)
      if (b.qty > sent) throw new AppError('invalid', 422)
      const r = owned<Rental>(ctx, 'rentals', b.rentalId)
      ctx.store.put('rentals', { ...r, stock: Math.max(0, r.stock - b.qty) })
    }
    ctx.store.put('events', { ...event, returned: { at: today(ctx), by: ctx.user.name, broken } })
    ctx.log('rentals.returned', order.number)
  }),

  // ---------- buying ----------
  'buy.needs': secured('orders', range, (ctx, i) => {
    const show = can(ctx.user.role, 'costs')
    return bySupplier(ctx, ctx.company.id, needs(ctx, ctx.company.id, i.from, i.to)).map(g => ({ ...g, items: g.items.map(n => ({ ...n, est: show ? n.est : 0 })) }))
  }),
  /** Turns the open needs into one draft order per supplier. Needs already covered by an order are left out. */
  'buy.create': secured('orders', range.extend({ supplierId: s.id.optional() }), (ctx, i) => {
    const groups = bySupplier(ctx, ctx.company.id, needs(ctx, ctx.company.id, i.from, i.to)).filter(g => !i.supplierId || g.supplierId === i.supplierId)
    if (!groups.length) throw new AppError('empty', 409)
    for (const g of groups) {
      const b = ctx.store.put<Buy>('buys', {
        id: randomId(), companyId: ctx.company.id, number: nextNumber(ctx, 'B'), supplierId: g.supplierId, status: 'draft', createdAt: ctx.now.toISOString(), needBy: g.needBy,
        items: g.items.map(({ ref, label, unit, pack, packs, est, by }) => ({ ref, label, unit, pack, packs, est, by, paid: null })),
      })
      ctx.log('buy.created', b.number)
    }
  }),
  'buy.list': secured('orders', s.none, ctx => {
    const names = new Map(ctx.store.list<Supplier>('suppliers', ctx.company.id).map(x => [x.id, x]))
    return ctx.store.list<Buy>('buys', ctx.company.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.number.localeCompare(a.number)).map(b => ({ ...buyFor(ctx, b), supplier: names.get(b.supplierId)?.name ?? '', phone: names.get(b.supplierId)?.phone ?? '' }))
  }),
  'buy.update': secured('orders', z.object({ id: s.id, status: z.enum(['draft', 'ordered', 'received']), items: z.array(z.object({ ref: s.id, packs: whole.min(1), paid: s.money.nullable() })).max(300) }), (ctx, i) => {
    const b = owned<Buy>(ctx, 'buys', i.id)
    const costs = can(ctx.user.role, 'costs')
    const items = b.items.map(x => {
      const n = i.items.find(y => y.ref === x.ref)
      return n ? { ...x, packs: n.packs, est: Math.round((x.est / x.packs) * n.packs), paid: costs ? n.paid : x.paid } : x
    })
    if (b.status !== i.status) ctx.log(`buy.${i.status}`, b.number)
    ctx.store.put<Buy>('buys', { ...b, status: i.status, items })
  }),
  /** Only a draft can go: its needs return to the shopping list. */
  'buy.delete': secured('orders', z.object({ id: s.id }), (ctx, i) => {
    if (owned<Buy>(ctx, 'buys', i.id).status !== 'draft') throw new AppError('locked', 409)
    ctx.store.del('buys', i.id)
  }),
  'profit.list': secured('costs', s.none, ctx => {
    const people = new Map(ctx.store.list<Customer>('customers', ctx.company.id).map(c => [c.id, c.name]))
    const buys = ctx.store.list<Buy>('buys', ctx.company.id)
    return jobs(ctx, ctx.company.id).filter(j => j.order).map(({ order, event }) => {
      const o = order!, paid = paidFor(buys, o)
      const planned = new Map<string, number>()
      for (const m of o.lines.flatMap(materialCosts)) planned.set(m.ref, (planned.get(m.ref) ?? 0) + m.cost)
      const flowers = [...planned.values()].reduce((n, x) => n + x, 0)
      const real = [...planned].reduce((n, [ref, cost]) => n + (paid.get(ref) ?? cost), 0)
      const cost = o.totals.cost - flowers + real
      return {
        id: o.id, number: o.number, customer: people.get(o.customerId) ?? '', date: event?.date ?? '', currency: o.currency, net: o.totals.net,
        flowers, real, known: [...planned.keys()].filter(r => paid.has(r)).length, parts: planned.size, planned: o.totals.margin, profit: o.totals.net - cost, pct: o.totals.net ? ((o.totals.net - cost) / o.totals.net) * 100 : 0,
      }
    }).sort((a, b) => b.date.localeCompare(a.date))
  }),

  // ---------- public site ----------
  'site.catalog': open(z.object({ slug: s.short }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    return publicCatalog(readCatalog(ctx.store, c.id), c.settings.publicPrices)
  }),
  'site.estimate': open(z.object({ slug: s.short, items: wanted }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    const prices = visitorLines(ctx, c, i.items).map(l => l.calc.unitPrice * l.qty)
    return c.settings.publicPrices ? { prices, total: prices.reduce((n, x) => n + x, 0) } : { prices: null, total: null }
  }),
  'site.date': open(z.object({ slug: s.short, date: s.day }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    const state = dayState(jobs(ctx, c.id), readRules(ctx.store, c.id), i.date, today(ctx))
    return { state: state === 'blocked' ? 'full' as const : state }
  }),
  /** An inquiry opens a customer, an event, a draft quote with the pieces they liked and, if they chose one, a consultation. */
  'site.inquire': limited(5, open(z.object({
    ...contact, kind: z.enum(['wedding', 'engagement', 'henna', 'corporate', 'other']), date, guests: whole.max(5000), venue: s.short, style: z.string().trim().max(1000), palette: z.array(hex).max(8),
    images: z.array(image).max(3), visit: s.stamp.nullable(), items: wanted,
  }), (ctx, i) => {
    const company = ctx.company = companyBySlug(ctx, i.slug)
    if (i.date && i.date < today(ctx)) throw new AppError('invalid', 422)
    if (i.visit && !freeSlots(ctx, company, i.visit.slice(0, 10)).includes(i.visit.slice(11))) throw new AppError('slot_gone', 409)
    const customer = newCustomer(ctx, i, i.venue, i.style)
    if (i.visit) ctx.store.put<Appointment>('appointments', { id: randomId(), companyId: company.id, customerId: customer.id, userId: null, kind: 'measure', start: i.visit, mins: company.settings.visitMins, status: 'requested', note: '' })
    const quote = ctx.store.put('quotes', draftQuote(ctx, customer.id, '', visitorLines(ctx, company, i.items)))
    const { kind, date, guests, venue, style, palette, images } = i
    ctx.store.put('events', newEvent(quote, readRules(ctx.store, company.id), { kind, date, guests, venue, style, palette, images }))
    ctx.log('site.request', i.name)
    return { ok: true }
  })),
  /** The online shop: ready designs with a set day. The answer is a normal quote link, already sent, to approve and pay. */
  'site.shop': limited(5, open(z.object({ ...contact, date: s.day, address: s.need, note: z.string().trim().max(500), items: wanted.min(1) }), (ctx, i) => {
    const company = ctx.company = companyBySlug(ctx, i.slug)
    const r = readRules(ctx.store, company.id)
    if (!company.settings.publicPrices || i.date < dayOf(addDays(ctx.now, r.shopDays)) || r.blocked.includes(i.date)) throw new AppError('invalid', 422)
    for (const { input } of i.items) if (input.type !== 'design' || !ctx.store.get<Design>('designs', input.designId)?.shop) throw new AppError('invalid', 422)
    const lines = visitorLines(ctx, company, i.items)
    if (lines.some(l => l.calc.problems.length)) throw new AppError('invalid', 422)
    const customer = newCustomer(ctx, i, i.address, i.note)
    const quote = draftQuote(ctx, customer.id, '', lines)
    quote.versions[0].rules.depositPct = 100 // ready pieces are paid in full
    Object.assign(quote.versions[0], { status: 'sent', sentAt: ctx.now.toISOString(), validUntil: i.date })
    ctx.store.put('quotes', quote)
    ctx.store.put('events', newEvent(quote, r, { kind: 'shop', date: i.date, time: '12:00', venue: i.address, style: i.note, tasks: [], later: [] }))
    ctx.log('site.request', i.name)
    return { token: quote.token }
  })),
  'site.event': open(z.object({ token: s.id }), (ctx, i) => {
    const { quote, order } = byToken(ctx, i.token)
    const e = ctx.store.get<WeddingEvent>('events', quote.id)
    const plan = planFor(quote, e, order, ctx.now.toISOString())
    return {
      event: e ? { kind: e.kind, date: e.date, time: e.time, venue: e.venue, guests: e.guests, style: e.style, palette: e.palette, images: e.images, timeline: e.timeline.filter(t => t.shared).map(({ time, what }) => ({ time, what })) } : null,
      plan, signed: !!order, currency: published(quote)!.rules.currency, picked: published(quote)!.picked, canPay: ctx.demo && !!order?.payments.length && plan.some(p => p.paid < p.amount),
    }
  }),
  /** Demo only, like the shared deposit button: records the next payment of the plan. */
  'site.payNext': open(z.object({ token: s.id }), (ctx, i) => {
    if (!ctx.demo) throw new AppError('not_found', 404)
    const { quote, order } = byToken(ctx, i.token)
    if (!order?.payments.length) throw new AppError('not_found', 404)
    const next = planFor(quote, ctx.store.get<WeddingEvent>('events', quote.id), order, ctx.now.toISOString()).find(p => p.paid < p.amount)
    if (!next) throw new AppError('exists', 409)
    order.payments.push({ id: randomId(), at: ctx.now.toISOString(), amount: next.amount - next.paid, method: 'demo', by: '' })
    ctx.store.put('orders', order)
  }),
}
