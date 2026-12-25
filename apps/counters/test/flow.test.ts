import { AppError, MemoryStore, createApi, type Quote, type Store } from '@sys/core'
import { SqliteStore } from '@sys/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { methods } from '../src/system'
import { defaultInput } from '../src/system/engine'
import { readCatalog } from '../src/system/methods'
import { seedDemo } from '../src/system/seed'

describe.each([['memory', () => new MemoryStore()], ['sqlite', () => new SqliteStore(':memory:')]] as [string, () => Store][])('%s', (_, open) => {
const SIG = 'data:image/png;base64,AAAA'
let store: Store, call: (as: string | undefined, name: string, input?: unknown) => Promise<any>
const tokens: Record<string, string> = {}
beforeEach(async () => {
  const now = new Date(2026, 11, 23, 9)
  store = open()
  seedDemo(store, now)
  const api = createApi(methods, store, { demo: true, now: () => now })
  for (const role of ['owner', 'manager', 'sales', 'workshop', 'platform']) tokens[role] = (await api('auth.demo', { role })).session!
  call = async (as, name, input) => (await api(name, input, as && tokens[as])).data
})
const fails = (p: Promise<unknown>, code: string) => expect(p.catch((e: AppError) => e.code)).resolves.toBe(code)
const cat = () => readCatalog(store, 'demo')
const input = (over = {}) => ({ ...defaultInput(cat(), cat().templates[0].pieces)!, ...over })
const line = (over = {}) => ({ id: 'a', room: 'Kitchen', qty: 1, status: 'included', note: '', input: input(over) })
const save = (as: string, id: string, n: number, lines: unknown[], extra = {}) => call(as, 'quotes.save', { id, n, lines, note: '', discount: { kind: 'pct', value: 0 }, ...extra })

it('goes from a drawing to a signed order without showing cost, list or slab use', async () => {
  const other = cat().materials[1], alts = [{ materialId: other.id, colorId: other.colors[0].id }], listId = cat().lists[0].id
  const customer = (await call('sales', 'customers.list', {}))[0].id
  const { id } = await call('sales', 'quotes.create', { customerId: customer })
  await save('sales', id, 1, [line({ alts, listId })])
  const q: Quote = await call('sales', 'quotes.send', { id })
  const pub = await call(undefined, 'site.quote', { token: q.token })
  expect(JSON.stringify(pub)).not.toMatch(/unitCost|supplierId|breakdown|Cut list|% used/)
  expect(JSON.stringify(pub)).not.toContain(`"${listId}"`)
  expect(JSON.stringify(pub)).toContain('Or in')
  await call(undefined, 'site.decide', { token: q.token, n: 1, approve: true, name: 'N', reason: '', picked: [], signature: SIG })
  const { orderId } = await call('sales', 'quotes.get', { id })
  const seen = await call('workshop', 'orders.get', { id: orderId })
  expect(seen.order.lines[0].input.pieces).toHaveLength(1)
  expect(JSON.stringify(seen)).not.toContain('Or in')
  await call('workshop', 'orders.purchase', { id: orderId })
  expect((await call('workshop', 'orders.get', { id: orderId })).purchases.flatMap((p: any) => p.items)[0]).toMatchObject({ unit: 'slab' })
})
it('keeps the price of a saved quote when a stone changes, until repriced', async () => {
  const v = (await call('manager', 'quotes.get', { id: 'q3' })).quote.versions[0], lines = v.lines.map(({ calc: _, ...l }: any) => l)
  await call('manager', 'materials.adjust', { materialIds: cat().materials.map(m => m.id), pct: 20 })
  expect((await save('manager', 'q3', 1, lines)).versions[0].lines[0].calc.unitPrice).toBe(v.lines[0].calc.unitPrice)
  expect((await save('manager', 'q3', 1, lines, { reprice: true })).versions[0].lines[0].calc.unitPrice).toBeGreaterThan(v.lines[0].calc.unitPrice)
})
it('shows each role only the money it may see', async () => {
  const money = (c: any) => ({ cost: c.materials[0].groups[0].costPerM2, price: c.materials[0].groups[0].perM2 })
  expect(money(await call('owner', 'catalog.get')).cost).toBeGreaterThan(0)
  const sales = money(await call('sales', 'catalog.get')); expect(sales.cost).toBe(0); expect(sales.price).toBeGreaterThan(0)
  expect(money(await call('workshop', 'catalog.get'))).toEqual({ cost: 0, price: 0 })
  expect((await call('workshop', 'catalog.get')).lists).toEqual([])
  for (const name of ['site.catalog', 'site.looks']) {
    const c = await call(undefined, name, { slug: 'demo' })
    const numbers = JSON.stringify(c).match(/"(perM2|costPerM2|fabPerM2|fabCostPerM2|perM|costPerM|cut|cutCost|price|cost)":[1-9]/g)
    expect(numbers).toBeNull(); expect(c.lists).toEqual([])
  }
})
it('gives visitors the base price, whatever they send', async () => {
  const plain = await call(undefined, 'site.estimate', { slug: 'demo', input: input() })
  expect(plain.price).toBeGreaterThan(0); expect(plain).not.toHaveProperty('unitCost')
  expect((await call(undefined, 'site.estimate', { slug: 'demo', input: input({ listId: cat().lists[0].id }) })).price).toBe(plain.price)
  await fails(call(undefined, 'site.estimate', { slug: 'demo', input: { type: 'custom', title: 'x', price: 1, cost: 1 } }), 'invalid')
  const m = cat().materials[0]
  await call('owner', 'materials.save', { ...m, isPublic: false })
  expect((await call(undefined, 'site.catalog', { slug: 'demo' })).materials.map((x: any) => x.id)).not.toContain(m.id)
  expect((await call(undefined, 'site.estimate', { slug: 'demo', input: input({ materialId: m.id, colorId: m.colors[0].id }) })).problems).toHaveLength(1)
})
it('turns a visitor’s kitchen into a priced draft', async () => {
  await call(undefined, 'site.request', { slug: 'demo', name: 'Visitor', phone: '+1 555 0999', email: '', address: '', note: '', visit: null, windows: [{ room: 'Kitchen', qty: 1, input: input() }] })
  const found = (await call('owner', 'customers.list', {})).find((c: any) => c.name === 'Visitor')
  const { quotes } = await call('owner', 'customers.get', { id: found.id })
  expect(quotes).toHaveLength(1)
})
it('undoes stone changes newest first', async () => {
  const id = cat().materials[0].id, price = () => cat().materials.find(m => m.id === id)!.groups[0].perM2, start = price()
  await call('manager', 'materials.adjust', { materialIds: [id], pct: 10 })
  expect(price()).toBe(Math.round(start * 1.1))
  const [last] = await call('manager', 'prices.history', {})
  await call('manager', 'prices.undo', { id: last.id }); expect(price()).toBe(start)
  await fails(call('manager', 'prices.undo', { id: last.id }), 'undo_newer')
})
it('stores a slab photo and forgets it', async () => {
  const m = cat().materials[0], at = { materialId: m.id, colorId: m.colors[0].id }, data = 'data:image/jpeg;base64,AAAA'
  await call('manager', 'materials.photo', { ...at, data })
  expect(await call(undefined, 'site.photo', { slug: 'demo', ...at })).toBe(data)
  await call('manager', 'materials.save', cat().materials[0]); expect(cat().materials[0].colors[0].photo).toBe(true)
  await fails(call('manager', 'materials.photo', { ...at, data: 'data:image/svg+xml;base64,AAAA' }), 'invalid')
  await call('manager', 'materials.photo', { ...at, data: null })
  expect(await call(undefined, 'site.photo', { slug: 'demo', ...at })).toBeNull()
})
it('moves a customer from one price list to another', async () => {
  const [a, b] = cat().lists, id = a.customerIds[0]
  await call('manager', 'lists.save', { ...b, customerIds: [...b.customerIds, id] })
  expect(cat().lists.filter(l => l.customerIds.includes(id)).map(l => l.id)).toEqual([b.id])
})
it('refuses the wrong role and other companies', async () => {
  const m = cat().materials[0], shape = { name: { ar: 'ش', en: 'S' }, isPublic: false, pieces: cat().templates[0].pieces }
  for (const role of ['sales', 'workshop']) { await fails(call(role, 'materials.save', m), 'forbidden'); await fails(call(role, 'lists.save', cat().lists[0]), 'forbidden'); await fails(call(role, 'rates.save', cat().rates), 'forbidden') }
  await call('sales', 'templates.save', shape)
  await fails(call('sales', 'templates.save', { ...shape, isPublic: true }), 'forbidden')
  await fails(call('sales', 'templates.save', { ...shape, id: cat().templates[0].id }), 'forbidden')
  store.put('materials', { ...m, id: 'theirs', companyId: 'granada' })
  await fails(call('owner', 'materials.save', { ...m, id: 'theirs' }), 'not_found')
})
})
