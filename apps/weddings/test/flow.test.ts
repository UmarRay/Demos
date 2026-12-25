import { AppError, MemoryStore, createApi, type Quote, type Store } from '@sys/core'
import { SqliteStore } from '@sys/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { methods } from '../src/system'
import type { Buy, Rental, WeddingEvent } from '../src/system/catalog'
import { designInput } from '../src/system/engine'
import { seedDemo } from '../src/system/seed'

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
const design = (designId: string, qty = 1, status = 'included') => ({ id: designId, room: 'r', qty, status, note: '', input: designInput(designId) })
const rental = (rentalId: string, qty: number) => ({ id: rentalId, room: 'r', qty, status: 'included', note: '', input: { type: 'rental', rentalId, adjust: 0 } })
const save = (as: string, id: string, n: number, lines: unknown[], extra = {}) => call(as, 'quotes.save', { id, n, lines, note: '', discount: { kind: 'pct', value: 0 }, ...extra })
const event = (quoteId: string, more: Partial<WeddingEvent> = {}) => ({
  quoteId, kind: 'wedding', date: '2027-05-20', time: '19:00', venue: 'V', guests: 100, style: '', palette: [], images: [], timeline: [], tasks: [],
  later: [{ name: { ar: '', en: 'rest' }, pct: 100, days: 10 }], ...more,
})
/** A new quote with an event, sent, and approved unless asked not to. */
async function job(lines: unknown[], more: Partial<WeddingEvent> = {}, approve = true) {
  const { id } = await call('sales', 'quotes.create', { customerId: 'c10' })
  await save('sales', id, 1, lines)
  await call('sales', 'events.save', event(id, more))
  const { token } = await call('sales', 'quotes.send', { id })
  if (approve) await call(undefined, 'site.decide', { token, n: 1, approve: true, name: 'N', reason: '', picked: [], signature: SIG })
  const { orderId } = await call('sales', 'quotes.get', { id })
  return { id, token, orderId }
}
const texts = async (id: string) => (await call('sales', 'events.get', { quoteId: id })).warnings.map((w: any) => w.kind)

describe('event and order', () => {
  it('is due on the event day, moves with it, and keeps signed payment terms', async () => {
    const { id, orderId } = await job([design('bridal')])
    expect((await call('owner', 'orders.get', { id: orderId })).order.due).toBe('2027-05-20')
    await call('sales', 'events.save', event(id, { date: '2027-06-03', later: [] }))
    expect((await call('owner', 'orders.get', { id: orderId })).order.due).toBe('2027-06-03')
    expect(store.get<WeddingEvent>('events', id)!.later).toHaveLength(1)
  })
  it('pays the plan step by step on the customer page', async () => {
    const { token } = await job([design('bridal')])
    let v = await call(undefined, 'site.event', { token })
    expect(v.canPay).toBe(false)
    await call(undefined, 'site.payDemo', { token })
    v = await call(undefined, 'site.event', { token })
    expect(v.plan.map((p: any) => p.paid === p.amount)).toEqual([true, false])
    await call(undefined, 'site.payNext', { token })
    await fails(call(undefined, 'site.payNext', { token }), 'exists')
    const pub = await call(undefined, 'site.quote', { token })
    expect(pub.order.paid).toBe(pub.order.total)
  })
  it('dates standard tasks from the event and lets the workshop tick them', async () => {
    const { event: e } = await call('workshop', 'events.get', { quoteId: store.list<Quote>('quotes', 'demo').find(q => q.customerId === 'c2')!.id })
    const task = e.tasks.find((t: any) => t.text === 'طلب الورد من الموردين')
    expect(task.due).toBe('2026-12-25') // ten days before 4 January
    await call('workshop', 'events.task', { quoteId: e.id, taskId: task.id, done: true })
    expect(store.get<WeddingEvent>('events', e.id)!.tasks.find(t => t.id === task.id)!.done).toBe(true)
  })
})

describe('rentals', () => {
  it('counts what is out from the day before to the day after', async () => {
    await job([rental('stand', 20)])
    const free = async (date: string) => { const r = (await call('workshop', 'rentals.board', { date })).find((x: any) => x.id === 'stand'); return r.stock - r.booked }
    // Out 19 to 21 May, so an event on the 22nd still meets it on the 21st and one on the 23rd does not.
    expect([await free('2027-05-17'), await free('2027-05-18'), await free('2027-05-22'), await free('2027-05-23')]).toEqual([24, 4, 4, 24])
    const second = await job([rental('stand', 5)], { date: '2027-05-21' }, false)
    expect(await texts(second.id)).toContain('stock')
  })
  it('takes the busiest day, not the sum of events that never meet', async () => {
    await job([rental('stand', 15)], { date: '2027-05-18' })
    await job([rental('stand', 15)], { date: '2027-05-22' })
    expect((await call('sales', 'rentals.board', { date: '2027-05-20' })).find((x: any) => x.id === 'stand').booked).toBe(15)
  })
  it('warns about an open quote for the same pieces', async () => {
    await job([rental('stand', 20)], {}, false)
    const { id } = await job([rental('stand', 10)], {}, false)
    expect(await texts(id)).toEqual(['stock'])
  })
  it('closes a return once and takes broken pieces out of stock', async () => {
    const { id } = await job([rental('stand', 5)])
    await fails(call('workshop', 'rentals.return', { quoteId: id, broken: [{ rentalId: 'stand', qty: 6 }] }), 'invalid')
    await call('workshop', 'rentals.return', { quoteId: id, broken: [{ rentalId: 'stand', qty: 2 }] })
    expect(store.get<Rental>('rentals', 'stand')!.stock).toBe(22)
    await fails(call('workshop', 'rentals.return', { quoteId: id, broken: [] }), 'exists')
  })
  it('warns about a full day and flowers out of season', async () => {
    const lines = [{ ...design('bridal'), input: { ...designInput('bridal'), recipe: [{ id: 'peony', qty: 5 }] } }]
    for (let n = 0; n < 2; n++) await job([design('bout')], { date: '2027-09-10' })
    expect(await texts((await job(lines, { date: '2027-09-10' }, false)).id)).toEqual(['day', 'season'])
    expect(await call(undefined, 'site.date', { slug: 'demo', date: '2027-09-10' })).toEqual({ state: 'full' })
  })
})

describe('buying', () => {
  const range = { from: '2027-05-01', to: '2027-05-31' }
  const ivory = async () => (await call('owner', 'buy.needs', range)).flatMap((g: any) => g.items).find((n: any) => n.ref === 'ivory')
  it('adds up events, waste and whole bunches, and buys each need once', async () => {
    const a = await job([design('bridal', 2)]), b = await job([design('low', 3)], { date: '2027-05-25' })
    // 2 × 12 and 3 × 7 ivory roses, 10% waste, bunches of 25
    expect(await ivory()).toMatchObject({ need: 49.5, packs: 2, est: 50 * 90, by: { [a.orderId]: 26.4, [b.orderId]: 23.1 } })
    await call('workshop', 'buy.create', range)
    await fails(call('workshop', 'buy.create', range), 'empty')
    await job([design('bridal')], { date: '2027-05-26' })
    expect(await ivory()).toMatchObject({ need: 13.2, packs: 1 })
  })
  it('gives a deleted draft back to the list and keeps a placed order', async () => {
    await job([design('bridal')])
    await call('workshop', 'buy.create', range)
    const [first, ...rest]: Buy[] = await call('workshop', 'buy.list').then((l: Buy[]) => l.filter(b => b.status === 'draft'))
    for (const b of [first, ...rest]) await call('workshop', 'buy.delete', { id: b.id })
    expect((await ivory()).packs).toBe(1)
    await call('workshop', 'buy.create', range)
    const [again] = (await call('workshop', 'buy.list')).filter((b: Buy) => b.status === 'draft')
    await call('workshop', 'buy.update', { id: again.id, status: 'ordered', items: [] })
    await fails(call('workshop', 'buy.delete', { id: again.id }), 'locked')
  })
  it('puts each order’s share of the invoice into its profit', async () => {
    const a = await job([design('redbox', 2)]), b = await job([design('redbox', 6)])
    await call('owner', 'buy.create', range)
    const buys: Buy[] = (await call('owner', 'buy.list')).filter((x: Buy) => x.status === 'draft')
    const of = async (id: string) => (await call('owner', 'profit.list')).find((x: any) => x.id === id)
    const before = await of(a.orderId)
    expect(before).toMatchObject({ known: 0, profit: before.planned })
    const roses = buys.find(x => x.items.some(i => i.ref === 'burgundy'))!
    await call('owner', 'buy.update', { id: roses.id, status: 'received', items: [{ ref: 'burgundy', packs: 8, paid: 40000 }] })
    const after = await of(a.orderId)
    // Planned: 2 × 20 × 121 = 4840. Real: a quarter of the invoice.
    expect(before.profit - after.profit).toBe(10000 - 4840)
    expect((await of(b.orderId)).known).toBe(1)
  })
})

describe('who sees what', () => {
  it('hides costs and multipliers from sellers and the workshop', async () => {
    const c = await call('sales', 'catalog.get')
    expect(c.ingredients.every((g: any) => g.cost === 0) && c.designs.every((d: any) => d.times === 0) && c.rentals.every((r: any) => r.cost === 0)).toBe(true)
    expect(c.rules.times).toEqual({ flower: 0, green: 0, supply: 0 })
    await fails(call('sales', 'profit.list'), 'forbidden')
    await fails(call('sales', 'buy.list'), 'forbidden')
    expect((await call('workshop', 'buy.list')).every((b: Buy) => b.items.every(i => i.est === 0 && i.paid === null))).toBe(true)
    expect((await call('workshop', 'buy.needs', { from: '2026-12-23', to: '2027-02-01' })).every((g: any) => g.items.every((i: any) => i.est === 0))).toBe(true)
    expect((await call('workshop', 'events.list', { from: '2026-01-01', to: '2027-12-31' })).events.every((e: any) => e.total === null && e.orderId)).toBe(true)
  })
  it('does not let the workshop change a paid amount', async () => {
    const b: Buy = store.list<Buy>('buys', 'demo')[0]
    await call('workshop', 'buy.update', { id: b.id, status: 'received', items: b.items.map(i => ({ ref: i.ref, packs: i.packs, paid: null })) })
    expect(store.get<Buy>('buys', b.id)!.items).toEqual(b.items)
  })
  it('keeps sellers to their own events', async () => {
    const other = store.list<Quote>('quotes', 'demo').find(q => q.ownerId === 'sales2')!
    await fails(call('sales', 'events.get', { quoteId: other.id }), 'not_found')
    await fails(call('sales', 'events.save', event(other.id)), 'not_found')
  })
  it('gives customers no stem counts, price changes or staff notes', async () => {
    await call('sales', 'events.save', { ...event('q1'), timeline: [{ id: 'a', time: '10:00', what: 'Secret van', who: 'X', shared: false }, { id: 'b', time: '12:00', what: 'Bouquets', who: 'X', shared: true }] })
    const pub = await call(undefined, 'site.quote', { token: 'demoquote' })
    expect(JSON.stringify(pub)).not.toMatch(/recipe|adjust|breakdown|unitCost|الوصفة/)
    const e = await call(undefined, 'site.event', { token: 'demoquote' })
    expect(e.event.timeline).toEqual([{ time: '12:00', what: 'Bouquets' }])
    expect(e.event.tasks).toBeUndefined()
    const cat = await call(undefined, 'site.catalog', { slug: 'demo' })
    expect(JSON.stringify(cat)).not.toMatch(/cost|times|supplierId|stock/)
    expect(cat.designs.every((d: any) => d.recipe.every((r: any) => r.qty === 1))).toBe(true)
  })
})

describe('public site', () => {
  const who = { slug: 'demo', name: 'Zed', phone: '+1 555 0199', email: '' }
  const ask = { ...who, kind: 'wedding', date: '2027-06-01', guests: 90, venue: 'Garden', style: 'soft', palette: ['#ffffff'], images: [], visit: null, items: [{ qty: 9, input: { type: 'design', designId: 'low', size: 'regular' } }] }
  it('turns an inquiry into a customer, an event and a priced draft', async () => {
    await call(undefined, 'site.inquire', ask)
    const lead = (await call('manager', 'customers.list')).find((c: any) => c.name === 'Zed')
    const q = (await call('manager', 'quotes.list')).find((x: any) => x.customerId === lead.id)
    const { total } = await call(undefined, 'site.estimate', { slug: 'demo', items: ask.items })
    expect(q.total).toBe(Math.round(total * 1.1))
    expect(store.get<WeddingEvent>('events', q.id)).toMatchObject({ date: '2027-06-01', guests: 90, venue: 'Garden' })
  })
  it('takes no price, recipe or hidden piece from a visitor', async () => {
    await fails(call(undefined, 'site.inquire', { ...ask, items: [{ qty: 1, input: { type: 'custom', title: 'x', price: 1, cost: 0 } }] }), 'invalid')
    const cheap = [{ qty: 9, input: { ...ask.items[0].input, adjust: -90, recipe: [{ id: 'gyp', qty: 1 }] } }]
    expect(await call(undefined, 'site.estimate', { slug: 'demo', items: cheap })).toEqual(await call(undefined, 'site.estimate', { slug: 'demo', items: ask.items }))
    store.put('designs', { ...store.get<any>('designs', 'low'), isPublic: false })
    await fails(call(undefined, 'site.inquire', ask), 'invalid')
    expect((await call(undefined, 'site.catalog', { slug: 'demo' })).designs.find((d: any) => d.id === 'low')).toMatchObject({ name: { ar: '', en: '' }, price: null })
  })
  it('hides prices when the shop asks to', async () => {
    const c = store.get<any>('companies', 'demo')
    store.put('companies', { ...c, settings: { ...c.settings, publicPrices: false } })
    expect((await call(undefined, 'site.estimate', { slug: 'demo', items: ask.items })).total).toBeNull()
    expect(JSON.stringify(await call(undefined, 'site.catalog', { slug: 'demo' }))).not.toMatch(/"price":[1-9]/)
  })
  it('sells shop pieces through a link that is ready to approve', async () => {
    const buy = { ...who, date: '2026-12-26', address: 'Street 1', note: '', items: [{ qty: 2, input: { type: 'design', designId: 'daybox', size: 'regular' } }] }
    await fails(call(undefined, 'site.shop', { ...buy, date: '2026-12-24' }), 'invalid')
    await fails(call(undefined, 'site.shop', { ...buy, items: [{ qty: 1, input: { type: 'design', designId: 'bridal', size: 'regular' } }] }), 'invalid')
    const { token } = await call(undefined, 'site.shop', buy)
    await call(undefined, 'site.decide', { token, n: 1, approve: true, name: 'Zed', reason: '', picked: [], signature: SIG })
    await call(undefined, 'site.payDemo', { token })
    const pub = await call(undefined, 'site.quote', { token })
    expect(pub.order).toMatchObject({ due: '2026-12-26', paid: pub.order.total })
  })
})
})
