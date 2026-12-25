import {
  AppError, companyBySlug, dayOf, draftQuote, freeSlots, latest, limited, mine, open, owned, randomId, schemas as s, secured, slow, stateOf, versionTotals,
  type Appointment, type AuthedCtx, type Company, type Ctx, type Customer, type Line, type Quote, type Rec, type Store, type Supplier,
} from '@sys/core'
import { z } from 'zod'
import {
  BODIES, DEFAULT_RULES, DEFAULT_STUDIO, FINISHES, GLASS, PANELS, PATTERNS, SERVICES,
  type CarClass, type CarModel, type Catalog, type Design, type Extra, type Film, type Package, type Photo, type Rules, type Studio, type Traffic,
} from './catalog'
import { FINISH, PART, SERVICE, advise, coveredParts, priceLine } from './engine'
import { carInput, hex, part, type CarInput } from './input'
import { renderer } from './render'

/** One request from the public studio, kept so the shop sees exactly what the visitor designed. */
export interface Lead extends Rec { customerId: string; quoteId: string; cars: CarInput[]; photoId: string; branchId: string; ai: boolean; createdAt: string }

export const readRules = (store: Store, companyId: string): Rules => store.get<Rules>('rules', companyId) ?? { ...DEFAULT_RULES, id: companyId, companyId }
export const readStudio = (store: Store, companyId: string): Studio => store.get<Studio>('studios', companyId) ?? { ...DEFAULT_STUDIO, id: companyId, companyId }
export const readCatalog = (store: Store, companyId: string): Catalog => ({
  classes: store.list<CarClass>('classes', companyId).sort((a, b) => a.order - b.order), models: store.list<CarModel>('models', companyId).sort((a, b) => `${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`)),
  films: store.list<Film>('films', companyId), packages: store.list<Package>('packages', companyId),
  designs: store.list<Design>('designs', companyId), extras: store.list<Extra>('extras', companyId), rules: readRules(store, companyId),
})
/** Sellers and visitors get prices to show, never what things cost the shop or how long they take. */
export const withoutCosts = (c: Catalog): Catalog => ({
  ...c, classes: c.classes.map(x => ({ ...x, hours: { wrap: 0, ppf: 0, tint: 0 } })), films: c.films.map(f => ({ ...f, costPerM: 0 })),
  designs: c.designs.map(d => ({ ...d, cost: 0 })), extras: c.extras.map(x => ({ ...x, cost: 0 })), rules: { ...c.rules, hourCost: 0 },
})
/**
 * What the public studio may read: no suppliers and, if the shop hides prices, no prices.
 * Anything not offered stays as a nameless, switched-off entry, so that a customer's earlier look keeps its colours.
 */
export function publicCatalog(c: Catalog, showPrices: boolean): Catalog {
  const o = withoutCosts(c)
  const n = (x: number) => (showPrices ? x : 0)
  const none = { ar: '', en: '' }
  return {
    ...o,
    films: o.films.map(f => (f.active && f.isPublic ? { ...f, supplierId: '', factorPct: showPrices ? f.factorPct : 100 }
      : { ...f, supplierId: '', factorPct: 100, name: none, about: none, active: false, colors: f.colors.map(k => ({ ...k, name: none, code: '' })) })),
    packages: o.packages.map(p => (p.active ? { ...p, pricePct: showPrices ? p.pricePct : null } : { ...p, name: none, about: none, pricePct: null })),
    designs: o.designs.map(d => (d.active ? { ...d, price: n(d.price) } : { ...d, name: none, price: 0 })),
    extras: o.extras.filter(x => x.active).map(x => ({ ...x, price: n(x.price) })),
    classes: o.classes.map(k => ({ ...k, base: { wrap: n(k.base.wrap), ppf: n(k.base.ppf), tint: n(k.base.tint) } })),
  }
}

const count = z.number().min(0).max(1000)
const each = <T extends z.ZodType>(v: T) => z.object({ wrap: v, ppf: v, tint: v })
const carClass = z.object({ id: s.id.optional(), name: s.name2, body: z.enum(BODIES), order: z.number().int().min(0).max(999), base: each(s.money), hours: each(count), paintM2: count, glassM2: count })
const film = z.object({
  id: s.id.optional(), service: z.enum(SERVICES), name: s.name2, about: s.text, finish: z.enum(FINISHES), clear: z.boolean(), factorPct: z.number().int().min(1).max(1000), costPerM: s.money,
  rollWidth: z.number().int().min(100).max(5000), years: z.number().int().min(0).max(30), supplierId: s.id, active: z.boolean(), isPublic: z.boolean(),
  colors: z.array(z.object({ id: s.id, name: s.name2, hex, code: s.short, vlt: z.number().int().min(1).max(100).optional() })).min(1).max(120),
}).refine(f => f.service !== 'tint' || f.colors.every(c => c.vlt), 'a tint needs its light percentage')
const pack = z.object({ id: s.id.optional(), service: z.enum(SERVICES), name: s.name2, about: s.text, parts: z.array(part).min(1).max(15), active: z.boolean(), pricePct: z.number().min(0).max(200).nullable() })
  .refine(p => p.parts.every(x => (p.service === 'tint') === (GLASS as readonly string[]).includes(x)), 'parts do not fit the service')
const sum100 = (o: Record<string, number>, keys: readonly string[]) => Math.abs(keys.reduce((n, k) => n + o[k], 0) - 100) < 0.05
const rules = z.object({
  shares: z.record(part, s.percent), customPct: s.percent, wastePct: s.percent, hourCost: s.money, removalPct: s.percent, step: z.number().int().min(1).max(1_000_000), legalVlt: s.percent,
}).refine(r => sum100(r.shares, PANELS) && sum100(r.shares, GLASS), 'shares must add up to 100')
/** Pictures arrive already reduced by the browser. */
const image = z.string().max(700_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/)
const studio = z.object({
  color: hex.or(z.literal('')), logo: z.string().max(200_000).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/).or(z.literal('')), title: s.text,
  branches: z.array(z.object({ id: s.id, name: s.name2, address: s.text, phone: s.short })).max(30), aiPrompt: z.string().trim().max(2000), aiMonthly: z.number().int().min(0).max(100_000),
})

/** Saves one catalog record after checking that it belongs to the caller's company. */
function put<T extends Rec>(ctx: AuthedCtx, coll: string, i: { id?: string; name: { ar: string; en: string } }, action: string) {
  if (i.id) owned<T>(ctx, coll, i.id)
  ctx.log(action, i.name.ar || i.name.en)
  return ctx.store.put(coll, { ...i, id: i.id ?? randomId(), companyId: ctx.company.id } as unknown as T)
}
function count1(ctx: Ctx, companyId: string, what: 'views' | 'previews') {
  if (ctx.user) return // staff looking at their own site are not visitors
  const day = dayOf(ctx.now), id = `${companyId}${day.replaceAll('-', '')}`
  const old = ctx.store.get<Traffic>('traffic', id) ?? { id, companyId, day, views: 0, previews: 0 }
  ctx.store.put('traffic', { ...old, [what]: old[what] + 1 })
}
const savePhoto = (ctx: Ctx, companyId: string, img: string) => ctx.store.put<Photo>('photos', { id: randomId(24), companyId, image: img, at: ctx.now.toISOString() }).id
export const carName = (cat: Catalog, i: CarInput, lang: 'ar' | 'en') => {
  const m = cat.models.find(x => x.id === i.modelId)
  const k = cat.classes.find(x => x.id === i.classId)
  return [m ? `${m.make} ${m.model}` : k ? k.name[lang] || k.name.ar : '', i.year ?? ''].filter(Boolean).join(' ')
}
const price = (c: Company, n: number) => (c.settings.publicPrices ? n : null)

/** The request an AI picture service receives, in English. */
export function promptFor(cat: Catalog, i: CarInput, extra: string) {
  const f = cat.films.find(x => x.id === i.filmId), c = f?.colors.find(x => x.id === i.colorId), d = i.service === 'wrap' ? cat.designs.find(x => x.id === i.designId) : undefined
  return [
    'Edit this photo of a car. Keep the car, its shape, the background, the light and the reflections exactly as they are.',
    `Apply ${SERVICE[i.service].en.toLowerCase()}: ${f?.name.en ?? ''}, ${c?.name.en ?? ''}${f?.clear ? ', transparent, keeping the original paint colour' : ` (${c?.hex})`}${i.service === 'tint' ? `, ${c?.vlt}% light transmission` : `, ${FINISH[f?.finish ?? 'gloss'].en.toLowerCase()} finish`}.`,
    `Only on: ${coveredParts(cat, i).map(p => PART[p].en.toLowerCase()).join(', ')}.`, d && `Add this design: ${d.name.en}, in ${i.accent}.`, extra,
  ].filter(Boolean).join(' ')
}

export const wrapMethods = {
  // ---------- catalog ----------
  'catalog.get': secured('user', s.none, ctx => {
    const c = readCatalog(ctx.store, ctx.company.id)
    return ['owner', 'manager'].includes(ctx.user.role) ? c : withoutCosts(c)
  }),
  'classes.save': secured('catalog', carClass, (ctx, i) => put<CarClass>(ctx, 'classes', i, 'class.saved')),
  /** Moves the base prices of every size up or down by one percentage. */
  'classes.adjust': secured('catalog', z.object({ service: z.enum(SERVICES), pct: z.number().gt(-100).max(500) }), (ctx, i) => {
    const { step } = readRules(ctx.store, ctx.company.id)
    for (const c of ctx.store.list<CarClass>('classes', ctx.company.id)) ctx.store.put('classes', { ...c, base: { ...c.base, [i.service]: Math.round((c.base[i.service] * (1 + i.pct / 100)) / step) * step } })
    ctx.log('prices.adjusted', `${SERVICE[i.service].ar} ${i.pct > 0 ? '+' : ''}${i.pct}%`)
  }),
  'models.save': secured('catalog', z.object({ id: s.id.optional(), make: s.need, model: s.need, classId: s.id }), (ctx, i) => {
    owned<CarClass>(ctx, 'classes', i.classId)
    if (i.id) owned<CarModel>(ctx, 'models', i.id)
    return ctx.store.put<CarModel>('models', { ...i, id: i.id ?? randomId(), companyId: ctx.company.id })
  }),
  'models.remove': secured('catalog', z.object({ id: s.id }), (ctx, i) => { ctx.store.del('models', owned<CarModel>(ctx, 'models', i.id).id) }),
  'films.save': secured('catalog', film, (ctx, i) => { owned<Supplier>(ctx, 'suppliers', i.supplierId); return put<Film>(ctx, 'films', i, 'film.saved') }),
  'packages.save': secured('catalog', pack, (ctx, i) => put<Package>(ctx, 'packages', i, 'package.saved')),
  'designs.save': secured('catalog', z.object({ id: s.id.optional(), name: s.name2, pattern: z.enum(PATTERNS), price: s.money, cost: s.money, active: z.boolean() }), (ctx, i) => put<Design>(ctx, 'designs', i, 'design.saved')),
  'extras.save': secured('catalog', z.object({ id: s.id.optional(), name: s.name2, services: z.array(z.enum(SERVICES)).min(1), price: s.money, cost: s.money, active: z.boolean() }), (ctx, i) => put<Extra>(ctx, 'extras', i, 'option.saved')),
  'rules.save': secured('catalog', rules, (ctx, i) => {
    ctx.store.put<Rules>('rules', { ...i, shares: i.shares as Rules['shares'], id: ctx.company.id, companyId: ctx.company.id })
    ctx.log('rules.saved', '')
  }),

  // ---------- pictures ----------
  'photos.save': limited(30, secured('sales', z.object({ image }), (ctx, i) => ({ id: savePhoto(ctx, ctx.company.id, i.image) }))),
  /** Removes the customer's picture for good, for example when they ask for it. */
  'photos.remove': secured('sales', z.object({ leadId: s.id }), (ctx, i) => {
    const lead = owned<Lead>(ctx, 'leads', i.leadId)
    owned<Customer>(ctx, 'customers', lead.customerId)
    ctx.store.del('photos', lead.photoId)
    ctx.store.put<Lead>('leads', { ...lead, photoId: '' })
    ctx.log('photo.removed', '')
  }),

  // ---------- studio requests ----------
  'leads.list': secured('sales', s.none, ctx => {
    const cat = readCatalog(ctx.store, ctx.company.id)
    const people = new Map(mine(ctx, ctx.store.list<Customer>('customers', ctx.company.id)).map(c => [c.id, c]))
    const quotes = new Map(ctx.store.list<Quote>('quotes', ctx.company.id).map(q => [q.id, q]))
    const branches = readStudio(ctx.store, ctx.company.id).branches
    return ctx.store.list<Lead>('leads', ctx.company.id).filter(l => people.has(l.customerId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(l => {
      const c = people.get(l.customerId)!, q = quotes.get(l.quoteId), v = q && latest(q)
      return {
        ...l, name: c.name, phone: c.phone, email: c.email, stage: c.stage, ownerId: c.ownerId, note: c.notes.at(-1)?.text ?? '', branch: branches.find(b => b.id === l.branchId)?.name ?? null,
        titles: l.cars.map(i => { const f = cat.films.find(x => x.id === i.filmId), k = f?.colors.find(x => x.id === i.colorId); return { car: carName(cat, i, 'ar'), carEn: carName(cat, i, 'en'), service: i.service, film: f?.name ?? { ar: '', en: '' }, color: k?.name ?? { ar: '', en: '' } } }),
        total: v ? versionTotals(v).total : 0, currency: v?.rules.currency ?? ctx.company.settings.currency, state: v ? stateOf(v, dayOf(ctx.now)) : null,
      }
    })
  }),
  /** Visits to the studio, pictures tried and requests sent, with the colours people ask for most. */
  'studio.stats': secured('reports', z.object({ from: s.day, to: s.day }), (ctx, i) => {
    const days = ctx.store.list<Traffic>('traffic', ctx.company.id).filter(t => t.day >= i.from && t.day <= i.to)
    const leads = ctx.store.list<Lead>('leads', ctx.company.id).filter(l => { const d = dayOf(new Date(l.createdAt)); return d >= i.from && d <= i.to })
    const cat = readCatalog(ctx.store, ctx.company.id)
    const styles = new Map<string, { film: Film; color: Film['colors'][number]; n: number }>()
    for (const c of leads.flatMap(l => l.cars)) {
      const f = cat.films.find(x => x.id === c.filmId), color = f?.colors.find(x => x.id === c.colorId)
      if (f && color) styles.set(f.id + color.id, { film: f, color, n: (styles.get(f.id + color.id)?.n ?? 0) + 1 })
    }
    return {
      views: days.reduce((n, d) => n + d.views, 0), previews: days.reduce((n, d) => n + d.previews, 0), leads: leads.length,
      styles: [...styles.values()].sort((a, b) => b.n - a.n).slice(0, 8).map(x => ({ film: x.film.name, color: x.color.name, hex: x.color.hex, n: x.n })),
    }
  }),
  'studio.get': secured('admin', s.none, ctx => {
    const st = readStudio(ctx.store, ctx.company.id), month = dayOf(ctx.now).slice(0, 7)
    return { studio: st, ai: { name: renderer()?.name ?? null, used: st.aiUsed.month === month ? st.aiUsed.n : 0 } }
  }),
  'studio.save': secured('admin', studio, (ctx, i) => {
    ctx.store.put<Studio>('studios', { ...readStudio(ctx.store, ctx.company.id), ...i })
    ctx.log('studio.saved', '')
  }),

  // ---------- public studio ----------
  'site.studio': open(z.object({ slug: s.short }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    const { color, logo, title, branches, aiMonthly } = readStudio(ctx.store, c.id)
    return { color, logo, title, branches, ai: !!renderer() && aiMonthly > 0 }
  }),
  'site.track': limited(30, open(z.object({ slug: s.short, what: z.enum(['views', 'previews']) }), (ctx, i) => count1(ctx, companyBySlug(ctx, i.slug).id, i.what))),
  'site.catalog': open(z.object({ slug: s.short }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    return publicCatalog(readCatalog(ctx.store, c.id), c.settings.publicPrices)
  }),
  'site.estimate': open(z.object({ slug: s.short, input: carInput }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    const cat = publicCatalog(readCatalog(ctx.store, c.id), true)
    const calc = priceLine(cat, i.input)
    return { price: price(c, calc.unitPrice), problems: calc.problems, title: calc.title, advice: advise(cat, i.input) }
  }),
  /** The AI picture, only once a service is connected and within the company's monthly limit. */
  'site.render': limited(6, slow(open(z.object({ slug: s.short, photo: image, input: carInput }), async (ctx, i) => {
    const c = companyBySlug(ctx, i.slug), r = renderer()
    if (!r) throw new AppError('no_ai', 409)
    const cat = publicCatalog(readCatalog(ctx.store, c.id), true)
    if (priceLine(cat, i.input).problems.length) throw new AppError('invalid', 422)
    const month = dayOf(ctx.now).slice(0, 7)
    // Counted before the call, so that parallel requests cannot pass the limit.
    const extra = ctx.store.atomic(() => {
      const st = readStudio(ctx.store, c.id), n = st.aiUsed.month === month ? st.aiUsed.n : 0
      if (n >= st.aiMonthly) throw new AppError('ai_limit', 429)
      ctx.store.put<Studio>('studios', { ...st, aiUsed: { month, n: n + 1 } })
      return st.aiPrompt
    })
    const out = image.safeParse((await r.render({ photo: i.photo, prompt: promptFor(cat, i.input, extra) })).image)
    if (!out.success) throw new AppError('invalid', 502)
    return { image: out.data }
  }))),
  /** Anyone with a picture's long random id can see it, the same way a quote link works. */
  'site.photo': open(z.object({ id: s.id }), (ctx, i) => {
    const p = ctx.store.get<Photo>('photos', i.id)
    if (!p) throw new AppError('not_found', 404)
    return { image: p.image }
  }),
  /** A visitor's design becomes a customer, a draft quote and, if they picked a time, a requested visit. */
  'site.request': open(z.object({
    slug: s.short, name: s.need, phone: z.string().trim().regex(/^[+\d][\d\s()-]{5,24}$/), email: s.email, note: s.long, visit: s.stamp.nullable(), branchId: s.id.or(z.literal('')),
    cars: z.array(carInput).max(10), image: image.nullable(), ai: z.boolean(),
  }).refine(r => r.cars.length || r.visit, 'needs a design or a visit'), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    ctx.company = c
    if (i.visit && !freeSlots(ctx, c, i.visit.slice(0, 10)).includes(i.visit.slice(11))) throw new AppError('slot_gone', 409)
    const cat = readCatalog(ctx.store, c.id), shown = publicCatalog(cat, true)
    if (i.branchId && !readStudio(ctx.store, c.id).branches.some(b => b.id === i.branchId)) throw new AppError('invalid', 422)
    const photoId = i.image ? savePhoto(ctx, c.id, i.image) : ''
    const cars = i.cars.map(x => ({ ...x, photoId }))
    if (cars.some(x => priceLine(shown, x).problems.length)) throw new AppError('invalid', 422)
    const at = ctx.now.toISOString()
    const customer: Customer = { id: randomId(), companyId: c.id, name: i.name, phone: i.phone, email: i.email, address: '', source: 'website', ownerId: null, stage: 'lead', notes: i.note ? [{ at, by: i.name, text: i.note }] : [], createdAt: at }
    ctx.store.put('customers', customer)
    if (i.visit) ctx.store.put<Appointment>('appointments', { id: randomId(), companyId: c.id, customerId: customer.id, userId: null, kind: 'measure', start: i.visit, mins: c.settings.visitMins, status: 'requested', note: '' })
    const lines = cars.map((x): Line => ({ id: randomId(), room: carName(cat, x, c.settings.lang), qty: 1, status: 'included', note: '', input: x, calc: priceLine(cat, x) }))
    const quoteId = lines.length ? ctx.store.put('quotes', draftQuote(ctx, customer.id, '', lines)).id : ''
    ctx.log('site.request', i.name)
    if (!cars.length) return { look: null }
    return { look: ctx.store.put<Lead>('leads', { id: randomId(24), companyId: c.id, customerId: customer.id, quoteId, cars, photoId, branchId: i.branchId, ai: i.ai, createdAt: at }).id }
  }),
  /** The page a visitor can share. It never says who made it. */
  'site.look': open(z.object({ slug: s.short, id: s.id }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug), lead = ctx.store.get<Lead>('leads', i.id)
    if (!lead || lead.companyId !== c.id) throw new AppError('not_found', 404)
    const cat = readCatalog(ctx.store, c.id)
    return {
      photoId: lead.photoId, ai: lead.ai, createdAt: lead.createdAt,
      cars: lead.cars.map(x => { const k = priceLine(cat, x); return { input: x, title: k.title, specs: k.specs.filter(p => !p.staff), price: price(c, k.unitPrice) } }),
    }
  }),
}
