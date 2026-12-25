import { AppError, MemoryStore, createApi, type Store } from '@sys/core'
import { SqliteStore } from '@sys/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { methods } from '../src/system'
import { seedDemo } from '../src/system/seed'

// Every flow runs on both storage adapters.
describe.each([['memory', () => new MemoryStore()], ['sqlite', () => new SqliteStore(':memory:')]] as [string, () => Store][])('%s', (_, open) => {
let now: Date, store: Store, call: (as: string | undefined, name: string, input?: unknown) => Promise<any>
const tokens: Record<string, string> = {}
beforeEach(async () => {
  now = new Date(2026, 11, 23, 9)
  store = open()
  store.atomic(() => seedDemo(store, now))
  const api = createApi(methods, store, { demo: true, now: () => now })
  for (const role of ['owner', 'manager', 'sales', 'workshop', 'platform']) tokens[role] = (await api('auth.demo', { role })).session!
  call = async (as, name, input) => (await api(name, input, as && tokens[as])).data
})
const fails = (p: Promise<unknown>, code: string) => expect(p.then(() => 'ok', (e: AppError) => e.code)).resolves.toBe(code)
const draft = async (id: string) => { const v = (await call('manager', 'plans.get', { id })).plan.versions.at(-1); return { id, n: v.n, facts: v.facts, choices: v.scenarios.map((x: any) => x.choice), recommendedId: v.recommendedId, stayYears: v.stayYears, message: v.message, video: v.video } }
const pick = { scenarioId: 'o1', name: 'N', understood: true, reason: '' }

describe('from plan to loan file', () => {
  it('sends, versions, records the choice and opens a file', async () => {
    const d = await draft('p3')
    const saved = await call('sales', 'plans.save', { ...d, message: 'hello' })
    const token = saved.token
    await fails(call(undefined, 'site.quote', { token }), 'not_found')
    await call('sales', 'plans.send', { id: 'p3' })
    expect((await call(undefined, 'site.quote', { token })).message).toBe('hello')
    // Editing after sending: the customer keeps seeing version 1 until version 2 is sent.
    await call('sales', 'plans.save', { ...d, message: 'second' })
    expect((await call(undefined, 'site.quote', { token })).message).toBe('hello')
    await fails(call('sales', 'plans.save', { ...d }), 'stale')
    await call('sales', 'plans.send', { id: 'p3' })
    await fails(call(undefined, 'site.decide', { token, n: 1, ...pick }), 'stale')
    await fails(call(undefined, 'site.decide', { token, n: 2, ...pick, understood: false }), 'need_consent')
    await fails(call(undefined, 'site.decide', { token, n: 2, ...pick, scenarioId: 'nope' }), 'not_found')
    await call(undefined, 'site.decide', { token, n: 2, ...pick })
    await fails(call(undefined, 'site.decide', { token, n: 2, ...pick }), 'locked')
    await fails(call('sales', 'plans.save', { ...d, n: 2 }), 'locked')
    const { fileId } = await call('sales', 'plans.get', { id: 'p3' })
    const { file } = await call('workshop', 'files.get', { id: fileId })
    expect(file.docs.map((x: any) => x.id)).toContain('contract')
    expect(file.docs.map((x: any) => x.id)).not.toContain('payoff')
    await call('workshop', 'files.doc', { id: fileId, docId: 'income', state: 'fix', note: 'page 2' })
    await call('workshop', 'files.update', { id: fileId, stage: 'documents', closing: '2027-03-01', note: 'private' })
    const pub = await call(undefined, 'site.quote', { token })
    expect(pub.file.docs.find((x: any) => x.state === 'fix').note).toBe('page 2')
    expect(JSON.stringify(pub)).not.toContain('private')
    expect((await call('sales', 'customers.get', { id: 'c3' })).customer.stage).toBe('won')
  })
  it('keeps saved rates when the rate sheet moves, until repriced or the option changes', async () => {
    const d = await draft('p3')
    await call('manager', 'rates.shift', { ids: ['fixed30', 'fixed20'], by: 0.5 })
    const rates = (p: any) => p.versions.at(-1).scenarios.map((x: any) => x.calc.ratePct)
    expect(rates(await call('sales', 'plans.save', { ...d, facts: { ...d.facts, price: d.facts.price + 100_000 } }))).toEqual([6.25, 5.95])
    expect(rates(await call('sales', 'plans.save', { ...d, choices: [d.choices[0], { ...d.choices[1], points: 1 }] }))).toEqual([6.25, 6.2])
    expect(rates(await call('sales', 'plans.save', { ...d, reprice: true }))).toEqual([6.75, 6.45])
    const [change] = await call('manager', 'rates.history')
    expect(change.after[1].ratePct - change.before[1].ratePct).toBeCloseTo(0.5)
  })
  it('stops expired, empty and impossible plans', async () => {
    const { id } = await call('sales', 'plans.create', { customerId: 'c12', goal: 'purchase' })
    await fails(call('sales', 'plans.send', { id }), 'empty')
    const d = await draft('p3')
    await call('sales', 'plans.save', { ...d, choices: [{ ...d.choices[0], down: 0 }] })
    await fails(call('sales', 'plans.send', { id: 'p3' }), 'has_problems')
    now = new Date(2027, 2, 1)
    await fails(call(undefined, 'site.decide', { token: 'demoquote', n: 1, ...pick }), 'expired')
  })
  it('starts the next plan from the last one', async () => {
    const { id } = await call('sales', 'plans.create', { customerId: 'c2', goal: 'refinance' })
    expect((await draft(id)).facts.debts).toHaveLength(2)
  })
})

describe('who can see and do what', () => {
  it('keeps officers to their own customers', async () => {
    const list = await call('sales', 'plans.list')
    expect(list.map((p: any) => p.id)).toContain('demoplan')
    expect(list.map((p: any) => p.id)).not.toContain('pc10')
    await fails(call('sales', 'plans.get', { id: 'pc10' }), 'not_found')
    await fails(call('sales', 'files.get', { id: 'f5' }), 'not_found')
    expect((await call('sales', 'files.list')).every((x: any) => ['c3', 'c4', 'c6', 'c7'].includes(x.customerId))).toBe(true)
    await call('manager', 'customers.save', { ...store.get<any>('customers', 'c10'), ownerId: 'sales1' })
    await call('sales', 'plans.get', { id: 'pc10' })
  })
  it('shows company income only with the costs permission', async () => {
    expect((await call('manager', 'plans.get', { id: 'p3' })).plan.versions[0].scenarios[0].calc.margin).toBeGreaterThan(0)
    const d = await draft('p3')
    const seen = [await call('sales', 'plans.get', { id: 'p3' }), await call('sales', 'plans.preview', { id: 'p3', facts: d.facts, choices: d.choices }), await call('sales', 'plans.save', d), await call('sales', 'lending.get'), await call('workshop', 'files.get', { id: 'f4' }), await call('workshop', 'lending.get')]
    for (const x of seen) expect(JSON.stringify(x)).not.toMatch(/"margin(Pct)?":[1-9]|"margin(Pct)?":0\.\d/)
  })
  it('never shows the borrower company income, their own ratios or staff warnings', async () => {
    const input = { goal: 'purchase', price: 30_000_000, down: 6_000_000, income: 100_000, cashOut: 0, balance: 0, ratePct: 0, payment: 0 }
    const seen = [await call(undefined, 'site.quote', { token: 'demoquote' }), await call(undefined, 'site.whatif', { token: 'demoquote', scenarioId: 'o1', biweekly: true, extraMonthly: 0, onceAmount: 0, onceMonth: 12 }), await call(undefined, 'site.compare', { slug: 'demo', input }), await call(undefined, 'site.loans', { slug: 'demo' })]
    for (const x of seen) expect(JSON.stringify(x)).not.toMatch(/margin|housingPct|debtPct|warnings|"income"|feeDiscount/)
  })
  it('limits the fee discount per person', async () => {
    const d = await draft('p3')
    const cut = (feeDiscountPct: number) => ({ ...d, choices: d.choices.map((c: any) => ({ ...c, feeDiscountPct })) })
    await call('sales', 'plans.save', cut(20))
    await fails(call('sales', 'plans.save', cut(21)), 'discount')
  })
  it('refuses the wrong role, other companies and signed-out visitors', async () => {
    await fails(call(undefined, 'plans.list'), 'login')
    await fails(call('sales', 'loans.save', {}), 'forbidden')
    await fails(call('sales', 'insights.get', { from: '2026-01-01', to: '2026-12-31' }), 'forbidden')
    await fails(call('workshop', 'plans.list'), 'forbidden')
    await fails(call('owner', 'quotes.list'), 'not_found')
    store.put('plans', { ...store.get<any>('plans', 'p3'), id: 'other', companyId: 'amal' })
    await fails(call('owner', 'plans.get', { id: 'other' }), 'not_found')
  })
})

describe('public site', () => {
  const input = { goal: 'purchase', price: 30_000_000, down: 6_000_000, income: 900_000, cashOut: 0, balance: 0, ratePct: 0, payment: 0, productIds: ['fixed30', 'equity'] }
  const ask = { slug: 'demo', name: 'Zed', phone: '+1 555 0199', email: '', address: '', note: '', visit: null, windows: [{ room: '', qty: 1, input }] }
  it('turns a request into a customer with a draft plan', async () => {
    const [slot] = await call(undefined, 'site.slots', { slug: 'demo', date: '2026-12-28' })
    await call(undefined, 'site.request', { ...ask, visit: `2026-12-28T${slot}` })
    const plan = (await call('manager', 'plans.list')).find((p: any) => p.customer === 'Zed')
    expect(plan).toMatchObject({ options: 1, state: 'draft', loan: 24_000_000 })
    expect((await call('manager', 'visits.list', { from: '2026-12-28', to: '2026-12-28' })).some((v: any) => v.customer === 'Zed')).toBe(true)
  })
  it('keeps rates private when asked to', async () => {
    const c = store.get<any>('companies', 'demo')
    store.put('companies', { ...c, settings: { ...c.settings, publicPrices: false } })
    const { productIds: _, ...numbers } = input
    expect(await call(undefined, 'site.compare', { slug: 'demo', input: numbers })).toBeNull()
    expect(await call(undefined, 'site.afford', { slug: 'demo', income: 900_000, debts: 0, down: 0, productId: 'fixed30' })).toBeNull()
    expect((await call(undefined, 'site.loans', { slug: 'demo' })).products.every((p: any) => p.ratePct === null)).toBe(true)
  })
  it('answers a what-if without changing the plan', async () => {
    const before = JSON.stringify(store.get('plans', 'demoplan'))
    const base = (await call(undefined, 'site.quote', { token: 'demoquote' })).scenarios[0].calc
    const more = await call(undefined, 'site.whatif', { token: 'demoquote', scenarioId: 'o1', biweekly: false, extraMonthly: 50_000, onceAmount: 0, onceMonth: 12 })
    expect(more.payoffMonth).toBeLessThan(base.payoffMonth)
    expect(JSON.parse(before).versions[0].scenarios).toEqual(store.get<any>('plans', 'demoplan').versions[0].scenarios)
  })
})

describe('overview', () => {
  it('finds past customers a lower rate could help', async () => {
    const all = await call('manager', 'reviews.list')
    expect(all.map((r: any) => r.fileId).sort()).toEqual(['f7', 'f8'])
    expect(all.every((r: any) => r.saving > 0 && r.today < r.was)).toBe(true)
    expect((await call('sales', 'reviews.list')).map((r: any) => r.fileId)).toEqual(['f7'])
  })
  it('adds up the period', async () => {
    const r = await call('owner', 'insights.get', { from: '2026-06-01', to: '2026-12-31' })
    expect(r.files).toBe(4)
    expect(r.volume).toBe(r.products.reduce((n: number, p: any) => n + p.total, 0))
    expect(r.income).toBeGreaterThan(0)
    expect(r.officers.reduce((n: number, o: any) => n + o.sent, 0)).toBe(r.sent)
  })
})
})
