import { AppError, MemoryStore, createApi, type Quote, type Store } from '@sys/core'
import { SqliteStore } from '@sys/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { methods } from '../src/system'
import { defaultInput } from '../src/system/engine'
import type { CarInput } from '../src/system/input'
import { readCatalog } from '../src/system/methods'
import { connectRenderer } from '../src/system/render'
import { seedDemo } from '../src/system/seed'

const IMG = 'data:image/jpeg;base64,AAAA'
// Every flow runs on both storage adapters.
describe.each([['memory', () => new MemoryStore()], ['sqlite', () => new SqliteStore(':memory:')]] as [string, () => Store][])('%s', (_, open) => {
let now: Date, store: Store, call: (as: string | undefined, name: string, input?: unknown) => Promise<any>
const tokens: Record<string, string> = {}
beforeEach(async () => {
  now = new Date(2026, 11, 23, 9)
  store = open()
  seedDemo(store, now)
  const api = createApi(methods, store, { demo: true, now: () => now })
  for (const role of ['owner', 'manager', 'sales', 'workshop', 'platform']) tokens[role] = (await api('auth.demo', { role })).session!
  call = async (as, name, input) => (await api(name, input, as && tokens[as])).data
})
afterEach(() => connectRenderer(null))
const fails = (p: Promise<unknown>, code: string) => expect(p.catch((e: AppError) => e.code)).resolves.toBe(code)
const car = (service: CarInput['service'], p: Partial<CarInput> = {}) => ({ ...defaultInput(readCatalog(store, 'demo'), service, { classId: 'suv' }), ...p })
const ask = (p = {}) => ({ slug: 'demo', name: 'Zed', phone: '+1 555 0199', email: '', note: 'Soon please', visit: null, branchId: 'north', cars: [car('wrap', { filmId: 'satin', colorId: 'petrol' }), car('tint')], image: IMG, ai: false, ...p })

describe('from the studio to an order', () => {
  it('turns a design into a customer, a picture and a priced quote', async () => {
    const seen = await call(undefined, 'site.estimate', { slug: 'demo', input: car('wrap', { filmId: 'satin', colorId: 'petrol' }) })
    const { look } = await call(undefined, 'site.request', ask())
    const lead = (await call('manager', 'leads.list')).find((l: any) => l.id === look)
    expect(lead).toMatchObject({ name: 'Zed', note: 'Soon please', stage: 'lead', state: 'draft' })
    expect(lead.titles).toHaveLength(2)
    const { quote } = await call('manager', 'quotes.get', { id: lead.quoteId })
    expect(quote.versions[0].lines[0].calc.unitPrice).toBe(seen.price)

    // The page to share shows the picture and the price, never who asked for it.
    const page = await call(undefined, 'site.look', { slug: 'demo', id: look })
    expect(JSON.stringify(page)).not.toMatch(/Zed|0199|unitCost|supplierId|Soon please/)
    expect((await call(undefined, 'site.photo', { id: page.photoId })).image).toBe(IMG)
    await fails(call(undefined, 'site.look', { slug: 'rima', id: look }), 'not_found')

    // The shop can erase the picture, and the look falls back to the drawing.
    await call('manager', 'photos.remove', { leadId: look })
    await fails(call(undefined, 'site.photo', { id: page.photoId }), 'not_found')
    expect((await call(undefined, 'site.look', { slug: 'demo', id: look })).photoId).toBe('')

    const sent: Quote = await call('manager', 'quotes.send', { id: lead.quoteId })
    const pub = await call(undefined, 'site.quote', { token: sent.token })
    expect(JSON.stringify(pub)).not.toMatch(/unitCost|supplierId|breakdown|staff/)
    await call(undefined, 'site.decide', { token: sent.token, n: 1, approve: true, name: 'Zed', reason: '', picked: [], signature: 'data:image/png;base64,AAAA' })
    const { orderId } = await call('manager', 'quotes.get', { id: lead.quoteId })
    const { order } = await call('owner', 'orders.get', { id: orderId })
    expect(order.lines).toHaveLength(2)
    await call('workshop', 'orders.purchase', { id: orderId })
  })
  it('books a check without a design, and refuses what is not offered', async () => {
    const date = '2026-12-28', [slot] = await call(undefined, 'site.slots', { slug: 'demo', date })
    expect(await call(undefined, 'site.request', ask({ cars: [], image: null, visit: `${date}T${slot}` }))).toEqual({ look: null })
    await fails(call(undefined, 'site.request', ask({ cars: [] })), 'invalid')
    await fails(call(undefined, 'site.request', ask({ branchId: 'nowhere' })), 'invalid')
    await fails(call(undefined, 'site.request', ask({ image: 'data:image/svg+xml;base64,AAAA' })), 'invalid')
    await fails(call(undefined, 'site.request', ask({ cars: [{ type: 'custom', title: 'x', price: 1, cost: 0 }] })), 'invalid')
    await call('manager', 'films.save', { ...store.get<any>('films', 'satin'), isPublic: false })
    const before = store.list('customers', 'demo').length
    await fails(call(undefined, 'site.request', ask()), 'invalid')
    expect(store.list('customers', 'demo').length).toBe(before)
    expect(store.list('photos', 'demo')).toHaveLength(0)
  })
  it('hides prices on the site when the shop chooses to', async () => {
    const c = store.get<any>('companies', 'demo')
    store.put('companies', { ...c, settings: { ...c.settings, publicPrices: false } })
    expect((await call(undefined, 'site.estimate', { slug: 'demo', input: car('wrap') })).price).toBeNull()
    expect((await call(undefined, 'site.look', { slug: 'demo', id: 'demolook' })).cars[0].price).toBeNull()
    expect((await call(undefined, 'site.catalog', { slug: 'demo' })).classes[0].base.wrap).toBe(0)
  })
})

describe('AI pictures', () => {
  const shot = () => ({ slug: 'demo', photo: IMG, input: car('wrap', { filmId: 'matte', colorId: 'olive' }) })
  it('says so when no service is connected', async () => {
    expect((await call(undefined, 'site.studio', { slug: 'demo' })).ai).toBe(false)
    await fails(call(undefined, 'site.render', shot()), 'no_ai')
  })
  it('sends the design in words and stops at the monthly limit', async () => {
    let prompt = ''
    connectRenderer({ name: 'Test', render: async r => { prompt = r.prompt; return { image: IMG } } })
    const { studio } = await call('owner', 'studio.get')
    const { color, logo, title, branches, aiPrompt } = studio
    await call('owner', 'studio.save', { color, logo, title, branches, aiPrompt, aiMonthly: 1 })
    expect(await call(undefined, 'site.render', shot())).toEqual({ image: IMG })
    expect(prompt).toMatch(/olive.*#575c3c.*matte finish/is)
    expect(prompt).toContain(aiPrompt)
    await fails(call(undefined, 'site.render', shot()), 'ai_limit')
    expect((await call('owner', 'studio.get')).ai).toEqual({ name: 'Test', used: 1 })
    now = new Date(2027, 0, 2)
    expect(await call(undefined, 'site.render', shot())).toEqual({ image: IMG })
  })
})

describe('who can see and do what', () => {
  it('hides costs from sales and keeps them to their own requests', async () => {
    const c = await call('sales', 'catalog.get')
    expect(c.films.every((f: any) => f.costPerM === 0)).toBe(true)
    expect(c.rules.hourCost).toBe(0)
    expect((await call('sales', 'leads.list')).every((l: any) => l.ownerId === 'sales1')).toBe(true)
    await fails(call('sales', 'photos.remove', { leadId: 'look4' }), 'not_found')
    await fails(call('sales', 'classes.adjust', { service: 'wrap', pct: 5 }), 'forbidden')
    await fails(call('manager', 'studio.get'), 'forbidden')
    await fails(call('workshop', 'leads.list'), 'forbidden')
    await fails(call(undefined, 'catalog.get'), 'login')
  })
  it('keeps companies apart', async () => {
    const theirs = readCatalog(store, 'rima').classes[0]
    await fails(call('owner', 'classes.save', theirs), 'not_found')
    await fails(call('owner', 'models.save', { make: 'A', model: 'B', classId: theirs.id }), 'not_found')
    // A new company has sizes without prices, so its studio cannot quote zero.
    const input = { ...defaultInput(readCatalog(store, 'rima'), 'wrap'), filmId: 'gloss', colorId: 'coral' }
    expect((await call(undefined, 'site.estimate', { slug: 'rima', input })).problems.length).toBeGreaterThan(0)
  })
})

describe('prices', () => {
  it('moves every size by one percentage and leaves saved quotes alone', async () => {
    const before = (await call('manager', 'quotes.get', { id: 'q3' })).quote.versions[0].lines[0]
    await call('manager', 'classes.adjust', { service: 'ppf', pct: 10 })
    expect(store.get<any>('classes', 'sedan').base).toMatchObject({ ppf: 572000, wrap: 280000 })
    const { calc: _, ...line } = before
    const save = (extra = {}) => call('manager', 'quotes.save', { id: 'q3', n: 1, lines: [line], note: '', discount: { kind: 'pct', value: 0 }, ...extra })
    expect((await save()).versions[0].lines[0].calc.unitPrice).toBe(before.calc.unitPrice)
    expect((await save({ reprice: true })).versions[0].lines[0].calc.unitPrice).toBeGreaterThan(before.calc.unitPrice)
  })
  it('refuses shares that do not add up', async () => {
    const { id: _, companyId: __, ...r } = readCatalog(store, 'demo').rules
    await fails(call('owner', 'rules.save', { ...r, shares: { ...r.shares, hood: r.shares.hood + 5 } }), 'invalid')
    await call('owner', 'rules.save', r)
  })
  it('counts visitors, and what they ask for', async () => {
    const range = { from: '2026-12-01', to: '2026-12-23' }, a = await call('manager', 'studio.stats', range)
    await call(undefined, 'site.track', { slug: 'demo', what: 'views' })
    await call('manager', 'site.track', { slug: 'demo', what: 'views' })
    const b = await call('manager', 'studio.stats', range)
    expect(b.views).toBe(a.views + 1)
    expect(b.styles[0].n).toBeGreaterThanOrEqual(b.styles.at(-1).n)
  })
})
})
