import { AppError, MemoryStore, createApi, type Quote, type Store } from '@sys/core'
import { SqliteStore } from '@sys/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { methods } from '../src/system'
import type { Dealer, Pricing } from '../src/system/catalog'
import { defaultDesign, priceLine } from '../src/system/engine'
import { readCatalog, type SavedDesign } from '../src/system/methods'
import { seedDemo } from '../src/system/seed'

// Every flow runs on both storage adapters.
describe.each([['memory', () => new MemoryStore()], ['sqlite', () => new SqliteStore(':memory:')]] as [string, () => Store][])('%s', (_, open) => {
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
const fails = (p: Promise<unknown>, code: string) => expect(p.catch((e: AppError) => e.code)).resolves.toBe(code)
const cabin = () => defaultDesign(readCatalog(store, 'demo'), 'cabin', 'coast')
const ask = (more = {}) => ({ slug: 'demo', dealer: '', name: 'Nour', phone: '+1 555 0199', email: '', address: '', note: '', visit: null, design: null, title: 'بيت', qty: 1, input: cabin(), ...more })
const setPricing = (p: Partial<Pricing>) => store.put<Pricing>('pricing', { ...store.get<Pricing>('pricing', 'demo')!, ...p })

describe('what visitors can see', () => {
  it('shows no price, cost, supplier or markup in the public catalog', async () => {
    setPricing({ markupPct: 17, surcharge: { name: { ar: 'وقود', en: 'Fuel' }, pct: 3 } })
    const text = JSON.stringify(await call(undefined, 'site.catalog', { slug: 'demo' }))
    const money = [...text.matchAll(/"(price|cost|rate|perM|perM2|costPerM|costPerM2|costPct|door|doorCost|delivery|deliveryCost|markupPct|yearlyPct|pct)":(-?[\d.]+)/g)].filter(m => Number(m[2]) !== 0)
    expect(money).toEqual([])
    expect([...text.matchAll(/"supplierId":"([^"]*)"/g)].every(m => m[1] === '')).toBe(true)
    expect(text).not.toContain('Fuel')
  })
  it('shows the price as the shop chose: exact, a range or nothing', async () => {
    const real = priceLine(readCatalog(store, 'demo'), cabin()).unitPrice, look = () => call(undefined, 'site.estimate', { slug: 'demo', input: cabin() })
    expect((await look()).shown).toMatchObject({ kind: 'exact', price: real })
    setPricing({ show: 'range', rangePct: 10 })
    const range = await look()
    expect(range.shown.kind).toBe('range')
    expect(range.shown.price).toBeLessThan(real)
    expect(range.shown.high).toBeGreaterThan(real)
    expect(JSON.stringify([range, await call(undefined, 'site.shop', { slug: 'demo', dealer: '' })])).not.toContain(String(real))
    const company = store.get<any>('companies', 'demo')
    store.put('companies', { ...company, settings: { ...company.settings, publicPrices: false } })
    expect((await look()).shown).toEqual({ kind: 'hidden', price: 0, high: 0, rent: [] })
  })
  it('keeps costs from sellers too', async () => {
    const cat = await call('sales', 'catalog.get')
    expect(cat.models.every((m: any) => m.costPct === 0)).toBe(true)
    expect(cat.items.every((i: any) => i.cost === 0)).toBe(true)
    expect((await call('owner', 'catalog.get')).items.some((i: any) => i.cost > 0)).toBe(true)
  })
  it('does not offer a model that is hidden or switched off', async () => {
    const cabinModel = store.get<any>('models', 'cabin')
    for (const off of [{ isPublic: false }, { active: false }]) {
      store.put('models', { ...cabinModel, ...off })
      await fails(call(undefined, 'site.estimate', { slug: 'demo', input: cabin() }), 'not_found')
      await fails(call(undefined, 'site.request', ask()), 'invalid')
    }
  })
})

describe('saved designs', () => {
  it('adds a version with the key and makes a copy without it', async () => {
    const base = { slug: 'demo', dealer: '', name: 'a' }
    const one = await call(undefined, 'site.save', { ...base, key: '', input: cabin() })
    const two = await call(undefined, 'site.save', { ...base, id: one.id, key: one.key, input: { ...cabin(), length: 9000 } })
    expect(two.id).toBe(one.id)
    const copy = await call(undefined, 'site.save', { ...base, id: one.id, key: 'guess', input: cabin() })
    expect(copy.id).not.toBe(one.id)
    const open = await call(undefined, 'site.design', { slug: 'demo', id: one.id })
    expect(open.input.length).toBe(9000)
    expect(JSON.stringify(open)).not.toContain(one.key)
    expect(store.get<SavedDesign>('designs', one.id)!.versions).toHaveLength(2)
    await fails(call(undefined, 'site.design', { slug: 'rif', id: one.id }), 'not_found')
  })
  it('turns a design into a quote', async () => {
    const { id } = await call('sales', 'designs.save', { name: 'x', input: cabin() })
    const { id: quoteId } = await call('sales', 'designs.quote', { id, customerId: 'c1' })
    const { quote } = await call('sales', 'quotes.get', { id: quoteId })
    expect(quote.versions[0].lines[0].calc.unitPrice).toBe(priceLine(readCatalog(store, 'demo'), cabin()).unitPrice)
    expect(store.get<SavedDesign>('designs', id)).toMatchObject({ customerId: 'c1', quoteId })
  })
})

describe('a request from the site', () => {
  it('becomes a lead with a draft quote priced by the server', async () => {
    const design = await call(undefined, 'site.save', { slug: 'demo', dealer: '', key: '', name: '', input: cabin() })
    await call(undefined, 'site.request', ask({ design, qty: 2 }))
    const lead = (await call('owner', 'customers.list')).find((c: any) => c.name === 'Nour')
    expect(lead).toMatchObject({ source: 'website', ownerId: null, stage: 'lead' })
    const saved = store.get<SavedDesign>('designs', design.id)!, quote = store.get<Quote>('quotes', saved.quoteId!)!
    expect(saved.customerId).toBe(lead.id)
    expect(quote.versions[0].lines[0]).toMatchObject({ qty: 2, calc: { unitPrice: priceLine(readCatalog(store, 'demo'), cabin()).unitPrice } })
  })
  it('turns away a design that cannot be made and a visit that is taken', async () => {
    await fails(call(undefined, 'site.request', ask({ input: { ...cabin(), openings: [] } })), 'design_problems')
    await fails(call(undefined, 'site.request', ask({ visit: '2026-12-24T03:00' })), 'slot_gone')
    expect((await call('owner', 'customers.list')).some((c: any) => c.name === 'Nour')).toBe(false)
  })
  it('refuses a price sent by the visitor', async () => {
    await fails(call(undefined, 'site.request', ask({ input: { type: 'custom', title: 'x', price: 1, cost: 0 } })), 'invalid')
  })
})

describe('dealers', () => {
  it('gets the leads of its own link and nobody else sees them but the office', async () => {
    await call(undefined, 'site.request', ask({ dealer: 'mina' }))
    const lead = (await call('owner', 'customers.list')).find((c: any) => c.name === 'Nour')
    expect(lead).toMatchObject({ source: 'dealer', ownerId: 'dealer1' })
    expect((await call('sales', 'customers.list')).some((c: any) => c.id === lead.id)).toBe(false)
    await fails(call(undefined, 'site.shop', { slug: 'demo', dealer: 'nobody' }), 'not_found')
  })
  it('is set up by an owner, on a salesperson’s account, once', async () => {
    const mina = store.get<Dealer>('dealers', 'mina')!, { id: _, companyId: __, ...copy } = mina
    await fails(call('manager', 'dealers.save', mina), 'forbidden')
    await fails(call('owner', 'dealers.save', { ...mina, userId: 'manager' }), 'dealer_role')
    await fails(call('owner', 'dealers.save', { ...copy, code: 'other' }), 'dealer_user')
    await fails(call('owner', 'dealers.save', { ...copy, userId: 'sales1' }), 'slug_taken')
    await fails(call('owner', 'dealers.save', { ...copy, code: 'direct', userId: 'sales1' }), 'invalid')
    await fails(call('sales', 'dealers.list'), 'forbidden')
  })
})

describe('the catalog', () => {
  it('changes prices without touching saved quotes', async () => {
    const before = store.get<Quote>('quotes', 'q1')!, base = priceLine(readCatalog(store, 'demo'), cabin()).unitPrice
    await call('manager', 'models.adjust', { modelIds: ['cabin', 'family'], pct: 10 })
    expect(priceLine(readCatalog(store, 'demo'), cabin()).unitPrice).toBeGreaterThan(base)
    expect(store.get<Quote>('quotes', 'q1')).toEqual(before)
    await fails(call('sales', 'models.adjust', { modelIds: ['cabin'], pct: 10 }), 'forbidden')
  })
  it('refuses a size table that does not match its sizes', async () => {
    const m = store.get<any>('models', 'cabin')
    await fails(call('manager', 'models.save', { ...m, table: { ...m.table, prices: m.table.prices.slice(1) } }), 'invalid')
    await fails(call('manager', 'models.save', { ...m, table: { ...m.table, lengths: [...m.table.lengths].reverse() } }), 'invalid')
  })
})
})
