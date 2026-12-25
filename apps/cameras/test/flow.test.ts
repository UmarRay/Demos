import { AppError, MemoryStore, createApi, type Store } from '@sys/core'
import { SqliteStore } from '@sys/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { methods } from '../src/system'
import { readCatalog } from '../src/system/catalog'
import { seedDemo } from '../src/system/seed'
import type { Design, Share, Survey } from '../src/system/survey'
import { suggest } from '../src/system/templates'

// Every flow runs on both storage adapters.
describe.each([['memory', () => new MemoryStore()], ['sqlite', () => new SqliteStore(':memory:')]] as [string, () => Store][])('%s', (_, open) => {
const SIG = 'data:image/png;base64,AAAA'
let now: Date, store: Store, call: (as: string | undefined, name: string, input?: unknown) => Promise<any>, n = 0
const tokens: Record<string, string> = {}
beforeEach(async () => {
  now = new Date(2026, 11, 23, 9)
  store = open()
  store.atomic(() => seedDemo(store, now))
  const api = createApi(methods, store, { demo: true, now: () => now })
  for (const role of ['owner', 'sales', 'workshop']) tokens[role] = (await api('auth.demo', { role })).session!
  call = async (as, name, input = {}) => (await api(name, input, as && tokens[as])).data
})
const fails = (p: Promise<unknown>, code: string) => expect(p.then(() => 'passed', (e: AppError) => e.code)).resolves.toBe(code)
const newId = () => `t${n++}`
const plan = (id = 'shop', want = { cameras: true, doors: true, alarm: true }): Design => suggest(id, 1, readCatalog(store, 'demo'), want, 'en', newId)
const create = async (customerId = 'c3') => (await call('sales', 'surveys.create', { customerId, name: 'Site', address: '', design: plan() })).id as string
const save = async (id: string, design: Design, rev: number) => call('sales', 'surveys.save', { id, rev, name: 'Site', address: '', design })
const token = (quoteId: string) => store.get<any>('quotes', quoteId).token as string
const secrets = /"(cost|unitCost|costPerM|costPerMonth|hourCost|supplierId|breakdown)":(?!0[,}]|""|undefined)/

describe('from plan to installed', () => {
  it('quotes a plan, keeps lines added by hand, and locks after approval', async () => {
    const id = await create()
    const { quoteId } = await call('sales', 'surveys.quote', { id })
    let { quote } = await call('sales', 'quotes.get', { id: quoteId })
    const built = quote.versions[0].lines.length
    expect(built).toBeGreaterThan(5)
    const strip = (l: any) => { const { calc: _, ...r } = l; return r }
    await call('sales', 'quotes.save', { id: quoteId, n: 1, note: '', discount: { kind: 'pct', value: 0 }, lines: [...quote.versions[0].lines.map(strip), { id: 'hand', room: '', qty: 1, status: 'included', note: '', input: { type: 'labour', title: 'Clean up', hours: 2 } }] })
    expect((await call('sales', 'surveys.ofQuote', { quoteId })).changed).toBe(false)

    const survey = store.get<Survey>('surveys', id)!
    const fewer = { floors: [{ ...survey.floors[0], devices: survey.floors[0].devices.filter(d => !d.label.startsWith('S')), cables: [] }], days: 30, hours: 24 }
    await save(id, fewer, 1)
    expect((await call('sales', 'surveys.ofQuote', { quoteId })).changed).toBe(true)
    await call('sales', 'surveys.quote', { id })
    ;({ quote } = await call('sales', 'quotes.get', { id: quoteId }))
    const lines = quote.versions.at(-1).lines
    expect(lines.length).toBeLessThan(built)
    expect(lines.some((l: any) => l.id === 'hand')).toBe(true)

    await call('sales', 'quotes.send', { id: quoteId })
    await fails(call('workshop', 'surveys.get', { id }), 'not_found')
    await call(undefined, 'site.decide', { token: token(quoteId), n: 1, approve: true, name: 'N', reason: '', picked: [], signature: SIG })
    await fails(call('sales', 'surveys.quote', { id }), 'locked')
    expect((await call('sales', 'surveys.quote', { id, fresh: true })).quoteId).not.toBe(quoteId)

    // Now it is an order, so installers may open it, without prices.
    const seen = await call('workshop', 'surveys.get', { id })
    expect(seen.quotes).toEqual([])
    const deviceId = fewer.floors[0].devices[0].id
    await call('workshop', 'surveys.install', { id, deviceId, status: 'live', serial: 'X1', ip: '', installedAt: '', note: '' })
    expect((await call('workshop', 'surveys.get', { id })).installs[0]).toMatchObject({ serial: 'X1', installedAt: '2026-12-23' })
    await fails(call('workshop', 'surveys.save', { id, rev: 2, name: 'x', address: '', design: fewer }), 'forbidden')
  })
  it('keeps the plan of a sent quote as it was', async () => {
    const id = await create()
    const { quoteId } = await call('sales', 'surveys.quote', { id })
    await fails(call(undefined, 'site.quotePlan', { token: token(quoteId) }), 'not_found')
    await call('sales', 'quotes.send', { id: quoteId })
    const before = await call(undefined, 'site.quotePlan', { token: token(quoteId) })
    await save(id, plan('house'), 1)
    expect((await call(undefined, 'site.quotePlan', { token: token(quoteId) })).floors).toEqual(before.floors)
  })
  it('refuses to overwrite a newer plan', async () => {
    const id = await create()
    expect((await save(id, plan(), 1)).rev).toBe(2)
    await fails(save(id, plan(), 1), 'survey_stale')
  })
})

describe('who sees what', () => {
  it('hides money from installers and costs from sales', async () => {
    const forCrew = await call('workshop', 'catalog.get')
    expect(forCrew.products.every((p: any) => p.price === 0 && p.cost === 0)).toBe(true)
    expect((await call('workshop', 'surveys.list')).every((v: any) => v.high === 0)).toBe(true)
    expect(JSON.stringify(await call('sales', 'catalog.get'))).not.toMatch(/"(cost|costPerM|costPerMonth|hourCost)":[1-9]/)
    await fails(call('sales', 'products.adjust', { systems: ['video'], pct: 5 }), 'forbidden')
  })
  it('keeps a salesperson to their own customers', async () => {
    await fails(call('sales', 'surveys.get', { id: 's5' }), 'not_found')
    expect((await call('sales', 'surveys.list')).some((v: any) => v.id === 's5')).toBe(false)
    await fails(call('sales', 'surveys.create', { customerId: 'c5', name: 'x', address: '' }), 'not_found')
  })
  it('sends no costs, suppliers or team notes to the public', async () => {
    const s1 = store.get<Survey>('surveys', 's1')!
    s1.floors[0].devices[0].note = 'secret note'
    store.put('surveys', s1)
    for (const [name, input] of [['site.catalog', { slug: 'demo' }], ['site.plan', { token: 'demoplan' }], ['site.plan', { token: 'democrew' }], ['site.quotePlan', { token: 'demoquote' }], ['site.quote', { token: 'demoquote' }], ['site.estimate', { slug: 'demo', design: plan() }]] as const) {
      const text = JSON.stringify(await call(undefined, name, input))
      expect(text, name).not.toMatch(secrets)
      expect(text, name).not.toContain('secret note')
    }
    expect((await call(undefined, 'site.plan', { token: 'demoplan' })).catalog.products.every((p: any) => p.price === 0)).toBe(true)
  })
})

describe('guest links', () => {
  const spot = { x: 100, y: 100, text: 'Move it' }
  it('allow only what they were made for', async () => {
    const { id, floors } = store.get<Survey>('surveys', 's1')!
    const add = (mode: string) => call('sales', 'shares.add', { id, name: 'G', mode, days: 10 }) as Promise<Share>
    const [view, comment, work] = [await add('view'), await add('comment'), await add('work')]
    const install = { deviceId: floors[0].devices[0].id, status: 'cabled', serial: '', ip: '', installedAt: '', note: '' }
    await fails(call(undefined, 'site.planComment', { token: view.id, floorId: floors[0].id, ...spot }), 'forbidden')
    await call(undefined, 'site.planComment', { token: comment.id, floorId: floors[0].id, ...spot })
    await fails(call(undefined, 'site.planInstall', { token: comment.id, ...install }), 'forbidden')
    await call(undefined, 'site.planInstall', { token: work.id, ...install })
    const after = await call('sales', 'surveys.get', { id })
    expect(after.comments.at(-1)).toMatchObject({ by: 'G', guest: true })
    expect(after.installs).toHaveLength(1)
    expect((await call(undefined, 'site.plan', { token: view.id })).comments).toEqual([])

    await call('sales', 'shares.remove', { id, shareId: work.id })
    await fails(call(undefined, 'site.plan', { token: work.id }), 'not_found')
    now = new Date(2027, 0, 20)
    await fails(call(undefined, 'site.plan', { token: comment.id }), 'not_found')
  })
  it('close when the survey is archived', async () => {
    await call('sales', 'surveys.archive', { id: 's1', archived: true })
    await fails(call(undefined, 'site.plan', { token: 'demoplan' }), 'not_found')
  })
})

describe('public site', () => {
  const ask = (design: Design) => call(undefined, 'site.request', { slug: 'demo', name: 'Visitor', phone: '+1 555 0100', email: '', address: 'Here', note: '', visit: null, windows: [{ room: 'Shop', qty: 1, input: design }] })
  it('turns a visitor’s plan into a survey', async () => {
    const design = plan()
    await ask(design)
    const made = (await call('owner', 'surveys.list')).find((v: any) => v.customer === 'Visitor')
    expect(made).toMatchObject({ name: 'Shop', devices: design.floors[0].devices.length })
  })
  it('refuses hidden products and devices marked as already owned', async () => {
    const hidden = readCatalog(store, 'demo').products.find(p => !p.isPublic)!
    const a = plan(), b = plan()
    a.floors[0].devices[0].productId = hidden.id
    b.floors[0].devices[0].existing = true
    await fails(ask(a), 'invalid')
    await fails(ask(b), 'invalid')
  })
})

it('updates prices from a pasted list and reports unknown models', async () => {
  expect(await call('owner', 'products.prices', { rows: [{ sku: 'nv-b4', price: 12_300, cost: null }, { sku: 'nope', price: 1, cost: null }] })).toEqual({ changed: 1, unknown: ['nope'] })
  expect(readCatalog(store, 'demo').products.find(p => p.sku === 'NV-B4')).toMatchObject({ price: 12_300, cost: 5_800 })
})
})
