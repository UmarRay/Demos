import {
  AppError, addDays, can, companyBySlug, dayOf, draftQuote, latest, limited, nextNumber, open, owned, published, randomId, schemas as s, secured,
  type AuthedCtx, type Company, type Ctx, type Customer, type Order, type Quote, type coreMethods, type Store, type Supplier,
} from '@sys/core'
import { z } from 'zod'
import { budget, isBuilt, review, surveyLines } from './build'
import { GLYPHS, SYSTEMS, drawingCatalog, publicCatalog, readCatalog, redact, type CableType, type CarePlan, type Product, type Setup } from './catalog'
import { design, publicDesign } from './input'
import { INSTALL, SHARE_MODES, type Comment, type Design, type Install, type Photo, type Share, type Snapshot, type Survey } from './survey'

const count = z.number().int().min(0).max(100_000)
const product = z.object({
  id: s.id.optional(), sku: z.string().trim().max(60), name: s.name2, about: s.text, system: z.enum(SYSTEMS), glyph: z.enum(GLYPHS), supplierId: s.id, active: z.boolean(), isPublic: z.boolean(), outdoor: z.boolean(),
  price: s.money, cost: s.money, hours: z.number().min(0).max(200), watts: z.number().min(0).max(10_000), warrantyMonths: z.number().int().min(0).max(240),
  accessories: z.array(z.object({ productId: s.id, standard: z.boolean() })).max(30), kind: z.enum(['device', 'node', 'accessory', 'drive', 'kit']),
  cover: z.object({ fovMin: z.number().min(1).max(360), fovMax: z.number().min(1).max(360), range: z.number().int().min(100).max(500_000), px: count, mbps: z.number().min(0).max(1000) }).refine(c => c.fovMin <= c.fovMax, 'the narrow angle is above the wide one').nullable(),
  poe: z.object({ ports: z.number().int().min(1).max(500), watts: z.number().min(0).max(20_000) }).nullable(),
  recorder: z.object({ channels: z.number().int().min(1).max(1000), mbps: z.number().min(1).max(100_000), bays: z.number().int().min(1).max(100) }).nullable(),
  tb: z.number().min(0).max(1000), parts: z.array(z.object({ productId: s.id, qty: z.number().int().min(1).max(99) })).max(30),
}).refine(p => p.kind !== 'kit' || p.parts.length > 0, 'a set needs parts').refine(p => p.kind !== 'drive' || p.tb > 0, 'a disk needs a size')
const cable = z.object({ id: s.id.optional(), name: s.name2, supplierId: s.id, active: z.boolean(), perM: s.money, costPerM: s.money, hoursPer100m: z.number().min(0).max(200), maxLength: z.number().int().min(0).max(100_000_000), systems: z.array(z.enum(SYSTEMS)) })
const care = z.object({ id: s.id.optional(), name: s.name2, about: s.text, active: z.boolean(), perMonth: s.money, costPerMonth: s.money })
const setup = z.object({
  hourPrice: s.money, hourCost: s.money, lowPct: z.number().min(10).max(100), highPct: z.number().min(100).max(500), slackPct: z.number().min(0).max(100),
  levels: z.object({ detect: z.number().min(1).max(5000), observe: z.number().min(1).max(5000), recognise: z.number().min(1).max(5000), identify: z.number().min(1).max(5000) }),
}).refine(({ levels: l }) => l.detect < l.observe && l.observe < l.recognise && l.recognise < l.identify, 'levels must rise')
const picture = z.string().max(1_500_000).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/)
const install = z.object({ deviceId: s.id, status: z.enum(INSTALL), serial: z.string().trim().max(80), ip: z.string().trim().max(60), installedAt: s.day.or(z.literal('')), note: z.string().trim().max(500) })
const spot = { floorId: s.id, x: z.number().int().nullable(), y: z.number().int().nullable(), text: s.long.min(1).max(1000) }
const MAX_PHOTOS = 120, MAX_COMMENTS = 500

// ---------- who may open which survey ----------
const orderedQuotes = (ctx: AuthedCtx) => new Set(ctx.store.list<Order>('orders', ctx.company.id).map(o => o.quoteId))
/** A survey follows its customer: whoever may open the customer may open it. Installers open the ones that became orders. */
function surveyFor(ctx: AuthedCtx, id: string, install = false): Survey {
  const v = owned<Survey>(ctx, 'surveys', id)
  if (install && can(ctx.user.role, 'orders')) {
    const orders = orderedQuotes(ctx)
    if (can(ctx.user.role, 'sales.all') || v.quoteIds.some(q => orders.has(q))) return v
  }
  if (!can(ctx.user.role, 'sales')) throw new AppError('not_found', 404)
  owned<Customer>(ctx, 'customers', v.customerId)
  return v
}
const of = <T extends { surveyId: string }>(store: Store, coll: string, v: Survey) => store.list<T & { id: string; companyId: string }>(coll, v.companyId).filter(x => x.surveyId === v.id)
const devicesOf = (d: Design) => d.floors.flatMap(f => f.devices)

function checkDesign(ctx: AuthedCtx, v: Pick<Survey, 'id' | 'companyId'>, d: Design) {
  const known = new Set(ctx.store.list<Product>('products', ctx.company.id).map(p => p.id))
  // A product removed later may stay on an old plan, where the review reports it; one from another company may not.
  for (const x of devicesOf(d)) if (!known.has(x.productId) && ctx.store.get('products', x.productId)) throw new AppError('not_found', 404)
  for (const f of d.floors) if (f.imageId && ctx.store.get<Photo>('photos', f.imageId)?.surveyId !== v.id) throw new AppError('not_found', 404)
}
export function newSurvey(ctx: Ctx, customer: Customer, name: string, address: string, d: Design): Survey {
  const at = ctx.now.toISOString()
  return ctx.store.put<Survey>('surveys', {
    id: randomId(), companyId: customer.companyId, number: nextNumber(ctx, 'S'), customerId: customer.id, name, address, createdAt: at, updatedAt: at, updatedBy: ctx.user?.name ?? customer.name,
    rev: 1, archived: false, quoteIds: [], ...d,
  })
}
const blankDesign = (): Design => ({ floors: [{ id: randomId(), name: 'الأرضي', w: 20_000, h: 14_000, ceiling: 3000, imageId: '', walls: [], rooms: [], devices: [], cables: [] }], days: 30, hours: 24 })

function saveInstall(ctx: Ctx, v: Survey, i: z.infer<typeof install>, by: string) {
  if (!devicesOf(v).some(d => d.id === i.deviceId)) throw new AppError('not_found', 404)
  const old = of<Install>(ctx.store, 'installs', v).find(x => x.deviceId === i.deviceId)
  return ctx.store.put<Install>('installs', {
    ...i, id: old?.id ?? randomId(), companyId: v.companyId, surveyId: v.id, by, at: ctx.now.toISOString(),
    installedAt: i.installedAt || (i.status === 'live' ? dayOf(ctx.now) : ''),
  })
}
function addComment(ctx: Ctx, v: Survey, i: { floorId: string; x: number | null; y: number | null; text: string }, by: string, guest: boolean) {
  if (!v.floors.some(f => f.id === i.floorId)) throw new AppError('not_found', 404)
  if (of(ctx.store, 'comments', v).length >= MAX_COMMENTS) throw new AppError('invalid', 422)
  return ctx.store.put<Comment>('comments', { ...i, id: randomId(), companyId: v.companyId, surveyId: v.id, by, guest, at: ctx.now.toISOString(), done: false })
}

/** Follows a guest link. An expired link looks the same as one that never existed. */
function byShare(ctx: Ctx, token: string) {
  const share = ctx.store.get<Share>('shares', token)
  const v = share && ctx.store.get<Survey>('surveys', share.surveyId)
  const company = share && ctx.store.get<Company>('companies', share.companyId)
  if (!share || !v || v.archived || !company?.active || share.expires < dayOf(ctx.now)) throw new AppError('not_found', 404)
  return { share, v, company }
}
/** Notes on devices are for the team, so a plan that leaves the company goes without them. */
const publicFloors = (d: Design) => d.floors.map(f => ({ ...f, devices: f.devices.map(x => ({ ...x, note: '' })) }))
const face = (c: Company) => ({ slug: c.slug, name: c.name, phone: c.settings.phone })
const planImages = (store: Store, d: Design) => Object.fromEntries(d.floors.flatMap(f => { const p = f.imageId && store.get<Photo>('photos', f.imageId); return p ? [[f.imageId, p.data]] : [] }))

const raise = (n: number, pct: number) => Math.max(0, Math.round(n * (1 + pct / 100)))

export const surveyMethods = (core: ReturnType<typeof coreMethods>) => ({
  // ---------- catalog ----------
  'catalog.get': secured('user', s.none, ctx => {
    const { role } = ctx.user
    return redact(readCatalog(ctx.store, ctx.company.id), { cost: can(role, 'costs'), price: can(role, 'sales') })
  }),
  'products.save': secured('catalog', product, (ctx, i) => {
    owned<Supplier>(ctx, 'suppliers', i.supplierId)
    if (i.id) owned<Product>(ctx, 'products', i.id)
    for (const a of i.accessories) owned<Product>(ctx, 'products', a.productId)
    for (const p of i.parts) if (p.productId === i.id || owned<Product>(ctx, 'products', p.productId).kind === 'kit') throw new AppError('nested_kit', 422)
    ctx.log('product.saved', i.name.ar || i.name.en)
    return ctx.store.put<Product>('products', { ...i, id: i.id ?? randomId(), companyId: ctx.company.id })
  }),
  /** Updates prices from a supplier's list, matched by model number. Unknown numbers are reported, not created. */
  'products.prices': secured('catalog', z.object({ rows: z.array(z.object({ sku: z.string().trim().min(1).max(60), price: s.money.nullable(), cost: s.money.nullable() })).min(1).max(2000) }), (ctx, i) => {
    const bySku = new Map(ctx.store.list<Product>('products', ctx.company.id).filter(p => p.sku).map(p => [p.sku.toLowerCase(), p]))
    const unknown: string[] = []
    let changed = 0
    for (const r of i.rows) {
      const p = bySku.get(r.sku.toLowerCase())
      if (!p) { unknown.push(r.sku); continue }
      ctx.store.put<Product>('products', { ...p, price: r.price ?? p.price, cost: r.cost ?? p.cost })
      changed++
    }
    if (changed) ctx.log('prices.imported', String(changed))
    return { changed, unknown }
  }),
  'products.adjust': secured('catalog', z.object({ systems: z.array(z.enum(SYSTEMS)).min(1), pct: z.number().min(-90).max(500) }), (ctx, i) => {
    const hit = ctx.store.list<Product>('products', ctx.company.id).filter(p => i.systems.includes(p.system) && p.price > 0)
    for (const p of hit) ctx.store.put<Product>('products', { ...p, price: raise(p.price, i.pct) })
    ctx.log('prices.adjusted', `${i.pct > 0 ? '+' : ''}${i.pct}%`)
    return { changed: hit.length }
  }),
  'cables.save': secured('catalog', cable, (ctx, i) => {
    owned<Supplier>(ctx, 'suppliers', i.supplierId)
    if (i.id) owned<CableType>(ctx, 'cables', i.id)
    ctx.log('product.saved', i.name.ar || i.name.en)
    return ctx.store.put<CableType>('cables', { ...i, id: i.id ?? randomId(), companyId: ctx.company.id })
  }),
  'care.save': secured('catalog', care, (ctx, i) => {
    if (i.id) owned<CarePlan>(ctx, 'care', i.id)
    ctx.log('product.saved', i.name.ar || i.name.en)
    return ctx.store.put<CarePlan>('care', { ...i, id: i.id ?? randomId(), companyId: ctx.company.id })
  }),
  'setup.save': secured('catalog', setup, (ctx, i) => {
    ctx.log('setup.saved', '')
    return ctx.store.put<Setup>('setup', { ...i, id: ctx.company.id, companyId: ctx.company.id })
  }),

  // ---------- surveys ----------
  'surveys.list': secured(['sales', 'orders'], s.none, ctx => {
    const customers = new Map(ctx.store.list<Customer>('customers', ctx.company.id).map(c => [c.id, c]))
    const orders = ctx.store.list<Order>('orders', ctx.company.id)
    const installs = Map.groupBy(ctx.store.list<Install>('installs', ctx.company.id), x => x.surveyId)
    const comments = Map.groupBy(ctx.store.list<Comment>('comments', ctx.company.id).filter(c => !c.done), x => x.surveyId)
    const cat = readCatalog(ctx.store, ctx.company.id)
    const { role } = ctx.user
    const seesCustomer = (v: Survey) => can(role, 'sales.all') || (can(role, 'sales') && customers.get(v.customerId)?.ownerId === ctx.user.id)
    return ctx.store.list<Survey>('surveys', ctx.company.id).flatMap(v => {
      const order = orders.find(o => v.quoteIds.includes(o.quoteId))
      if (!seesCustomer(v) && !(can(role, 'orders') && order)) return []
      const devices = devicesOf(v), b = can(role, 'sales') ? budget(v, cat) : null
      return [{
        id: v.id, number: v.number, name: v.name, address: v.address, customer: customers.get(v.customerId)?.name ?? '', updatedAt: v.updatedAt, archived: v.archived, floors: v.floors.length, devices: devices.length,
        live: installs.get(v.id)?.filter(x => x.status === 'live' && devices.some(d => d.id === x.deviceId)).length ?? 0, comments: comments.get(v.id)?.length ?? 0,
        orderId: order?.id ?? null, due: order?.due ?? '', quoted: v.quoteIds.length > 0, low: b?.low ?? 0, high: b?.high ?? 0,
      }]
    }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }),
  /** Opens by the survey's id, or by the id of the order it turned into. */
  'surveys.get': secured(['sales', 'orders'], z.object({ id: s.id }), (ctx, i) => {
    const orders = ctx.store.list<Order>('orders', ctx.company.id)
    const order = orders.find(o => o.id === i.id)
    const id = order ? ctx.store.list<Survey>('surveys', ctx.company.id).find(x => x.quoteIds.includes(order.quoteId))?.id : i.id
    if (!id) throw new AppError('no_survey', 404)
    const v = surveyFor(ctx, id, true)
    const c = ctx.store.get<Customer>('customers', v.customerId)!
    const quotes = can(ctx.user.role, 'sales') ? v.quoteIds.flatMap(id => { const q = ctx.store.get<Quote>('quotes', id); return q ? [{ id, number: q.number, status: latest(q).status, n: latest(q).n }] : [] }) : []
    return {
      survey: v, customer: { id: c.id, name: c.name, phone: c.phone, address: c.address }, quotes, orderId: orders.find(o => v.quoteIds.includes(o.quoteId))?.id ?? null,
      installs: of<Install>(ctx.store, 'installs', v), comments: of<Comment>(ctx.store, 'comments', v).sort((a, b) => a.at.localeCompare(b.at)),
      photos: of<Photo>(ctx.store, 'photos', v).filter(p => !p.plan).sort((a, b) => a.at.localeCompare(b.at)),
      images: planImages(ctx.store, v),
      shares: can(ctx.user.role, 'sales') ? of<Share>(ctx.store, 'shares', v) : [],
    }
  }),
  'surveys.create': secured('sales', z.object({ customerId: s.id, name: s.need, address: s.short, design: design.optional(), copyOf: s.id.optional() }), (ctx, i) => {
    const customer = owned<Customer>(ctx, 'customers', i.customerId)
    const src = i.copyOf ? surveyFor(ctx, i.copyOf) : undefined
    // A background picture belongs to its own survey, so a copy starts without it.
    const d = i.design ?? (src ? { days: src.days, hours: src.hours, floors: src.floors.map(f => ({ ...f, imageId: '' })) } : blankDesign())
    checkDesign(ctx, { id: '', companyId: ctx.company.id }, d)
    const v = newSurvey(ctx, customer, i.name, i.address || customer.address, d)
    ctx.log('survey.created', v.number)
    return { id: v.id }
  }),
  /** Saves the design. rev is the one the editor opened, so a newer save by someone else is never overwritten. */
  'surveys.save': secured('sales', z.object({ id: s.id, rev: z.number().int(), name: s.need, address: s.short, design }), (ctx, i) => {
    const v = surveyFor(ctx, i.id)
    if (v.rev !== i.rev) throw new AppError('survey_stale', 409)
    checkDesign(ctx, v, i.design)
    const next = ctx.store.put<Survey>('surveys', { ...v, ...i.design, name: i.name, address: i.address, rev: v.rev + 1, updatedAt: ctx.now.toISOString(), updatedBy: ctx.user.name })
    return { rev: next.rev }
  }),
  'surveys.archive': secured('sales', z.object({ id: s.id, archived: z.boolean() }), (ctx, i) => { ctx.store.put<Survey>('surveys', { ...surveyFor(ctx, i.id), archived: i.archived }) }),
  /**
   * Writes the plan into the customer's quote. Lines made here before are replaced, lines added by hand stay.
   * After an approval the quote is locked, so only fresh starts another one.
   */
  'surveys.quote': secured('sales', z.object({ id: s.id, fresh: z.boolean().default(false) }), (ctx, i) => {
    const v = surveyFor(ctx, i.id)
    const cat = readCatalog(ctx.store, ctx.company.id)
    const built = surveyLines(v, cat)
    if (!built.length) throw new AppError('empty', 409)
    let q = i.fresh ? undefined : ctx.store.get<Quote>('quotes', v.quoteIds.at(-1) ?? '')
    if (!q) {
      const customer = owned<Customer>(ctx, 'customers', v.customerId)
      if (!customer.ownerId) ctx.store.put<Customer>('customers', { ...customer, ownerId: ctx.user.id })
      q = ctx.store.put('quotes', draftQuote(ctx, v.customerId, customer.ownerId ?? ctx.user.id, []))
      ctx.store.put<Survey>('surveys', { ...v, quoteIds: [...v.quoteIds, q.id] })
      ctx.log('quote.created', q.number)
    }
    const last = latest(q)
    const old = new Map(last.lines.map(l => [l.id, l]))
    const byHand = last.lines.filter(l => !isBuilt(l.id)).map(({ calc: _, ...l }) => l)
    const saved = core['quotes.save'].run(ctx, { id: q.id, n: last.n, note: last.note, discount: last.discount, reprice: false, lines: [...built.map(l => ({ ...l, status: old.get(l.id)?.status ?? l.status })), ...byHand] })
    const n = latest(saved).n
    ctx.store.put<Snapshot>('snapshots', { id: `${q.id}v${n}`, companyId: ctx.company.id, quoteId: q.id, n, surveyId: v.id, name: v.name, design: { floors: v.floors, days: v.days, hours: v.hours } })
    return { quoteId: q.id, n }
  }),
  /** The survey behind a quote, and whether its plan has changed since. */
  'surveys.ofQuote': secured('sales', z.object({ quoteId: s.id }), (ctx, i) => {
    const q = owned<Quote>(ctx, 'quotes', i.quoteId)
    const v = ctx.store.list<Survey>('surveys', ctx.company.id).find(x => x.quoteIds.includes(q.id))
    if (!v) return null
    let snap: Snapshot | undefined
    for (let n = latest(q).n; n > 0 && !snap; n--) snap = ctx.store.get<Snapshot>('snapshots', `${q.id}v${n}`)
    return { id: v.id, number: v.number, name: v.name, changed: JSON.stringify(snap?.design) !== JSON.stringify({ floors: v.floors, days: v.days, hours: v.hours }) }
  }),
  'surveys.install': secured(['sales', 'orders'], install.extend({ id: s.id }), (ctx, { id, ...i }) => saveInstall(ctx, surveyFor(ctx, id, true), i, ctx.user.name)),
  'surveys.comment': secured(['sales', 'orders'], z.object({ id: s.id, ...spot }), (ctx, { id, ...i }) => addComment(ctx, surveyFor(ctx, id, true), i, ctx.user.name, false)),
  'surveys.resolve': secured(['sales', 'orders'], z.object({ id: s.id, commentId: s.id, done: z.boolean() }), (ctx, i) => {
    const c = of<Comment>(ctx.store, 'comments', surveyFor(ctx, i.id, true)).find(x => x.id === i.commentId)
    if (!c) throw new AppError('not_found', 404)
    ctx.store.put('comments', { ...c, done: i.done })
  }),
  'photos.add': secured(['sales', 'orders'], z.object({ id: s.id, deviceId: s.id.or(z.literal('')), note: s.short, data: picture, plan: z.boolean() }), (ctx, i) => {
    const v = surveyFor(ctx, i.id, !i.plan)
    if (i.deviceId && !devicesOf(v).some(d => d.id === i.deviceId)) throw new AppError('not_found', 404)
    if (of(ctx.store, 'photos', v).length >= MAX_PHOTOS) throw new AppError('too_many_photos', 409)
    return ctx.store.put<Photo>('photos', { id: randomId(), companyId: v.companyId, surveyId: v.id, deviceId: i.deviceId, note: i.note, data: i.data, plan: i.plan, by: ctx.user.name, at: ctx.now.toISOString() })
  }),
  'photos.remove': secured(['sales', 'orders'], z.object({ id: s.id, photoId: s.id }), (ctx, i) => {
    const p = of<Photo>(ctx.store, 'photos', surveyFor(ctx, i.id, true)).find(x => x.id === i.photoId)
    if (!p || p.plan) throw new AppError('not_found', 404)
    ctx.store.del('photos', p.id)
  }),
  'shares.add': secured('sales', z.object({ id: s.id, name: s.need, mode: z.enum(SHARE_MODES), days: z.number().int().min(1).max(365) }), (ctx, i) => {
    const v = surveyFor(ctx, i.id)
    ctx.log('survey.shared', `${v.number} · ${i.name}`)
    return ctx.store.put<Share>('shares', { id: randomId(24), companyId: v.companyId, surveyId: v.id, name: i.name, mode: i.mode, expires: dayOf(addDays(ctx.now, i.days)), createdAt: ctx.now.toISOString(), by: ctx.user.name, openedAt: '' })
  }),
  'shares.remove': secured('sales', z.object({ id: s.id, shareId: s.id }), (ctx, i) => {
    const x = of<Share>(ctx.store, 'shares', surveyFor(ctx, i.id)).find(y => y.id === i.shareId)
    if (!x) throw new AppError('not_found', 404)
    ctx.store.del('shares', x.id)
  }),

  // ---------- public ----------
  'site.catalog': open(z.object({ slug: s.short }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    return publicCatalog(readCatalog(ctx.store, c.id), c.settings.publicPrices)
  }),
  /** The price range of a visitor's plan and what would not work on it. */
  'site.estimate': limited(120, open(z.object({ slug: s.short, design: publicDesign }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    const cat = readCatalog(ctx.store, c.id)
    onlyPublic(cat.products, i.design)
    const b = budget(i.design, cat)
    return { low: c.settings.publicPrices ? b.low : null, high: c.settings.publicPrices ? b.high : null, findings: review(i.design, cat).map(({ tone, text }) => ({ tone, text })) }
  })),
  /** The shared booking form sends what the visitor made as its lines. Here that is one plan, saved as a survey. */
  'site.request': open(z.object({
    slug: s.short, name: s.need, phone: z.string(), email: z.string(), address: s.short, note: s.long, visit: z.string().nullable(),
    windows: z.array(z.object({ room: s.short, qty: z.literal(1), input: publicDesign })).max(1),
  }), (ctx, i) => {
    const company = companyBySlug(ctx, i.slug)
    if (i.windows[0]) onlyPublic(ctx.store.list<Product>('products', company.id), i.windows[0].input)
    const before = new Set(ctx.store.list<Customer>('customers', company.id).map(c => c.id))
    const base = core['site.request'].input.safeParse({ ...i, windows: [] })
    if (!base.success) throw new AppError('invalid', 422)
    const out = core['site.request'].run(ctx, base.data)
    const customer = ctx.store.list<Customer>('customers', company.id).find(c => !before.has(c.id))!
    if (i.windows[0]) newSurvey(ctx, customer, i.windows[0].room || customer.name, i.address, i.windows[0].input)
    return out
  }),
  'site.plan': open(z.object({ token: s.id }), (ctx, i) => {
    const { share, v, company } = byShare(ctx, i.token)
    if (!ctx.user && !share.openedAt) ctx.store.put<Share>('shares', { ...share, openedAt: ctx.now.toISOString() })
    const work = share.mode === 'work'
    return {
      company: face(company), guest: share.name, mode: share.mode, expires: share.expires, number: v.number, name: v.name, address: v.address,
      floors: v.floors.map((f, n) => ({ ...(work ? f : publicFloors(v)[n]) })), images: planImages(ctx.store, v),
      catalog: drawingCatalog(readCatalog(ctx.store, company.id), devicesOf(v).map(d => d.productId)),
      comments: share.mode === 'view' ? [] : of<Comment>(ctx.store, 'comments', v).sort((a, b) => a.at.localeCompare(b.at)),
      installs: work ? of<Install>(ctx.store, 'installs', v) : [],
    }
  }),
  'site.planComment': limited(20, open(z.object({ token: s.id, ...spot }), (ctx, { token, ...i }) => {
    const { share, v } = byShare(ctx, token)
    if (share.mode === 'view') throw new AppError('forbidden', 403)
    addComment(ctx, v, i, share.name, true)
  })),
  'site.planInstall': limited(60, open(install.extend({ token: s.id }), (ctx, { token, ...i }) => {
    const { share, v } = byShare(ctx, token)
    if (share.mode !== 'work') throw new AppError('forbidden', 403)
    saveInstall(ctx, v, i, share.name)
  })),
  /** The plan behind the quote version that the customer is looking at. Later changes to the survey stay private. */
  'site.quotePlan': open(z.object({ token: s.id }), (ctx, i) => {
    const q = ctx.store.findBy<Quote>('quotes', 'token', i.token)
    const v = q && published(q)
    const company = q && ctx.store.get<Company>('companies', q.companyId)
    if (!q || !v || !company?.active) throw new AppError('not_found', 404)
    let snap: Snapshot | undefined
    for (let n = v.n; n > 0 && !snap; n--) snap = ctx.store.get<Snapshot>('snapshots', `${q.id}v${n}`)
    if (!snap) return null
    return { name: snap.name, floors: publicFloors(snap.design), images: planImages(ctx.store, snap.design), catalog: drawingCatalog(readCatalog(ctx.store, company.id), devicesOf(snap.design).map(d => d.productId)) }
  }),
})
/** Visitors may use only what the company shows on its site, and they cannot mark something as already theirs. */
function onlyPublic(products: Product[], d: Design) {
  const shown = new Map(products.filter(p => p.active && p.isPublic).map(p => [p.id, p]))
  for (const x of devicesOf(d)) {
    const p = shown.get(x.productId)
    if (!p || x.existing || x.note || Object.keys(x.accessories).some(a => !p.accessories.some(y => y.productId === a))) throw new AppError('invalid', 422)
  }
}
