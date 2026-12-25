import { AppError, MemoryStore, createApi, latest, type Quote, type Store } from '@sys/core'
import { SqliteStore } from '@sys/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { methods } from '../src/system'
import { emptyBrief } from '../src/system/generate'
import { standMethods } from '../src/system/methods'
import type { Concept, Project, Studio } from '../src/system/project'
import { builtIn } from '../src/system/provider'
import { seedDemo } from '../src/system/seed'

// Every flow runs on both storage adapters.
describe.each([['memory', () => new MemoryStore()], ['sqlite', () => new SqliteStore(':memory:')]] as [string, () => Store][])('%s', (_, open) => {
const PNG = 'data:image/png;base64,AAAA'
let now: Date, store: Store, call: (as: string | undefined, name: string, input?: unknown) => Promise<any>
let connect: (m: object, demo?: boolean) => (as: string | undefined, name: string, input?: unknown) => Promise<any>
const tokens: Record<string, string> = {}
beforeEach(async () => {
  now = new Date(2026, 11, 23, 9)
  store = open()
  seedDemo(store, now)
  const api = createApi(methods, store, { demo: true, now: () => now })
  for (const role of ['owner', 'sales', 'workshop']) tokens[role] = (await api('auth.demo', { role })).session!
  tokens.sales2 = (await api('auth.demo', { role: 'sales' })).session!
  connect = (m, demo = true) => { const a = createApi(m as typeof methods, store, { demo, now: () => now }); return async (as, name, input) => (await a(name as never, input, as && tokens[as])).data }
  call = connect(methods)
})
const fails = (p: Promise<unknown>, code: string) => expect(p.catch((e: AppError) => e.code)).resolves.toBe(code)
const show = { id: 'p1', token: 'demoshow' }
const ideasOf = async (id: string): Promise<Concept[]> => (await call('owner', 'projects.get', { id })).concepts

describe('project', () => {
  it('goes from a brief to ideas, a typed change and a quote', async () => {
    const { id } = await call('owner', 'projects.create', { customerId: 'c2', name: 'Show', brief: { ...emptyBrief(), brand: 'ACME', handover: '2027-02-01' } })
    const left = (await call('owner', 'credits.mine')).left
    await call('owner', 'projects.ideas', { id, count: 3 })
    const three = await ideasOf(id)
    expect(three.map(c => c.name)).toEqual(['1', '2', '3'])
    expect(new Set(three.map(c => c.design.look)).size).toBe(3)
    const r = await call('owner', 'projects.refine', { id, conceptId: three[0].id, text: 'wood floor' })
    expect(r.changes).toHaveLength(1)
    expect((await call('owner', 'credits.mine')).left).toBe(left - 4)
    // Nothing understood: no new idea and nothing charged.
    expect((await call('owner', 'projects.refine', { id, conceptId: three[0].id, text: 'hello there' })).conceptId).toBeNull()
    expect((await call('owner', 'credits.mine')).left).toBe(left - 4)
    const all = await ideasOf(id)
    expect(all).toHaveLength(4)
    expect(all.find(c => c.id === r.conceptId)!.parentId).toBe(three[0].id)
    expect(all.find(c => c.id === three[0].id)!.design).toEqual(three[0].design)

    const { id: quoteId } = await call('owner', 'projects.quote', { id, conceptId: r.conceptId })
    const { quote }: { quote: Quote } = await call('owner', 'quotes.get', { id: quoteId })
    expect(latest(quote).lines[0].calc.unitPrice).toBeGreaterThan(0)
    await call('owner', 'quotes.send', { id: quoteId })
    const { orderId } = await call('owner', 'quotes.approve', { id: quoteId, by: 'N', picked: [] })
    expect((await call('owner', 'orders.get', { id: orderId })).order.due).toBe('2027-02-01')
    expect((await call('owner', 'projects.get', { id })).state).toBe('quoted')
  })
  it('refuses dates in the wrong order', () => fails(call('owner', 'projects.create', { customerId: 'c2', name: 'x', brief: { ...emptyBrief(), from: '2027-02-02', to: '2027-02-01' } }), 'dates'))
  it('stops at the monthly credits and at a person’s own limit', async () => {
    const studio = store.get<Studio>('studios', 'demo')!
    const me = (await call('owner', 'auth.me')).user.id
    store.put('studios', { ...studio, caps: { [me]: 2 } })
    await fails(call('owner', 'projects.ideas', { id: 'p1', count: 3 }), 'credit_cap')
    store.put('studios', { ...studio, plan: 'solo', caps: {} })
    let left = (await call('owner', 'credits.mine')).left
    while (left >= 6) { await call('owner', 'projects.ideas', { id: 'p1', count: 6 }); left -= 6 }
    await fails(call('owner', 'projects.ideas', { id: 'p1', count: 6 }), 'no_credits')
    await call('owner', 'credits.buyDemo', { what: 'pack' })
    await call('owner', 'projects.ideas', { id: 'p1', count: 6 })
    await fails(connect(methods, false)('owner', 'credits.buyDemo', { what: 'pack' }), 'no_payment')
  })
  it('is closed to people who cannot open its customer', async () => {
    const p = store.get<Project>('projects', 'p1')!
    const customer = store.get<any>('customers', p.customerId)
    store.put('customers', { ...customer, ownerId: 'someone-else' })
    await fails(call('sales', 'projects.get', { id: 'p1' }), 'not_found')
    expect((await call('sales', 'projects.list')).some((x: any) => x.id === 'p1')).toBe(false)
    for (const name of ['projects.list', 'credits.mine']) await fails(call('workshop', name), 'forbidden')
    await fails(call('sales', 'credits.save', { watermark: '', caps: {} }), 'forbidden')
  })
  it('asks for a picture service, and charges only for a picture that arrives', async () => {
    const [c] = await ideasOf('p1'), ask = { id: 'p1', conceptId: c.id, guide: PNG }
    await fails(call('owner', 'concepts.photo', ask), 'no_provider')
    let works = false
    const ai = connect({ ...methods, ...standMethods({ ...builtIn, name: 'fake', ai: true, photo: async () => { if (!works) throw new Error('down'); return PNG } }) })
    const left = (await call('owner', 'credits.mine')).left
    await ai('owner', 'concepts.photo', ask).catch(() => {})
    expect((await call('owner', 'credits.mine')).left).toBe(left)
    works = true
    await ai('owner', 'concepts.photo', ask)
    expect((await call('owner', 'credits.mine')).left).toBe(left - 4)
    expect((await call('owner', 'projects.get', { id: 'p1' })).photos).toHaveLength(1)
  })
})

describe('customer page', () => {
  it('shows only shared ideas, takes a choice and a comment, and needs the right link', async () => {
    const d = await call(undefined, 'site.present', show)
    const all = await ideasOf('p1')
    expect(d.concepts.map((c: any) => c.id)).toEqual(all.filter(c => c.shared).map(c => c.id))
    expect(d.concepts.length).toBeLessThan(all.length)
    expect(JSON.stringify(d)).not.toMatch(/budget|prompt|cost/i)
    await fails(call(undefined, 'site.present', { id: 'p1', token: 'wrong' }), 'not_found')
    await fails(call(undefined, 'site.choose', { ...show, conceptId: all.find(c => !c.shared)!.id }), 'not_found')
    await call(undefined, 'site.choose', { ...show, conceptId: d.concepts[1].id })
    await call(undefined, 'site.comment', { ...show, text: 'Nice' })
    const p = await call('owner', 'projects.get', { id: 'p1' })
    expect([p.state, p.project.messages.at(-1).text]).toEqual(['chosen', 'Nice'])
    await fails(call('owner', 'concepts.remove', { id: 'p1', conceptId: d.concepts[1].id }), 'chosen')
    await call('owner', 'projects.quote', { id: 'p1', conceptId: d.concepts[1].id })
    await fails(call(undefined, 'site.choose', { ...show, conceptId: d.concepts[0].id }), 'locked')
  })
})

describe('public site', () => {
  it('keeps costs, suppliers and staff-only parts out', async () => {
    const item = store.list<any>('items', 'demo')[0]
    store.put('items', { ...item, isPublic: false, name: { ar: 'سر', en: 'Secret piece' } })
    const c = await call(undefined, 'site.catalog', { slug: 'demo' })
    expect(JSON.stringify(c)).not.toMatch(/"cost(PerM2)?":[1-9]|Secret piece/)
    expect(c.items.every((i: any) => i.supplierId === '')).toBe(true)
    expect(JSON.stringify(await call('sales', 'catalog.get'))).not.toMatch(/"cost(PerM2)?":[1-9]/)
  })
  it('turns a request into a customer and a project, without a price from the visitor', async () => {
    const [c] = await ideasOf('p1')
    const brief = { ...emptyBrief(), brand: 'Visitor', event: 'Expo' }
    const ask = { slug: 'demo', name: 'Visitor', phone: '+1 555 0199', email: '', address: '', note: '', visit: null, windows: [{ room: '1', qty: 1, input: { design: c.design, brief } }] }
    await fails(call(undefined, 'site.request', { ...ask, windows: [{ ...ask.windows[0], qty: 2 }] }), 'invalid')
    await call(undefined, 'site.request', ask)
    const p = (await call('owner', 'projects.list')).find((x: any) => x.customer === 'Visitor')
    expect([p.name, p.ideas, p.state]).toEqual(['Expo', 1, 'ideas'])
    const est = await call(undefined, 'site.estimate', { slug: 'demo', design: c.design })
    expect(est.price).toBeGreaterThan(0)
  })
})

it('hides prices from the workshop', async () => {
  const [o] = await call('workshop', 'orders.list')
  const { order } = await call('workshop', 'orders.get', { id: o.id })
  expect(order.lines[0].input.design.width).toBeGreaterThan(0)
  expect(JSON.stringify(order)).not.toMatch(/"(unitCost|cost)":[1-9]/)
  expect(order.lines[0].calc.unitPrice || 0).toBe(0)
})
it('saves a service done by the company’s own crew', async () => {
  const saved = await call('owner', 'options.save', { name: { ar: 'خدمة', en: 'Service' }, role: 'service', supplierId: '', required: false, choices: [{ id: 'a', name: { ar: 'أ', en: 'A' }, price: 100, cost: 50, per: 'stand', tag: '' }] })
  expect(saved.id).toBeTruthy()
})
})
