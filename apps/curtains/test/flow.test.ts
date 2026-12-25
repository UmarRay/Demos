import { AppError, MemoryStore, createApi, type Quote, type Store, type User } from '@sys/core'
import { SqliteStore } from '@sys/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { methods } from '../src/system'
import { defaultInput } from '../src/system/engine'
import { readCatalog } from '../src/system/methods'
import { seedDemo } from '../src/system/seed'

// Every flow runs on both storage adapters.
describe.each([['memory', () => new MemoryStore()], ['sqlite', () => new SqliteStore(':memory:')]] as [string, () => Store][])('%s', (_, open) => {
const SIG = 'data:image/png;base64,AAAA'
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
const fails = (p: Promise<unknown>, code: string) => expect(p.catch((e: AppError) => e.code)).resolves.toBe(code)
const line = (id: string, w = 1500, status = 'included') => ({ id, room: 'r', qty: 1, status, note: '', input: defaultInput(readCatalog(store, 'demo'), 'roller', w, 1500) })
const save = (as: string, id: string, n: number, lines: unknown[], extra = {}) => call(as, 'quotes.save', { id, n, lines, note: '', discount: { kind: 'pct', value: 0 }, ...extra })

describe('from quote to order', () => {
  it('sends, versions, approves and opens an order', async () => {
    const { id } = await call('sales', 'quotes.create', { customerId: 'c10' })
    await save('sales', id, 1, [line('a'), line('b', 1200, 'optional'), line('x', 900, 'internal')])
    const q: Quote = await call('sales', 'quotes.send', { id })
    const pub = await call(undefined, 'site.quote', { token: q.token })
    expect(pub.lines.map((l: any) => l.id)).toEqual(['a', 'b'])
    expect(JSON.stringify(pub)).not.toMatch(/unitCost|supplierId|breakdown/)

    // Editing after sending: the customer keeps seeing version 1 until version 2 is sent.
    await save('sales', id, 1, [line('a', 1800)])
    expect((await call(undefined, 'site.quote', { token: q.token })).n).toBe(1)
    await call('sales', 'quotes.send', { id })
    await fails(call(undefined, 'site.decide', { token: q.token, n: 1, approve: true, name: 'N', reason: '', picked: [], signature: SIG }), 'stale')
    await fails(call(undefined, 'site.decide', { token: q.token, n: 2, approve: true, name: 'N', reason: '', picked: [] }), 'need_signature')
    await call(undefined, 'site.decide', { token: q.token, n: 2, approve: true, name: 'N', reason: '', picked: [], signature: SIG })
    await fails(call(undefined, 'site.decide', { token: q.token, n: 2, approve: true, name: 'N', reason: '', picked: [], signature: SIG }), 'locked')
    await fails(save('sales', id, 2, [line('a')]), 'locked')
    const { orderId } = await call('sales', 'quotes.get', { id })
    const { order } = await call('owner', 'orders.get', { id: orderId })
    expect(order.lines).toHaveLength(1)
    expect((await call('sales', 'customers.get', { id: 'c10' })).customer.stage).toBe('won')

    await call('workshop', 'orders.purchase', { id: orderId })
    await fails(call('workshop', 'orders.purchase', { id: orderId }), 'exists')
    await call('sales', 'orders.pay', { orderId, id: 'pay1', amount: 100, method: 'cash' })
    await call('sales', 'orders.pay', { orderId, id: 'pay1', amount: 100, method: 'cash' })
    expect((await call('sales', 'orders.get', { id: orderId })).order.payments).toHaveLength(1)
    await fails(call('sales', 'orders.pay', { orderId, id: 'pay2', amount: order.totals.total, method: 'cash' }), 'overpaid')
  })
  it('keeps saved prices when the catalog changes, until repriced', async () => {
    const before = (await call('manager', 'quotes.get', { id: 'q3' })).quote.versions[0]
    await call('manager', 'fabrics.save', { ...store.get<any>('fabrics', 'velvet'), perM: 9900 })
    const lines = before.lines.map(({ calc: _, ...l }: any) => l)
    expect((await save('manager', 'q3', 1, lines)).versions[0].lines[0].calc.unitPrice).toBe(before.lines[0].calc.unitPrice)
    expect((await save('manager', 'q3', 1, lines, { reprice: true })).versions[0].lines[0].calc.unitPrice).toBeGreaterThan(before.lines[0].calc.unitPrice)
  })
  it('stops expired, unfinished and impossible quotes', async () => {
    const { id } = await call('sales', 'quotes.create', { customerId: 'c10' })
    await fails(call('sales', 'quotes.send', { id }), 'empty')
    await save('sales', id, 1, [line('a', 1500, 'draft')])
    await fails(call('sales', 'quotes.send', { id }), 'has_drafts')
    await save('sales', id, 1, [line('a', 3500)])
    await fails(call('sales', 'quotes.send', { id }), 'has_problems')
    now = new Date(2027, 1, 1)
    await fails(call(undefined, 'site.decide', { token: 'demoquote', n: 1, approve: true, name: 'N', reason: '', picked: [], signature: SIG }), 'expired')
  })
})

describe('who can see and do what', () => {
  it('keeps salespeople to their own customers and hides cost', async () => {
    expect((await call('sales', 'customers.list')).every((c: any) => c.ownerId === 'sales1')).toBe(true)
    await fails(call('sales', 'customers.get', { id: 'c4' }), 'not_found')
    const { quote } = await call('sales', 'quotes.get', { id: 'q1' })
    expect(quote.versions[0].lines.every((l: any) => l.calc.unitCost === 0 && !l.calc.materials.length)).toBe(true)
    expect((await call('sales', 'catalog.get')).fabrics.every((f: any) => f.costPerM === 0)).toBe(true)
    await fails(save('sales', 'q3', 1, [line('a')], { discount: { kind: 'pct', value: 11 } }), 'discount')
    await fails(save('sales', 'q3', 1, [line('a')], { discount: { kind: 'amount', value: 9000 } }), 'discount')
  })
  it('hides the cost typed on a free line, and keeps it when a salesperson saves', async () => {
    const free = { id: 'free', room: 'r', qty: 1, status: 'included', note: '', input: { type: 'custom', title: 'Ladder hire', price: 5000, cost: 3131 } }
    await save('manager', 'q3', 1, [free])
    const seen = (await call('sales', 'quotes.get', { id: 'q3' })).quote
    expect(JSON.stringify(seen)).not.toContain('3131')
    const { calc: _, ...mine } = seen.versions[0].lines[0]
    await save('sales', 'q3', 1, [{ ...mine, input: { ...mine.input, price: 6000, cost: 1 } }, { ...free, id: 'new', input: { ...free.input, cost: 9 } }])
    const [kept, added] = store.get<Quote>('quotes', 'q3')!.versions[0].lines
    expect([kept.calc.unitPrice, kept.calc.unitCost, added.calc.unitCost]).toEqual([6000, 3131, 0])
    const sent = await call('sales', 'quotes.send', { id: 'q3' })
    expect(JSON.stringify(sent)).not.toContain('3131')
    const pub = await call(undefined, 'site.quote', { token: sent.token })
    expect(pub.lines[0].input).toEqual({ type: 'custom', title: 'Ladder hire', price: 6000 })
    const { orderId } = await call('sales', 'quotes.approve', { id: 'q3', by: 'N', picked: [] })
    expect(JSON.stringify(await call('sales', 'orders.get', { id: orderId }))).not.toContain('3131')
    expect(JSON.stringify(await call('workshop', 'orders.get', { id: orderId }))).not.toMatch(/3131|6000/)
  })
  it('gives the workshop sizes without money', async () => {
    const list = await call('workshop', 'orders.list')
    expect(list.length).toBe(6)
    expect(list.every((o: any) => o.totals.total === 0 && !o.payments.length && o.lines.every((l: any) => l.calc.unitPrice === 0))).toBe(true)
  })
  it('refuses the wrong role, other companies and signed-out visitors', async () => {
    await fails(call(undefined, 'customers.list'), 'login')
    await fails(call('sales', 'users.list'), 'forbidden')
    await fails(call('manager', 'settings.save', {}), 'forbidden')
    await fails(call('platform', 'customers.list'), 'forbidden')
    await fails(call('owner', 'platform.list'), 'forbidden')
    store.put('customers', { ...store.get<any>('customers', 'c1'), id: 'other', companyId: 'noor' })
    await fails(call('owner', 'customers.get', { id: 'other' }), 'not_found')
    store.put<User>('users', { ...store.get<User>('users', 'sales1')!, active: false })
    await fails(call('sales', 'customers.list'), 'login')
  })
  it('signs in with a password and refuses the passwordless demo users', async () => {
    await call('owner', 'users.save', { name: 'New', email: 'New@example.com', role: 'sales', active: true, maxDiscountPct: 5, password: 'long-enough' })
    expect((await call(undefined, 'auth.login', { email: 'new@example.com', password: 'long-enough' })).name).toBe('New')
    await fails(call(undefined, 'auth.login', { email: 'new@example.com', password: 'wrong' }), 'bad_login')
    await fails(call(undefined, 'auth.login', { email: 'owner@example.com', password: '' }), 'bad_login')
    await fails(call('owner', 'users.save', { id: 'owner', name: 'x', email: 'owner@example.com', role: 'sales', active: true, maxDiscountPct: 5, password: '' }), 'last_owner')
  })
})

describe('public site', () => {
  it('books a free slot once and creates a lead with a priced draft', async () => {
    const date = '2026-12-28'
    const [slot] = await call(undefined, 'site.slots', { slug: 'demo', date })
    const ask = { slug: 'demo', name: 'Zed', phone: '+1 555 0199', email: '', address: '', note: '', visit: `${date}T${slot}`, windows: [{ room: 'Hall', qty: 1, input: line('a').input }] }
    await call(undefined, 'site.request', ask)
    await call(undefined, 'site.request', ask) // two sellers, so two visits fit
    await fails(call(undefined, 'site.request', ask), 'slot_gone')
    const lead = (await call('manager', 'customers.list')).find((c: any) => c.name === 'Zed')
    await call('manager', 'customers.save', { ...lead, ownerId: 'sales1' })
    const mine = (await call('sales', 'quotes.list')).find((q: any) => q.customerId === lead.id)
    expect(mine.total).toBeGreaterThan(0)
  })
  it('takes no free line and no typed price from a visitor', async () => {
    const ask = (input: unknown) => call(undefined, 'site.request', { slug: 'demo', name: 'Zed', phone: '+1 555 0199', email: '', address: '', note: '', visit: null, windows: [{ room: '', qty: 1, input }] })
    const before = store.list('customers', 'demo').length
    await fails(ask({ type: 'custom', title: 'Cheap', price: 1, cost: 0 }), 'invalid')
    expect(store.list('customers', 'demo')).toHaveLength(before)
    await ask({ ...line('a').input, price: 1 }) // an unknown field is dropped, not used
    const q = store.list<Quote>('quotes', 'demo').at(-1)!
    expect(q.versions[0].lines[0].calc.unitPrice).toBeGreaterThan(1000)
  })
  it('drops priced alternatives from the order', async () => {
    const q = store.get<Quote>('quotes', 'q1')!
    q.versions[0].lines[0].calc.specs.push({ label: { ar: '', en: 'Other' }, value: { ar: '', en: '$9' }, offer: true })
    store.put('quotes', q)
    const { orderId } = await call('manager', 'quotes.approve', { id: 'q1', by: 'N', picked: [] })
    expect(store.get<any>('orders', orderId).lines.flatMap((l: any) => l.calc.specs).some((x: any) => x.offer)).toBe(false)
  })
  it('is closed on days off and hides prices when asked to', async () => {
    expect(await call(undefined, 'site.slots', { slug: 'demo', date: '2026-12-25' })).toEqual([])
    const c = store.get<any>('companies', 'demo')
    store.put('companies', { ...c, settings: { ...c.settings, publicPrices: false } })
    expect((await call(undefined, 'site.estimate', { slug: 'demo', input: line('a').input })).price).toBeNull()
    expect(JSON.stringify(await call(undefined, 'site.catalog', { slug: 'demo' }))).not.toMatch(/"(perM|price|perM2|making)":[1-9]/)
  })
})

describe('prices', () => {
  it('imports one group, adjusts by percent, and undoes in order', async () => {
    const roller = () => store.get<any>('products', 'roller')
    const start = roller()
    await call('manager', 'products.import', { productId: 'roller', grids: [{ group: 'A', widths: [1000, 2000], heights: [1000, 2000], prices: [[1000, 2000], [3000, null]] }] })
    now = new Date(now.getTime() + 1000)
    await call('manager', 'products.adjust', { productIds: ['roller'], kind: 'pct', value: 10 })
    expect(roller().grids[0].prices).toEqual([[1100, 2200], [3300, null]])
    expect(roller().grids).toHaveLength(2)
    const [last, first] = await call('manager', 'prices.history')
    await fails(call('manager', 'prices.undo', { id: first.id }), 'undo_newer')
    await call('manager', 'prices.undo', { id: last.id })
    await call('manager', 'prices.undo', { id: first.id })
    expect(roller()).toEqual(start)
  })
})
})
