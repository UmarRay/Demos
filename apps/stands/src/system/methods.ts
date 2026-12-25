import {
  AppError, can, companyBySlug, draftQuote, freeSlots, limited, mine, nextNumber, open, owned, randomId, schemas as s, secured, slow,
  type Appointment, type AuthedCtx, type Company, type Ctx, type Customer, type Line, type Quote, type Store, type Supplier, type User,
} from '@sys/core'
import { z } from 'zod'
import { ROLES, SHAPES, TAGS, type Build, type Catalog, type Item, type OptionGroup } from './catalog'
import { priceLine } from './engine'
import { emptyBrief } from './generate'
import { brief, design, standInput, type Design, type StandInput } from './input'
import {
  COSTS, PACK, PLANS, balance, stateOfProject,
  type Action, type Concept, type CreditMove, type FileRec, type Origin, type Photo, type PlanId, type Project, type Studio,
} from './project'
import { describe, type DesignProvider } from './provider'

export const readCatalog = (store: Store, companyId: string): Catalog => ({
  builds: store.list<Build>('builds', companyId), items: store.list<Item>('items', companyId), options: store.list<OptionGroup>('options', companyId),
})
/** Sellers and visitors get prices to show, never purchase costs. */
export const withoutCosts = (c: Catalog): Catalog => ({
  builds: c.builds.map(b => ({ ...b, costPerM2: 0 })), items: c.items.map(i => ({ ...i, cost: 0 })), options: c.options.map(o => ({ ...o, choices: o.choices.map(x => ({ ...x, cost: 0 })) })),
})
/**
 * What the public pages may read: no costs, no suppliers and, if the company hides prices, no prices.
 * Builds and pieces that are not public stay, unnamed and unpriced, because a customer's stand may
 * use one and has to be drawn; the public site offers only what is public and active.
 */
export function publicCatalog(c: Catalog, showPrices: boolean): Catalog {
  const none = { ar: '', en: '' }
  const hide = (n: number) => (showPrices ? n : 0)
  const x = withoutCosts(c)
  return {
    builds: x.builds.map(b => b.isPublic && b.active ? { ...b, supplierId: '', perM2: hide(b.perM2), stepPct: hide(b.stepPct) } : { ...b, supplierId: '', name: none, about: none, perM2: 0, stepPct: 0, minM2: 0 }),
    items: x.items.map(i => i.isPublic && i.active ? { ...i, supplierId: '', price: hide(i.price) } : { ...i, supplierId: '', name: none, price: 0 }),
    options: x.options.map(o => ({ ...o, supplierId: '', choices: o.choices.map(k => ({ ...k, price: hide(k.price) })) })),
  }
}

const mm = z.number().int().min(100).max(20_000)
const build = z.object({
  id: s.id.optional(), name: s.name2, about: s.text, supplierId: s.id, active: z.boolean(), isPublic: z.boolean(), perM2: s.money, costPerM2: s.money,
  minM2: z.number().min(0).max(1000), stdH: mm, maxH: z.number().int().min(2000).max(8000), stepPct: s.percent,
}).refine(b => b.stdH <= b.maxH, 'the included height is above the highest')
const item = z.object({
  id: s.id.optional(), name: s.name2, shape: z.enum(SHAPES), supplierId: s.id, active: z.boolean(), isPublic: z.boolean(),
  w: mm, d: mm, h: mm, price: s.money, cost: s.money, watts: z.number().int().min(0).max(100_000),
})
const option = z.object({
  id: s.id.optional(), name: s.name2, role: z.enum(ROLES), supplierId: s.id.or(z.literal('')), required: z.boolean(),
  choices: z.array(z.object({ id: s.id, name: s.name2, price: s.money, cost: s.money, per: z.enum(['stand', 'm2', 'wallM2', 'pct']), tag: z.string().max(20) })).min(1).max(30),
}).refine(o => o.choices.every(c => (TAGS[o.role] as readonly string[]).includes(c.tag)), 'unknown look')

const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
export const studioOf = (store: Store, companyId: string) => store.get<Studio>('studios', companyId) ?? { id: companyId, companyId, plan: 'team' as PlanId, watermark: '', caps: {} }
const moves = (ctx: AuthedCtx) => ctx.store.list<CreditMove>('credits', ctx.company.id)
const usedBy = (all: CreditMove[], userId: string, month: string) => all.filter(x => x.kind === 'use' && x.userId === userId && x.month === month).reduce((n, x) => n + x.fromMonthly + x.fromBought, 0)

/** Stops before any work is done when the company or the person has too few credits left. */
function canSpend(ctx: AuthedCtx, amount: number) {
  const studio = studioOf(ctx.store, ctx.company.id), all = moves(ctx), month = monthOf(ctx.now)
  const have = balance(studio, all, month)
  if (have.left < amount) throw new AppError('no_credits', 409)
  const cap = studio.caps[ctx.user.id]
  if (cap !== undefined && usedBy(all, ctx.user.id, month) + amount > cap) throw new AppError('credit_cap', 409)
  return have
}
function spend(ctx: AuthedCtx, action: Action, amount: number, projectId: string) {
  const fromMonthly = Math.min(amount, canSpend(ctx, amount).monthly)
  ctx.store.put<CreditMove>('credits', { id: randomId(), companyId: ctx.company.id, at: ctx.now.toISOString(), month: monthOf(ctx.now), userId: ctx.user.id, by: ctx.user.name, kind: 'use', action, projectId, fromMonthly, fromBought: amount - fromMonthly })
}

/** A project is open to whoever may open its customer. */
function projectOf(ctx: AuthedCtx, id: string) {
  const project = owned<Project>(ctx, 'projects', id)
  owned<Customer>(ctx, 'customers', project.customerId)
  return project
}
const conceptsOf = (store: Store, p: Project) => store.list<Concept>('concepts', p.companyId).filter(c => c.projectId === p.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
function conceptOf(ctx: AuthedCtx, project: Project, id: string) {
  const c = ctx.store.get<Concept>('concepts', id)
  if (c?.projectId !== project.id) throw new AppError('not_found', 404)
  return c
}
const newConcept = (p: Project, at: Date, by: string, n: number, d: Design, origin: Origin, more: Partial<Concept> = {}): Concept => ({
  id: randomId(), companyId: p.companyId, projectId: p.id, parentId: null, name: String(n), design: d, origin, prompt: '', changes: [], shared: false, createdAt: at.toISOString(), by, ...more,
})
export function newProject(ctx: Ctx, customerId: string, name: string, b: Project['brief']): Project {
  return {
    id: randomId(), companyId: ctx.company!.id, number: nextNumber(ctx, 'D'), customerId, name, brief: b, token: randomId(24), closed: false,
    createdAt: ctx.now.toISOString(), made: 0, chosenId: null, quoteIds: [], messages: [],
  }
}
const asLine = (p: Project, c: Concept): StandInput => ({ type: 'stand', design: c.design, event: p.brief.event, handover: p.brief.handover })
/** The page a customer opens: project id and secret token together. */
function shown(ctx: Ctx, id: string, token: string) {
  const p = ctx.store.get<Project>('projects', id)
  const company = p && ctx.store.get<Company>('companies', p.companyId)
  if (!p || p.token !== token || !company?.active) throw new AppError('not_found', 404)
  const concepts = conceptsOf(ctx.store, p).filter(c => c.shared)
  if (!concepts.length) throw new AppError('not_found', 404)
  return { p, company, concepts }
}
const checkBrief = (b: Project['brief']) => { if (b.from && b.to && b.from > b.to) throw new AppError('dates', 422) }

const PICTURE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/
const picture = z.string().max(1_400_000).regex(PICTURE)
const link = { id: s.id, token: s.id }
const both = { id: s.id, conceptId: s.id }

export const standMethods = (provider: DesignProvider) => ({
  // ---------- catalog ----------
  'catalog.get': secured('user', s.none, ctx => {
    const c = readCatalog(ctx.store, ctx.company.id)
    return can(ctx.user.role, 'costs') ? c : withoutCosts(c)
  }),
  'builds.save': secured('catalog', build, (ctx, i) => {
    owned<Supplier>(ctx, 'suppliers', i.supplierId)
    if (i.id) owned<Build>(ctx, 'builds', i.id)
    ctx.log('build.saved', i.name.ar || i.name.en)
    return ctx.store.put<Build>('builds', { ...i, id: i.id ?? randomId(), companyId: ctx.company.id })
  }),
  'items.save': secured('catalog', item, (ctx, i) => {
    owned<Supplier>(ctx, 'suppliers', i.supplierId)
    if (i.id) owned<Item>(ctx, 'items', i.id)
    ctx.log('item.saved', i.name.ar || i.name.en)
    return ctx.store.put<Item>('items', { ...i, id: i.id ?? randomId(), companyId: ctx.company.id })
  }),
  'options.save': secured('catalog', option, (ctx, i) => {
    // No supplier means the company's own crew.
    if (i.supplierId) owned<Supplier>(ctx, 'suppliers', i.supplierId)
    if (i.id) owned<OptionGroup>(ctx, 'options', i.id)
    ctx.log('option.saved', i.name.ar || i.name.en)
    return ctx.store.put<OptionGroup>('options', { ...i, id: i.id ?? randomId(), companyId: ctx.company.id })
  }),

  // ---------- projects ----------
  'projects.list': secured('sales', s.none, ctx => {
    const who = new Map(mine(ctx, ctx.store.list<Customer>('customers', ctx.company.id)).map(c => [c.id, c.name]))
    const concepts = ctx.store.list<Concept>('concepts', ctx.company.id)
    return ctx.store.list<Project>('projects', ctx.company.id).filter(p => who.has(p.customerId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(p => {
      const own = concepts.filter(c => c.projectId === p.id)
      const cover = own.find(c => c.id === p.chosenId) ?? own.at(-1)
      return {
        id: p.id, number: p.number, name: p.name, customerId: p.customerId, customer: who.get(p.customerId)!, event: p.brief.event, due: p.brief.due, handover: p.brief.handover, createdAt: p.createdAt,
        width: p.brief.width, depth: p.brief.depth, ideas: own.length, state: stateOfProject(p, own), waiting: p.messages.at(-1)?.from === 'customer', cover: cover?.design ?? null,
      }
    })
  }),
  'projects.get': secured('sales', z.object({ id: s.id }), (ctx, i) => {
    const project = projectOf(ctx, i.id)
    const concepts = conceptsOf(ctx.store, project)
    return {
      project, concepts, state: stateOfProject(project, concepts), customer: ctx.store.get<Customer>('customers', project.customerId)!,
      files: ctx.store.list<FileRec>('files', ctx.company.id).filter(f => f.projectId === i.id).map(({ data, ...f }) => ({ ...f, picture: data.startsWith('data:image/') })),
      photos: ctx.store.list<Photo>('photos', ctx.company.id).filter(f => f.projectId === i.id),
      quotes: project.quoteIds.flatMap(id => { const q = ctx.store.get<Quote>('quotes', id); return q ? [{ id, number: q.number }] : [] }),
    }
  }),
  'projects.create': secured('sales', z.object({ customerId: s.id, name: s.need, brief: brief.optional() }), (ctx, i) => {
    const customer = owned<Customer>(ctx, 'customers', i.customerId)
    const b = i.brief ?? emptyBrief()
    checkBrief(b)
    const p = newProject(ctx, customer.id, i.name, b)
    ctx.log('project.created', p.number)
    return { id: ctx.store.put('projects', p).id }
  }),
  'projects.save': secured('sales', z.object({ id: s.id, name: s.need, brief, closed: z.boolean() }), (ctx, i) => {
    const p = projectOf(ctx, i.id)
    checkBrief(i.brief)
    ctx.store.put('projects', { ...p, name: i.name, brief: i.brief, closed: i.closed })
  }),
  'projects.reply': secured('sales', z.object({ id: s.id, text: s.long.min(1) }), (ctx, i) => {
    const p = projectOf(ctx, i.id)
    p.messages.push({ at: ctx.now.toISOString(), from: 'staff', by: ctx.user.name, text: i.text })
    ctx.store.put('projects', p)
  }),
  /** Several ideas from the brief. Asking again gives new ones. */
  'projects.ideas': slow(secured('sales', z.object({ id: s.id, count: z.number().int().min(1).max(6) }), async (ctx, i) => {
    const before = projectOf(ctx, i.id)
    canSpend(ctx, i.count * COSTS.ideas)
    const designs = (await provider.ideas(readCatalog(ctx.store, ctx.company.id), before.brief, i.count, before.made)).map(d => design.parse(d))
    return ctx.store.atomic(() => {
      const p = projectOf(ctx, i.id)
      spend(ctx, 'ideas', designs.length * COSTS.ideas, p.id)
      designs.forEach((d, k) => ctx.store.put('concepts', newConcept(p, new Date(ctx.now.getTime() + k), ctx.user.name, p.made + k + 1, d, 'generated')))
      ctx.store.put('projects', { ...p, made: p.made + designs.length })
      ctx.log('project.ideas', p.number)
    })
  })),
  /** A typed change. Makes a new idea and keeps the one it came from. Nothing understood means nothing charged. */
  'projects.refine': slow(secured('sales', z.object({ ...both, text: s.need.max(200) }), async (ctx, i) => {
    const from = conceptOf(ctx, projectOf(ctx, i.id), i.conceptId)
    canSpend(ctx, COSTS.refine)
    const r = await provider.refine(readCatalog(ctx.store, ctx.company.id), from.design, i.text)
    if (!r.changes.length) return { conceptId: null, changes: [], refused: r.refused }
    const d = design.parse(r.design)
    return ctx.store.atomic(() => {
      const p = projectOf(ctx, i.id)
      spend(ctx, 'refine', COSTS.refine, p.id)
      const c = ctx.store.put('concepts', newConcept(p, ctx.now, ctx.user.name, p.made + 1, d, 'refined', { parentId: from.id, prompt: i.text, changes: r.changes }))
      ctx.store.put('projects', { ...p, made: p.made + 1 })
      return { conceptId: c.id, changes: r.changes, refused: r.refused }
    })
  })),
  /** A change made by hand in the editor. Free, and also kept as a new idea. */
  'projects.edit': secured('sales', z.object({ ...both, design }), (ctx, i) => {
    const p = projectOf(ctx, i.id)
    const from = conceptOf(ctx, p, i.conceptId)
    const c = ctx.store.put('concepts', newConcept(p, ctx.now, ctx.user.name, p.made + 1, i.design, 'manual', { parentId: from.id }))
    ctx.store.put('projects', { ...p, made: p.made + 1 })
    return { conceptId: c.id }
  }),
  'concepts.update': secured('sales', z.object({ ...both, name: s.need.max(60), shared: z.boolean() }), (ctx, i) => {
    const p = projectOf(ctx, i.id)
    ctx.store.put('concepts', { ...conceptOf(ctx, p, i.conceptId), name: i.name, shared: i.shared })
    if (i.shared) ctx.log('project.shared', p.number)
  }),
  'concepts.remove': secured('sales', z.object(both), (ctx, i) => {
    const p = projectOf(ctx, i.id)
    const c = conceptOf(ctx, p, i.conceptId)
    if (p.chosenId === c.id) throw new AppError('chosen', 409)
    for (const x of ctx.store.list<Photo>('photos', ctx.company.id)) if (x.conceptId === c.id) ctx.store.del('photos', x.id)
    ctx.store.del('concepts', c.id)
  }),
  /** A realistic picture from the connected picture service. Charged only once the picture has arrived. */
  'concepts.photo': slow(secured('sales', z.object({ ...both, guide: picture }), async (ctx, i) => {
    const c = conceptOf(ctx, projectOf(ctx, i.id), i.conceptId)
    if (!provider.photo) throw new AppError('no_provider', 409)
    canSpend(ctx, COSTS.photo)
    const data = z.string().max(8_000_000).regex(PICTURE).parse(await provider.photo({ prompt: describe(readCatalog(ctx.store, ctx.company.id), c.design), guide: i.guide }))
    return ctx.store.atomic(() => {
      spend(ctx, 'photo', COSTS.photo, i.id)
      return ctx.store.put<Photo>('photos', { id: randomId(), companyId: ctx.company.id, projectId: i.id, conceptId: c.id, data, at: ctx.now.toISOString() })
    })
  })),
  /** Opens a draft quote with the stand as its first line, priced from today's catalog. */
  'projects.quote': secured('sales', z.object(both), (ctx, i) => {
    const p = projectOf(ctx, i.id)
    const c = conceptOf(ctx, p, i.conceptId)
    const customer = owned<Customer>(ctx, 'customers', p.customerId)
    const input = asLine(p, c)
    const line: Line = { id: randomId(), room: p.brief.event, qty: 1, status: 'included', note: '', input, calc: priceLine(readCatalog(ctx.store, ctx.company.id), input) }
    if (!customer.ownerId) ctx.store.put('customers', { ...customer, ownerId: ctx.user.id })
    const q = ctx.store.put('quotes', draftQuote(ctx, p.customerId, customer.ownerId ?? ctx.user.id, [line]))
    ctx.store.put('projects', { ...p, quoteIds: [...p.quoteIds, q.id] })
    ctx.log('quote.created', q.number)
    return { id: q.id }
  }),

  // ---------- reference files ----------
  'files.add': secured('sales', z.object({ id: s.id, name: s.need, data: z.string().max(1_400_000).regex(/^data:(image\/(png|jpeg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/) }), (ctx, i) => {
    const p = projectOf(ctx, i.id)
    if (ctx.store.list<FileRec>('files', ctx.company.id).filter(f => f.projectId === p.id).length >= 12) throw new AppError('too_many', 409)
    ctx.store.put<FileRec>('files', { id: randomId(), companyId: ctx.company.id, projectId: p.id, name: i.name, data: i.data, at: ctx.now.toISOString(), by: ctx.user.name })
  }),
  'files.get': secured('sales', z.object({ id: s.id }), (ctx, i) => {
    const f = owned<FileRec>(ctx, 'files', i.id)
    projectOf(ctx, f.projectId)
    return { name: f.name, data: f.data }
  }),
  'files.remove': secured('sales', z.object({ id: s.id }), (ctx, i) => {
    projectOf(ctx, owned<FileRec>(ctx, 'files', i.id).projectId)
    ctx.store.del('files', i.id)
  }),

  // ---------- credits ----------
  'credits.mine': secured('sales', s.none, ctx => {
    const studio = studioOf(ctx.store, ctx.company.id), all = moves(ctx), month = monthOf(ctx.now)
    return { ...balance(studio, all, month), used: usedBy(all, ctx.user.id, month), cap: studio.caps[ctx.user.id] ?? null, watermark: studio.watermark, costs: COSTS, ai: provider.ai, photo: !!provider.photo }
  }),
  'credits.all': secured('reports', s.none, ctx => {
    const studio = studioOf(ctx.store, ctx.company.id), all = moves(ctx), month = monthOf(ctx.now)
    const names = new Map(ctx.store.list<Project>('projects', ctx.company.id).map(p => [p.id, p.name]))
    return {
      studio, monthlyGrant: PLANS[studio.plan], ...balance(studio, all, month), ai: provider.ai, provider: provider.name, photo: !!provider.photo,
      people: ctx.store.list<User>('users', ctx.company.id).filter(u => can(u.role, 'sales')).map(u => ({ id: u.id, name: u.name, used: usedBy(all, u.id, month), cap: studio.caps[u.id] ?? null })),
      moves: all.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60).map(x => ({ ...x, project: names.get(x.projectId) ?? '' })),
    }
  }),
  'credits.save': secured('admin', z.object({ watermark: z.string().trim().max(60), caps: z.record(s.id, z.number().int().min(0).max(100_000)) }), (ctx, i) => {
    for (const id of Object.keys(i.caps)) if (ctx.store.get<User>('users', id)?.companyId !== ctx.company.id) throw new AppError('not_found', 404)
    ctx.store.put<Studio>('studios', { ...studioOf(ctx.store, ctx.company.id), ...i })
    ctx.log('credits.saved', '')
  }),
  /** Demo only: stands where buying a plan or a pack will go. No card is asked for. */
  'credits.buyDemo': secured('admin', z.object({ what: z.enum(['pack', 'solo', 'team', 'house']) }), (ctx, i) => {
    if (!ctx.demo) throw new AppError('no_payment', 409)
    if (i.what === 'pack') ctx.store.put<CreditMove>('credits', { id: randomId(), companyId: ctx.company.id, at: ctx.now.toISOString(), month: monthOf(ctx.now), userId: ctx.user.id, by: ctx.user.name, kind: 'buy', action: 'pack', projectId: '', fromMonthly: 0, fromBought: PACK })
    else ctx.store.put<Studio>('studios', { ...studioOf(ctx.store, ctx.company.id), plan: i.what })
    ctx.log('credits.bought', '')
  }),

  // ---------- public pages ----------
  'site.catalog': open(z.object({ slug: s.short }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    return publicCatalog(readCatalog(ctx.store, c.id), c.settings.publicPrices)
  }),
  'site.estimate': limited(120, open(z.object({ slug: s.short, design }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    const calc = priceLine(publicCatalog(readCatalog(ctx.store, c.id), true), { type: 'stand', design: i.design, event: '', handover: '' })
    return { price: c.settings.publicPrices ? calc.unitPrice : null, problems: calc.problems }
  })),
  /** A visitor's request: a new customer, a project with the brief and the stands they liked and, if asked, a meeting. */
  'site.request': open(z.object({
    slug: s.short, name: s.need, phone: z.string().trim().regex(/^[+\d][\d\s()-]{5,24}$/), email: s.email, address: s.short, note: s.long, visit: s.stamp.nullable(),
    windows: z.array(z.object({ room: s.short, qty: z.literal(1), input: standInput.pick({ design: true }).extend({ brief }) })).max(4),
  }), (ctx, i) => {
    const company = companyBySlug(ctx, i.slug)
    ctx.company = company
    if (i.visit && !freeSlots(ctx, company, i.visit.slice(0, 10)).includes(i.visit.slice(11))) throw new AppError('slot_gone', 409)
    const customer = ctx.store.put<Customer>('customers', {
      id: randomId(), companyId: company.id, name: i.name, phone: i.phone, email: i.email, address: i.address, source: 'website', ownerId: null, stage: 'lead',
      notes: i.note ? [{ at: ctx.now.toISOString(), by: i.name, text: i.note }] : [], createdAt: ctx.now.toISOString(),
    })
    if (i.visit) ctx.store.put<Appointment>('appointments', { id: randomId(), companyId: company.id, customerId: customer.id, userId: null, kind: 'measure', start: i.visit, mins: company.settings.visitMins, status: 'requested', note: '' })
    const first = i.windows[0]?.input.brief
    if (first) {
      checkBrief(first)
      const p = newProject(ctx, customer.id, first.event || first.brand || i.name, { ...first, notes: i.note || first.notes })
      i.windows.forEach((w, k) => ctx.store.put('concepts', newConcept(p, new Date(ctx.now.getTime() + k), i.name, k + 1, w.input.design, 'visitor')))
      ctx.store.put('projects', { ...p, made: i.windows.length })
    }
    ctx.log('site.request', i.name)
    return { ok: true }
  }),
  'site.present': open(z.object(link), (ctx, i) => {
    const { p, company, concepts } = shown(ctx, i.id, i.token)
    if (!ctx.user && !p.viewedAt) ctx.store.put('projects', { ...p, viewedAt: ctx.now.toISOString() })
    const { slug, name, settings } = company
    return {
      company: { slug, name, phone: settings.phone }, number: p.number, name: p.name, customer: ctx.store.get<Customer>('customers', p.customerId)?.name ?? '',
      event: p.brief.event, venue: p.brief.venue, from: p.brief.from, to: p.brief.to, closed: p.closed || p.quoteIds.length > 0, chosenId: p.chosenId,
      messages: p.messages.map(({ at, from, by, text }) => ({ at, from, by, text })), watermark: studioOf(ctx.store, company.id).watermark,
      concepts: concepts.map(c => ({ id: c.id, name: c.name, design: c.design, photos: ctx.store.list<Photo>('photos', company.id).filter(x => x.conceptId === c.id).map(x => x.data) })),
    }
  }),
  'site.choose': limited(20, open(z.object({ ...link, conceptId: s.id }), (ctx, i) => {
    const { p, company, concepts } = shown(ctx, i.id, i.token)
    ctx.company = company
    if (p.closed || p.quoteIds.length) throw new AppError('locked', 409)
    if (!concepts.some(c => c.id === i.conceptId)) throw new AppError('not_found', 404)
    ctx.store.put('projects', { ...p, chosenId: i.conceptId, chosenAt: ctx.now.toISOString() })
    ctx.log('project.chosen', p.number)
  })),
  'site.comment': limited(10, open(z.object({ ...link, text: s.long.min(1).max(1000) }), (ctx, i) => {
    const { p } = shown(ctx, i.id, i.token)
    if (p.messages.length >= 200) throw new AppError('invalid', 422)
    p.messages.push({ at: ctx.now.toISOString(), from: 'customer', by: ctx.store.get<Customer>('customers', p.customerId)?.name ?? '', text: i.text })
    ctx.store.put('projects', p)
  })),
})
