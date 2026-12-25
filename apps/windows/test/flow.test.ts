import { AppError, MemoryStore, createApi, type Order, type Quote, type Store } from '@sys/core'
import { SqliteStore } from '@sys/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { methods } from '../src/system'
import { shapeInput } from '../src/system/engine'
import { readCatalog } from '../src/system/methods'
import { seedDemo } from '../src/system/seed'

// Every flow runs on both storage adapters. The shared quote and order rules are tested with the curtains system.
describe.each([['memory', () => new MemoryStore()], ['sqlite', () => new SqliteStore(':memory:')]] as [string, () => Store][])('%s', (_, open) => {
const SIG = 'data:image/png;base64,AAAA', DEALER = { slug: 'demo', token: 'demopartner' }
let now: Date, store: Store, call: (as: string | undefined, name: string, input?: unknown) => Promise<any>
const tokens: Record<string, string> = {}
beforeEach(async () => {
  now = new Date(2026, 11, 23, 9)
  store = open()
  seedDemo(store, now)
  const api = createApi(methods, store, { demo: true, now: () => now })
  for (const role of ['owner', 'manager', 'sales', 'workshop']) tokens[role] = (await api('auth.demo', { role })).session!
  call = async (as, name, input) => (await api(name, input, as && tokens[as])).data
})
const later = () => { now = new Date(now.getTime() + 1000) }
const fails = (p: Promise<unknown>, code: string) => expect(p.catch((e: AppError) => e.code)).resolves.toBe(code)
const input = (w = 900, shape = 'one', sys = 'nord70') => shapeInput(readCatalog(store, 'demo'), sys, shape, { width: w, height: 1200 })
const line = (id: string, w = 900) => ({ id, room: 'r', qty: 2, status: 'included', note: '', input: input(w) })
const MONEY = /"(cost|one|both|gasket|labourUnit|labourSash|labourM2|waste|profiles|hardware|extras|labour|unitCost)":[1-9]/

it('takes a drawing from quote to workshop to an empty shelf', async () => {
  const { id } = await call('sales', 'quotes.create', { customerId: 'c10' })
  await call('sales', 'quotes.save', { id, n: 1, note: '', discount: { kind: 'pct', value: 0 }, lines: [line('a')] })
  const q: Quote = await call('sales', 'quotes.send', { id })
  const pub = await call(undefined, 'site.quote', { token: q.token })
  expect(JSON.stringify(pub)).not.toMatch(/unitCost|supplierId|breakdown|"make"/)
  await call(undefined, 'site.decide', { token: q.token, n: 1, approve: true, name: 'E', reason: '', picked: [], signature: SIG })
  const { orderId } = await call('sales', 'quotes.get', { id })

  // The approved cut list stays as sold when the catalog changes.
  const cut = () => call('workshop', 'orders.get', { id: orderId }).then(r => r.order.lines[0].calc.make.pieces[0].len)
  const was = await cut()
  const nord = store.get<any>('systems', 'nord70')
  await call('manager', 'systems.save', { ...nord, weld: 10 })
  expect(await cut()).toBe(was)

  const { needs } = await call('workshop', 'production.get', { orderId })
  expect(needs.find((n: any) => n.code === 'N70-101')).toMatchObject({ need: 2, color: 'W' })
  await fails(call('workshop', 'production.issue', { orderId }), 'short')
  const before = (await call('workshop', 'stock.list')).moves.length
  for (const n of needs) await call('workshop', 'stock.move', { code: n.code, color: n.color, name: n.name, unit: n.unit, delta: Math.max(0, n.need - n.have), reason: 'receive' })
  await call('workshop', 'production.issue', { orderId })
  await fails(call('workshop', 'production.issue', { orderId }), 'exists')
  expect((await call('workshop', 'stock.list')).moves.length).toBeGreaterThan(before)

  await call('workshop', 'production.mark', { orderId, unit: 'a.2', station: 'cut', on: true })
  await fails(call('workshop', 'production.mark', { orderId, unit: 'a.3', station: 'cut', on: true }), 'not_found')
  expect((await call('workshop', 'production.get', { orderId })).progress.done).toEqual({ 'a.2': ['cut'] })
})
it('takes nothing from the store when one part is short', async () => {
  const items = () => JSON.stringify(store.list('stock', 'demo'))
  const start = items()
  await fails(call('workshop', 'production.issue', { orderId: 'o2' }), 'short')
  expect(items()).toBe(start)
  await fails(call('workshop', 'stock.move', { code: 'N70-101', color: 'W', name: { ar: 'x', en: 'x' }, unit: 'bar', delta: -999, reason: 'count' }), 'short')
})

it('shows costs and markups only to those who may see them', async () => {
  expect(JSON.stringify(await call('manager', 'catalog.get'))).toMatch(MONEY)
  for (const who of ['sales', 'workshop']) expect(JSON.stringify(await call(who, 'catalog.get'))).not.toMatch(MONEY)
  expect(JSON.stringify(await call('sales', 'quotes.price', { input: input() }))).not.toMatch(/"(cost|unitCost)":[1-9]/)
  const site = JSON.stringify(await call(undefined, 'site.catalog', { slug: 'demo' }))
  expect(site).not.toMatch(MONEY)
  expect(site).not.toMatch(/"supplierId":"\w|N70-|KS-|GL-/)
  const orders: Order[] = await call('workshop', 'orders.list')
  expect(orders.every(o => o.totals.total === 0 && o.lines.every(l => l.calc.unitPrice === 0))).toBe(true)
  await fails(call('sales', 'production.get', { orderId: 'o1' }), 'forbidden')
  await fails(call('sales', 'partners.list'), 'forbidden')
  await fails(call('workshop', 'prices.history'), 'forbidden')
})

describe('prices', () => {
  it('raises one supplier, updates from a list and undoes in order', async () => {
    const frame = () => store.get<any>('systems', 'nord70').profiles.frame.cost, glass = () => store.get<any>('glass', 'dbl').cost
    await call('manager', 'prices.raise', { colls: ['systems', 'glass'], supplierId: 'profil', percent: 10 })
    expect([frame(), glass()]).toEqual([572, 3100])
    later()
    expect(await call('manager', 'prices.update', { rows: [{ code: 'n70-101', cost: 600 }, { code: 'GL-24', cost: 3300 }, { code: 'ZZ', cost: 1 }] })).toEqual({ found: 2, unknown: ['ZZ'] })
    expect([frame(), glass()]).toEqual([600, 3300])
    const [list, raise] = await call('manager', 'prices.history')
    await fails(call('manager', 'prices.undo', { id: raise.id }), 'undo_newer')
    await call('manager', 'prices.undo', { id: list.id }); await call('manager', 'prices.undo', { id: raise.id })
    expect([frame(), glass()]).toEqual([520, 3100])
  })
  it('keeps catalog links inside the company', async () => {
    store.put('systems', { ...store.get<any>('systems', 'nord70'), id: 'theirs', companyId: 'waha' })
    const white = store.get<any>('colors', 'white')
    await fails(call('manager', 'colors.save', { ...white, systemIds: ['theirs'] }), 'not_found')
    await fails(call('manager', 'systems.save', { ...store.get<any>('systems', 'theirs') }), 'not_found')
  })
})

describe('dealers', () => {
  it('order at their own price, and the shop confirms', async () => {
    const p = await call(undefined, 'partner.price', { ...DEALER, input: input() })
    expect(p.price).toBe(p.list - Math.round(p.list * 0.18))
    const { number } = await call(undefined, 'partner.submit', { ...DEALER, reference: 'Villa', lines: [{ room: 'Hall', qty: 3, input: input() }] })
    const mine = async () => (await call(undefined, 'partner.get', DEALER)).list.find((q: any) => q.number === number)
    expect(await mine()).toMatchObject({ state: 'draft', link: null, note: 'Villa' })
    const row = (await call('manager', 'quotes.list')).find((q: any) => q.number === number)
    await call('manager', 'quotes.send', { id: row.id })
    expect((await mine()).link).toBeTruthy()
    expect(JSON.stringify(await call(undefined, 'partner.get', DEALER))).not.toMatch(/unitCost|margin|customerId/)
  })
  it('need a working link and drawings that can be made', async () => {
    await fails(call(undefined, 'partner.get', { slug: 'demo', token: 'wrongwrong' }), 'not_found')
    await fails(call(undefined, 'partner.get', { slug: 'waha', token: 'demopartner' }), 'not_found')
    await fails(call(undefined, 'partner.submit', { ...DEALER, reference: '', lines: [{ room: '', qty: 1, input: input(3000) }] }), 'has_problems')
    const [p] = await call('manager', 'partners.list')
    const { quotes: _, ...rest } = p
    await fails(call('manager', 'partners.save', { ...rest, discountPct: 40 }), 'discount')
    const next = await call('manager', 'partners.save', { ...rest, newLink: true })
    expect(next.token).not.toBe('demopartner')
    await fails(call(undefined, 'partner.get', DEALER), 'not_found')
  })
})

describe('public site', () => {
  it('prices what is on offer and hides the price when asked to', async () => {
    const e = await call(undefined, 'site.estimate', { slug: 'demo', input: input() })
    expect(e.price).toBeGreaterThan(0); expect(e.uw).toBeGreaterThan(0)
    store.put('systems', { ...store.get<any>('systems', 'nord70'), isPublic: false })
    expect((await call(undefined, 'site.estimate', { slug: 'demo', input: input() })).problems.length).toBeGreaterThan(0)
    const c = store.get<any>('companies', 'demo')
    store.put('companies', { ...c, settings: { ...c.settings, publicPrices: false } })
    expect((await call(undefined, 'site.estimate', { slug: 'demo', input: input(900, 'one', 'nord82') })).price).toBeNull()
  })
})
})
