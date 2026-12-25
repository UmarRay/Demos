import { AppError, companyBySlug, mine, open, owned, randomId, schemas as s, secured, type AuthedCtx, type Company, type Customer, type Rec, type Store, type Supplier } from '@sys/core'
import { z } from 'zod'
import { RATE_KEYS, type Catalog, type EdgeProfile, type Extra, type Fixture, type Material, type Photo, type PriceChange, type PriceList, type RateKey, type Rates, type Template } from './catalog'
import { priceLine } from './engine'
import { pieceInput, visitorCounter } from './input'
import { newPiece } from './shape'

const zero = { price: 0, cost: 0 }
const blankRates = (companyId: string): Rates => ({ id: companyId, companyId, items: Object.fromEntries(RATE_KEYS.map(k => [k, zero])) as Rates['items'], minM2: 1, stepM2: 0.1, gap: 5, trim: 20 })
export const readCatalog = (store: Store, companyId: string): Catalog => ({
  materials: store.list<Material>('materials', companyId), edges: store.list<EdgeProfile>('edges', companyId), fixtures: store.list<Fixture>('fixtures', companyId),
  extras: store.list<Extra>('extras', companyId), lists: store.list<PriceList>('priceLists', companyId), templates: store.list<Template>('templates', companyId),
  rates: store.get<Rates>('rates', companyId) ?? blankRates(companyId),
})
/** Sellers get prices to show, never purchase costs. */
export const withoutCosts = (c: Catalog): Catalog => ({
  ...c,
  materials: c.materials.map(m => ({ ...m, fabCostPerM2: 0, groups: m.groups.map(g => ({ ...g, costPerM2: 0 })) })),
  edges: c.edges.map(e => ({ ...e, costPerM: 0 })), fixtures: c.fixtures.map(f => ({ ...f, cutCost: 0, cost: 0 })), extras: c.extras.map(e => ({ ...e, cost: 0 })),
  rates: { ...c.rates, items: Object.fromEntries(Object.entries(c.rates.items).map(([k, r]) => [k, { ...r, cost: 0 }])) as Rates['items'] },
})
/** For the workshop and for visitors: shapes, sizes and names, with no money at all. */
export const withoutMoney = (c: Catalog): Catalog => {
  const open = withoutCosts(c)
  return {
    ...open, lists: [],
    materials: open.materials.map(m => ({ ...m, fabPerM2: 0, groups: m.groups.map(g => ({ ...g, perM2: 0 })), thicknesses: m.thicknesses.map(t => ({ ...t, pct: 0 })) })),
    edges: open.edges.map(e => ({ ...e, perM: 0 })), fixtures: open.fixtures.map(f => ({ ...f, cut: 0, price: 0 })), extras: open.extras.map(e => ({ ...e, price: 0 })),
    rates: { ...open.rates, items: blankRates('').items },
  }
}
/** What the shop offers visitors. The prices stay in it: call withoutMoney before sending it out. */
const offered = (c: Catalog): Catalog => ({
  ...c, lists: [],
  materials: c.materials.filter(m => m.active && m.isPublic).map(m => ({ ...m, supplierId: '', colors: m.colors.filter(x => x.active) })),
  edges: c.edges.filter(e => e.active && e.isPublic), fixtures: c.fixtures.filter(f => f.active && f.isPublic).map(f => ({ ...f, supplierId: '' })),
  extras: c.extras.filter(e => e.active && e.isPublic), templates: c.templates.filter(t => t.isPublic),
})

/** Plain shapes, so a new company can draw before it has a catalog. */
export function setup(store: Store, company: Company) {
  store.put('rates', blankRates(company.id))
  const shape = (ar: string, en: string, ...pieces: Template['pieces']) => store.put<Template>('templates', { id: randomId(), companyId: company.id, name: { ar, en }, isPublic: true, pieces })
  shape('سطح مستقيم', 'Straight run', newPiece('p1', 'rect', { a: 2600 }))
  shape('شكل L', 'L shape', newPiece('p1', 'L'))
  shape('شكل U', 'U shape', newPiece('p1', 'U', { a: 3200 }))
}

const size = z.number().int().min(1).max(20_000)
const signed = z.number().min(-90).max(500)
const flags = { active: z.boolean(), isPublic: z.boolean() }
const hex = z.string().regex(/^#[0-9a-f]{6}$/i)
const unique = (l: { id: string }[]) => new Set(l.map(x => x.id)).size === l.length
const color = z.object({ id: s.id, name: s.name2, groupId: s.id, base: hex, vein: hex, look: z.enum(['veined', 'speckled', 'cloudy', 'plain']), active: z.boolean() })
const material = z.object({
  id: s.id.optional(), name: s.name2, about: s.text, supplierId: s.id, ...flags, slabW: size.min(500), slabH: size.min(300), rotate: z.boolean(),
  billing: z.enum(['area', 'slab']), wastePct: z.number().min(0).max(200), fabPerM2: s.money, fabCostPerM2: s.money,
  thicknesses: z.array(z.object({ mm: z.number().int().min(3).max(200), pct: signed })).min(1).max(8).refine(l => new Set(l.map(t => t.mm)).size === l.length, 'each thickness once'),
  groups: z.array(z.object({ id: s.id, name: s.name2, perM2: s.money, costPerM2: s.money })).min(1).max(20).refine(unique, 'group ids repeat'),
  colors: z.array(color).max(120).refine(unique, 'colour ids repeat'),
}).refine(m => m.colors.every(c => m.groups.some(g => g.id === c.groupId)), 'a colour has no price group')
const edge = z.object({ id: s.id.optional(), name: s.name2, look: z.enum(['eased', 'bevel', 'bullnose', 'ogee', 'mitre']), perM: s.money, costPerM: s.money, ...flags })
const fixture = z.object({ id: s.id.optional(), kind: z.enum(['sink', 'hob', 'tap', 'socket']), name: s.name2, w: size.max(3000), h: size.max(2000), supplierId: s.id, cut: s.money, cutCost: s.money, price: s.money, cost: s.money, ...flags })
const extra = z.object({ id: s.id.optional(), name: s.name2, per: z.enum(['job', 'm2', 'm']), price: s.money, cost: s.money, auto: z.boolean(), ...flags })
const list = z.object({ id: s.id.optional(), name: s.name2, active: z.boolean(), stonePct: signed, workPct: signed, itemsPct: signed, groupPrices: z.record(s.id, s.money), customerIds: z.array(s.id).max(5000) })
const template = z.object({ id: s.id.optional(), name: s.name2, isPublic: z.boolean(), pieces: z.array(pieceInput).min(1).max(20) })
const rates = z.object({
  items: z.object(Object.fromEntries(RATE_KEYS.map(k => [k, z.object({ price: s.money, cost: s.money })])) as Record<RateKey, z.ZodObject<{ price: typeof s.money; cost: typeof s.money }>>),
  minM2: z.number().min(0).max(100), stepM2: z.number().min(0).max(5), gap: z.number().int().min(0).max(50), trim: z.number().int().min(0).max(100),
})

const photoId = (companyId: string, materialId: string, colorId: string) => `${companyId}.${materialId}.${colorId}`
function change(ctx: AuthedCtx, before: Material, what: string) {
  ctx.store.put<PriceChange>('priceChanges', { id: randomId(), companyId: ctx.company.id, at: ctx.now.toISOString(), by: ctx.user.name, materialId: before.id, what, before, undone: false })
}
/** Saves a catalog record of the caller's company, new or known. */
function keep<T extends Rec & { name: { ar: string; en: string } }>(ctx: AuthedCtx, coll: string, i: Omit<T, 'id' | 'companyId'> & { id?: string }) {
  if (i.id) owned<T>(ctx, coll, i.id)
  ctx.log('catalog.saved', i.name.ar || i.name.en)
  return ctx.store.put<T>(coll, { ...i, id: i.id ?? randomId(), companyId: ctx.company.id } as unknown as T)
}

export const counterMethods = {
  'catalog.get': secured('user', s.none, ctx => {
    const c = readCatalog(ctx.store, ctx.company.id), { role } = ctx.user
    if (role === 'owner' || role === 'manager') return c
    if (role !== 'sales') return withoutMoney(c)
    const own = new Set(mine(ctx, ctx.store.list<Customer>('customers', ctx.company.id)).map(x => x.id))
    return withoutCosts({ ...c, lists: c.lists.map(l => ({ ...l, customerIds: l.customerIds.filter(id => own.has(id)) })) })
  }),
  'materials.save': secured('catalog', material, (ctx, i) => {
    owned<Supplier>(ctx, 'suppliers', i.supplierId)
    const old = i.id ? owned<Material>(ctx, 'materials', i.id) : undefined
    if (old) change(ctx, old, 'edit')
    const photo = new Set(old?.colors.filter(c => c.photo).map(c => c.id))
    return keep<Material>(ctx, 'materials', { ...i, colors: i.colors.map(c => ({ ...c, photo: photo.has(c.id) })) })
  }),
  /** A picture of the real slab, or null to go back to the drawn stone. */
  'materials.photo': secured('catalog', z.object({ materialId: s.id, colorId: s.id, data: z.string().max(500_000).regex(/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/).nullable() }), (ctx, i) => {
    const m = owned<Material>(ctx, 'materials', i.materialId), c = m.colors.find(x => x.id === i.colorId)
    if (!c) throw new AppError('not_found', 404)
    const id = photoId(ctx.company.id, m.id, c.id)
    if (i.data) ctx.store.put<Photo>('photos', { id, companyId: ctx.company.id, data: i.data })
    else ctx.store.del('photos', id)
    c.photo = !!i.data
    ctx.store.put('materials', m)
  }),
  'materials.adjust': secured('catalog', z.object({ materialIds: z.array(s.id).min(1).max(200), pct: z.number().gt(-100).max(1000) }), (ctx, i) => {
    for (const id of new Set(i.materialIds)) {
      const m = owned<Material>(ctx, 'materials', id)
      change(ctx, m, `${i.pct > 0 ? '+' : ''}${i.pct}%`)
      ctx.store.put<Material>('materials', { ...m, groups: m.groups.map(g => ({ ...g, perM2: Math.round(g.perM2 * (1 + i.pct / 100)) })) })
      ctx.log('prices.adjusted', m.name.ar || m.name.en)
    }
  }),
  'prices.history': secured('catalog', s.none, ctx => ctx.store.list<PriceChange>('priceChanges', ctx.company.id)
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30).map(({ before, ...c }) => ({ ...c, name: before.name }))),
  /** Puts a stone back as it was before one change. Newer changes to it must be undone first. */
  'prices.undo': secured('catalog', z.object({ id: s.id }), (ctx, i) => {
    const c = owned<PriceChange>(ctx, 'priceChanges', i.id)
    const newer = ctx.store.list<PriceChange>('priceChanges', ctx.company.id).some(x => x.materialId === c.materialId && !x.undone && x.at > c.at)
    if (c.undone || newer) throw new AppError('undo_newer', 409)
    // Photos are not part of the history, so each colour keeps the state its photo is in now.
    const colors = c.before.colors.map(x => ({ ...x, photo: !!ctx.store.get<Photo>('photos', photoId(ctx.company.id, c.materialId, x.id)) }))
    ctx.store.put('materials', { ...c.before, colors })
    ctx.store.put('priceChanges', { ...c, undone: true })
    ctx.log('prices.undone', c.before.name.ar || c.before.name.en)
  }),
  'edges.save': secured('catalog', edge, (ctx, i) => keep<EdgeProfile>(ctx, 'edges', i)),
  'fixtures.save': secured('catalog', fixture, (ctx, i) => { owned<Supplier>(ctx, 'suppliers', i.supplierId); return keep<Fixture>(ctx, 'fixtures', i) }),
  'extras.save': secured('catalog', extra, (ctx, i) => keep<Extra>(ctx, 'extras', i)),
  'rates.save': secured('catalog', rates, (ctx, i) => { ctx.log('rates.saved', ''); return ctx.store.put<Rates>('rates', { ...i, id: ctx.company.id, companyId: ctx.company.id }) }),
  /** A customer has one price list, so joining one leaves the others. */
  'lists.save': secured('catalog', list, (ctx, i) => {
    for (const id of i.customerIds) owned<Customer>(ctx, 'customers', id)
    const saved = keep<PriceList>(ctx, 'priceLists', i)
    for (const l of ctx.store.list<PriceList>('priceLists', ctx.company.id)) {
      const left = l.customerIds.filter(id => !saved.customerIds.includes(id))
      if (l.id !== saved.id && left.length < l.customerIds.length) ctx.store.put('priceLists', { ...l, customerIds: left })
    }
    return saved
  }),
  /** Sellers keep drawings they use often. Only the catalog's keeper changes one or shows it to visitors. */
  'templates.save': secured(['sales', 'catalog'], template, (ctx, i) => {
    const keeper = ctx.user.role === 'owner' || ctx.user.role === 'manager'
    if (!keeper && (i.id || i.isPublic)) throw new AppError('forbidden', 403)
    return keep<Template>(ctx, 'templates', i)
  }),
  'templates.remove': secured('catalog', z.object({ id: s.id }), (ctx, i) => { ctx.store.del('templates', owned<Template>(ctx, 'templates', i.id).id) }),
  'photos.get': secured('user', z.object({ materialId: s.id, colorId: s.id }), (ctx, i) => ctx.store.get<Photo>('photos', photoId(ctx.company.id, i.materialId, i.colorId))?.data ?? null),

  'site.catalog': open(z.object({ slug: s.short }), (ctx, i) => withoutMoney(offered(readCatalog(ctx.store, companyBySlug(ctx, i.slug).id)))),
  /** Only what the pictures on a quote need, for every stone, since a quote may use one the site does not show. */
  'site.looks': open(z.object({ slug: s.short }), (ctx, i) => {
    const c = withoutMoney(readCatalog(ctx.store, companyBySlug(ctx, i.slug).id)), none = { ar: '', en: '' }
    return {
      ...c, edges: [], extras: [], templates: [],
      materials: c.materials.map(m => ({ ...m, name: none, about: none, supplierId: '', groups: [], colors: m.colors.map(x => ({ ...x, name: none })) })),
      fixtures: c.fixtures.map(f => ({ ...f, name: none, supplierId: '' })),
    }
  }),
  'site.photo': open(z.object({ slug: s.short, materialId: s.id, colorId: s.id }), (ctx, i) => ctx.store.get<Photo>('photos', photoId(companyBySlug(ctx, i.slug).id, i.materialId, i.colorId))?.data ?? null),
  'site.estimate': open(z.object({ slug: s.short, input: visitorCounter }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    const calc = priceLine(offered(readCatalog(ctx.store, c.id)), i.input, c.settings.currency)
    return { price: c.settings.publicPrices ? calc.unitPrice : null, problems: calc.problems, title: calc.title }
  }),
}
