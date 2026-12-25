import { AppError, MemoryStore, createApi, type Order, type Quote, type Store } from '@sys/core'
import { SqliteStore } from '@sys/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { methods } from '../src/system'
import type { Change, Device, Task, Time } from '../src/system/records'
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
const fails = (p: Promise<unknown>, code: string) => expect(p.then(() => 'no error', (e: AppError) => e.code)).resolves.toBe(code)
const item = (itemId: string) => ({ type: 'item', itemId, owned: false, hours: null })
const line = (id: string, input: unknown, status = 'included', qty = 1) => ({ id, room: 'Hall', qty, status, note: '', input })
const order = () => store.get<Order>('orders', 'o3')!
const sent = { token: 'demoproject', id: 'ch1', approve: true, name: 'N', reason: '', signature: SIG }

describe('changes after approval', () => {
  it('shows the customer the amount, takes the signature and updates the project', async () => {
    const before = order()
    const view = await call(undefined, 'site.project', { token: 'demoproject' })
    expect(JSON.stringify(view)).not.toMatch(/[cC]ost"|supplierId|breakdown|"rate"/)
    const [c] = view.changes
    await fails(call(undefined, 'site.changeDecide', { ...sent, delta: c.delta - 1 }), 'stale')
    await fails(call(undefined, 'site.changeDecide', { ...sent, delta: c.delta, signature: undefined }), 'need_signature')
    const bought = store.list('purchases', 'demo').length
    await call(undefined, 'site.changeDecide', { ...sent, delta: c.delta })
    const after = order()
    expect(after.totals.total - before.totals.total).toBe(c.delta)
    expect(after.totals.deposit).toBe(before.totals.deposit)
    // The invoice still adds up: lines, minus discount, plus tax.
    expect(after.lines.reduce((n, l) => n + l.qty * l.calc.unitPrice, 0)).toBe(after.totals.subtotal)
    expect(after.totals.subtotal - after.totals.discount + after.totals.tax).toBe(after.totals.total)
    expect(after.totals.margin).toBe(after.totals.net - after.totals.cost)
    expect(after.lines.some(l => (l.input as any).bundleId === 'btv')).toBe(false)
    expect(store.list('purchases', 'demo').length).toBeGreaterThan(bought)
    await fails(call(undefined, 'site.changeDecide', { ...sent, delta: c.delta }), 'locked')
    // The decided amount stays as signed.
    expect((await call(undefined, 'site.project', { token: 'demoproject' })).changes[0].delta).toBe(c.delta)
  })
  it('credits a returned piece at its discounted price, less the fee', async () => {
    const tv = order().lines.find(l => (l.input as any).bundleId === 'btv')!
    await call('sales', 'changes.create', { orderId: 'o3', name: 'Return', options: [] })
    const c = store.list<Change>('changes', 'demo').find(x => x.name === 'Return')!
    await fails(call('sales', 'changes.send', { id: c.id }), 'empty')
    await call('sales', 'changes.save', { id: c.id, name: 'Return', note: '', feePct: 10, lines: [], returns: [{ lineId: tv.id, qty: 1 }] })
    await call('sales', 'changes.send', { id: c.id })
    await call('sales', 'changes.approve', { id: c.id, by: 'N' })
    const { credit, fee, delta } = store.get<Change>('changes', c.id)!.outcome!
    expect(credit).toBe(tv.calc.unitPrice - Math.round(tv.calc.unitPrice * 0.05))
    expect(fee).toBe(Math.round(credit / 10))
    expect(Math.abs(delta - Math.round((fee - credit) * 1.1))).toBeLessThanOrEqual(2)
    // The seeded change returns the same screen, which is gone now.
    await fails(call('sales', 'changes.approve', { id: 'ch1', by: 'N' }), 'stale')
  })
  it('turns an unsold option into a change once, and locks finished projects', async () => {
    const { options } = await call('sales', 'project.get', { id: 'o3' })
    expect(options).toHaveLength(1)
    await call('sales', 'changes.create', { orderId: 'o3', name: 'Garden', options: [options[0].id] })
    expect((await call('sales', 'project.get', { id: 'o3' })).options).toHaveLength(0)
    await fails(call('sales', 'changes.create', { orderId: 'o1', name: 'x', options: [] }), 'locked')
  })
})

describe('installation', () => {
  it('plans tasks from sold hours once and tracks the clock', async () => {
    const { id } = await call('sales', 'quotes.create', { customerId: 'c10' })
    await call('sales', 'quotes.save', { id, n: 1, note: '', discount: { kind: 'pct', value: 0 }, lines: [line('a', item('camera'), 'included', 2)] })
    await call('sales', 'quotes.send', { id })
    const { orderId } = await call('sales', 'quotes.approve', { id, by: 'N', picked: [] })
    await call('workshop', 'tasks.plan', { orderId })
    await call('workshop', 'tasks.plan', { orderId })
    const tasks = () => store.list<Task>('tasks', 'demo').filter(t => t.orderId === orderId)
    expect(tasks().map(t => [t.phase, t.hours])).toEqual([['install', 2.5], ['program', 0.5]])
    await call('workshop', 'tasks.done', { id: tasks()[0].id, done: true })
    expect((await call('workshop', 'project.get', { id: orderId })).progress).toBe(83)

    await call('workshop', 'time.start', { orderId, phase: 'install' })
    await fails(call('workshop', 'time.start', { orderId, phase: 'install' }), 'clock_running')
    now = new Date(now.getTime() + 90 * 60_000)
    await call('workshop', 'time.stop', { note: '' })
    expect(store.list<Time>('time', 'demo').find(t => t.orderId === orderId)).toMatchObject({ mins: 90, started: '', rate: 3200 })
    expect((await call('owner', 'project.get', { id: orderId })).profit.spentLabour).toBe(4800)

    await call('workshop', 'devices.sync', { orderId })
    await call('workshop', 'devices.sync', { orderId })
    const devices = store.list<Device>('devices', 'demo').filter(d => d.orderId === orderId)
    expect(devices).toHaveLength(2)
    await call('workshop', 'devices.save', { id: devices[0].id, serial: 'A1', room: 'Hall', note: '', installedAt: '2026-01-31' })
    await fails(call('workshop', 'devices.save', { id: devices[1].id, serial: 'a1', room: 'Hall', note: '', installedAt: '' }), 'serial_used')
    expect((await call('workshop', 'project.get', { id: orderId })).devices.find((d: any) => d.serial).until).toBe('2028-01-31')
  })
  it('never lets stock go below zero', async () => {
    const move = (change: number) => call('workshop', 'stock.move', { itemId: 'ap', place: 'المستودع', change, orderId: 'o3', note: '' })
    await move(-2)
    await fails(move(-1), 'no_stock')
  })
})

describe('who sees what', () => {
  it('keeps cost from sales and all money from technicians', async () => {
    const s = await call('sales', 'project.get', { id: 'o3' })
    expect(s.profit).toBeNull()
    expect(s.changes[0].cost).toBeNull()
    expect(s.changes[0].lines.every((l: any) => l.calc.unitCost === 0 && !l.calc.materials.length)).toBe(true)
    const w = await call('workshop', 'project.get', { id: 'o3' })
    expect([w.changes, w.steps, w.options, w.profit]).toEqual([[], [], [], null])
    expect(JSON.stringify(w.time)).not.toContain('"rate"')
    const c = await call('sales', 'catalog.get')
    expect(c.items.every((i: any) => i.cost === 0) && c.rates.labour.install.cost === 0 && c.rates.marginPct === 0).toBe(true)
    await fails(call('sales', 'project.get', { id: 'o4' }), 'not_found')
    await fails(call('workshop', 'changes.create', { orderId: 'o3', name: 'x', options: [] }), 'forbidden')
  })
  it('keeps the cost of a free line in a change away from sales, and keeps it when they save', async () => {
    await call('owner', 'changes.create', { orderId: 'o3', name: 'Free', options: [] })
    const c = store.list<Change>('changes', 'demo').find(x => x.name === 'Free')!
    const l = line('zz', { type: 'custom', title: 'Core drilling', price: 5000, cost: 3123, tradeId: '' })
    await call('owner', 'changes.save', { id: c.id, name: 'Free', note: '', feePct: 0, lines: [l], returns: [] })
    const seen = await call('sales', 'project.get', { id: 'o3' })
    expect(JSON.stringify(seen)).not.toContain('3123')
    await call('sales', 'changes.save', { id: c.id, name: 'Free', note: 'hi', feePct: 0, lines: [{ ...l, input: { ...(l.input as object), cost: 0 } }], returns: [] })
    expect(store.get<Change>('changes', c.id)!.lines[0].calc.unitCost).toBe(3123)
  })
  it('keeps a customer link to its own project', async () => {
    await fails(call(undefined, 'site.changeDecide', { ...sent, token: 'demohome', delta: 0 }), 'not_found')
    await fails(call(undefined, 'site.ticketReply', { token: 'demoproject', id: 't1', text: 'x' }), 'not_found')
    const foreign = store.list<Device>('devices', 'demo').find(d => d.orderId === 'o1')!
    await fails(call(undefined, 'site.ticket', { token: 'demoproject', deviceId: foreign.id, text: 'x' }), 'not_found')
    expect(await call(undefined, 'site.project', { token: 'demoquote' })).toBeNull()
  })
})

describe('service and engineering', () => {
  it('opens a covered request from the link and reopens it on a reply', async () => {
    const d = store.list<Device>('devices', 'demo').find(x => x.orderId === 'o1')!
    await call(undefined, 'site.ticket', { token: 'demohome', deviceId: d.id, text: 'No picture' })
    const [x] = (await call('workshop', 'tickets.list')).filter((y: any) => y.messages[0].text === 'No picture')
    expect(x).toMatchObject({ covered: true, status: 'open', customer: 'جود حداد' })
    await call('workshop', 'tickets.save', { id: x.id, status: 'done', userId: null, visitId: null })
    await call(undefined, 'site.ticketReply', { token: 'demohome', id: x.id, text: 'Again' })
    expect((await call('workshop', 'tickets.list')).find((y: any) => y.id === x.id).status).toBe('open')
  })
  it('finds a network that is too small, and notices edits after sign-off', async () => {
    const r = await call('sales', 'review.get', { quoteId: 'q3' })
    expect(r.result.checks.filter((c: any) => !c.ok).length).toBeGreaterThan(0)
    await fails(call('sales', 'review.sign', { quoteId: 'q3', note: '' }), 'forbidden')
    await call('manager', 'review.sign', { quoteId: 'q3', note: '' })
    expect((await call('sales', 'review.get', { quoteId: 'q3' })).review.current).toBe(true)
    await call('sales', 'quotes.save', { id: 'q3', n: 1, note: '', discount: { kind: 'pct', value: 0 }, lines: [line('a', item('camera'))] })
    expect((await call('sales', 'review.get', { quoteId: 'q3' })).review.current).toBe(false)
    expect((await call('sales', 'review.get', { quoteId: 'q1' })).review.current).toBe(true)
  })
})

describe('catalog and public site', () => {
  it('imports a list by model number without touching saved quotes', async () => {
    const before = store.get<Quote>('quotes', 'q1')
    const r = await call('manager', 'items.import', { supplierId: 'netline', tradeId: 'net', rows: [{ sku: 'w7', brand: '', name: '', cost: 15000, price: null }, { sku: 'NEW-1', brand: 'Packetry', name: 'Bridge', cost: 6500, price: null }, { sku: 'R1', brand: '', name: '', cost: 24800, price: 38000 }] })
    expect(r).toEqual({ added: 1, changed: 1 })
    expect(store.get<any>('items', 'ap')).toMatchObject({ cost: 15000, price: 21500, tracked: true })
    expect(store.list<any>('items', 'demo').find(i => i.sku === 'NEW-1').price).toBe(10000)
    expect(store.get<Quote>('quotes', 'q1')).toEqual(before)
  })
  it('prices packages on the server, hides prices when asked, and never lists suppliers or cost', async () => {
    const cat = await call(undefined, 'site.catalog', { slug: 'demo' })
    expect(JSON.stringify(cat)).not.toMatch(/cost|supplier|sku/i)
    const b = cat.bundles[0]
    expect((await call(undefined, 'site.estimate', { slug: 'demo', picks: [{ input: { type: 'bundle', bundleId: b.id }, qty: 2 }] })).total).toBe(b.price * 2)
    await fails(call(undefined, 'site.estimate', { slug: 'demo', picks: [{ input: { type: 'bundle', bundleId: 'bcore' }, qty: 1 }] }), 'invalid')
    const c = store.get<any>('companies', 'demo')
    store.put('companies', { ...c, settings: { ...c.settings, publicPrices: false } })
    expect(JSON.stringify(await call(undefined, 'site.catalog', { slug: 'demo' }))).not.toMatch(/"(price|monthly)":\d/)
  })
  it('gives a new company its trades', async () => {
    const { id } = await call('platform', 'platform.create', { name: { ar: 'x', en: '' }, slug: 'fresh', country: '', currency: 'USD', ownerName: 'O', ownerEmail: 'o@example.com', password: 'long-enough' })
    expect(store.list('trades', id)).toHaveLength(6)
  })
})
})
