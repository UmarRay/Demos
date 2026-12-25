import { MemoryStore } from '@sys/core'
import { describe, expect, it } from 'vitest'
import { DEFAULT_RULES, affordable, baseline, blendedRate, calculate, costAt, levelPayment, newChoice, newFacts, payDown, rentOrOwn, schedule, yearlyCost } from '../src/system/engine'
import { readCatalog } from '../src/system/methods'
import type { Choice, Facts, FeeTemplate } from '../src/system/model'
import { seedDemo } from '../src/system/seed'

const store = new MemoryStore()
seedDemo(store, new Date(2026, 11, 23, 9))
const cat = readCatalog(store, 'demo')
const product = (id: string) => cat.products.find(p => p.id === id)!
const buyFees = cat.fees.find(x => x.id === 'buy')!, refiFees = cat.fees.find(x => x.id === 'refi')!
const none: FeeTemplate = { ...buyFees, items: [] }
const total = (rows: { interest: number }[]) => rows.reduce((n, r) => n + r.interest, 0)
const run = (facts: Facts, id: string, c: Partial<Choice> = {}, fees = none, second = '') =>
  calculate(facts, { ...newChoice('x', product(id), fees, 0), ...c, secondId: second }, { product: product(id), fees, second: second ? product(second) : null }, DEFAULT_RULES)
const buy = newFacts('purchase', 40_000_000, DEFAULT_RULES)
const refi = (more: Partial<Facts> = {}): Facts => ({ ...newFacts('refinance', 40_000_000, DEFAULT_RULES), current: { balance: 24_000_000, ratePct: 8, payment: 200_000 }, ...more })

describe('payments', () => {
  it('matches the textbook figures', () => {
    expect(levelPayment(20_000_000, 6, 360)).toBe(119_910)
    expect(levelPayment(20_000_000, 0, 200)).toBe(100_000)
    expect(blendedRate([{ amount: 100_000, ratePct: 5 }, { amount: 40_000, ratePct: 6 }])).toBeCloseTo(5.286, 3)
  })
  it.each([[6, 360, 0, 0], [5.6, 360, 0, 84], [8.25, 300, 120, 0], [0, 120, 0, 0]])('clears the loan to the last cent (%d%%, %d months)', (ratePct, months, interestOnly, fixedMonths) => {
    const rows = schedule({ amount: 20_000_000, ratePct, months, interestOnly, fixedMonths, laterRatePct: 7.75 })
    expect(rows).toHaveLength(months)
    expect(rows.at(-1)!.balance).toBe(0)
    expect(rows.reduce((n, r) => n + r.principal, 0)).toBe(20_000_000)
    expect(rows.every(r => r.paid === r.interest + r.principal && r.principal >= 0)).toBe(true)
    // The last payment only tidies up rounding.
    expect(Math.abs(rows.at(-1)!.due - rows.at(-2)!.due)).toBeLessThan(400)
  })
  it('ends sooner and costs less with extra payments', () => {
    const terms = { amount: 20_000_000, ratePct: 6, months: 360 }
    const plain = schedule(terms), biweekly = schedule(terms, { biweekly: true }), extra = schedule(terms, { monthly: 20_000 }), once = schedule(terms, { onceAmount: 1_000_000, onceMonth: 12 })
    expect(Math.round(biweekly.length / 12)).toBe(25)
    for (const r of [biweekly, extra, once]) { expect(r.length).toBeLessThan(360); expect(total(r)).toBeLessThan(total(plain)); expect(r.at(-1)!.balance).toBe(0) }
    expect(once[11].paid - once[11].due).toBe(1_000_000)
  })
  it('stops a debt that never ends', () => {
    expect(payDown(100_000, 24, 2_000)).toHaveLength(480)
    expect(payDown(100_000, 12, 10_000).at(-1)!.balance).toBe(0)
  })
  it('finds the yearly cost of the money received', () => {
    const pay = schedule({ amount: 20_000_000, ratePct: 6, months: 360 }).map(r => r.paid)
    expect(yearlyCost(20_000_000, pay)).toBeCloseTo(6, 2)
    expect(yearlyCost(19_600_000, pay)).toBeCloseTo(6.19, 2)
  })
})

describe('a purchase', () => {
  it('adds up what is needed at closing', () => {
    const c = run(buy, 'fixed30', { down: 8_000_000, points: 1 }, buyFees)
    expect(c.loan).toBe(32_000_000)
    expect(c.ltvPct).toBe(80)
    expect(c.monthly.insurance).toBe(0)
    expect(c.fees.reduce((n, f) => n + f.amount, 0)).toBe(c.closing + c.prepaid)
    expect(c.cashToClose).toBe(8_000_000 + c.closing + c.prepaid)
    expect(c.ratePct).toBe(6)
    expect(c.aprPct).toBeGreaterThan(6)
    expect(c.housing).toBe(c.monthly.loan + c.monthly.tax + c.monthly.home)
  })
  it('charges mortgage insurance above 80% and drops it at 78%', () => {
    const c = run(buy, 'fixed30', { down: 4_000_000 })
    expect(c.monthly.insurance).toBe(18_000)
    const i = c.years.findIndex(y => y.balance <= 31_200_000)
    expect(c.years[i + 1].insurance).toBe(c.years.at(-1)!.insurance)
    expect(c.years[i].insurance).toBeGreaterThan(c.years[i - 1].insurance)
  })
  it('puts financed fees inside the loan, including fees that depend on it', () => {
    const c = run(buy, 'fixed30', { down: 8_000_000, points: 2, financeFees: true }, buyFees)
    expect(c.loan).toBe(32_000_000 + c.closing)
    expect(c.cashToClose).toBe(8_000_000 + c.prepaid)
  })
  it('lowers the first years with a buydown and says who pays', () => {
    const plain = run(buy, 'fixed30', { down: 8_000_000 }), low = run(buy, 'fixed30', { down: 8_000_000, buydown: '2-1' }), own = run(buy, 'fixed30', { down: 8_000_000, buydown: '2-1', buydownBy: 'borrower' })
    expect(low.monthly.loan).toBe(levelPayment(32_000_000, 4.25, 360))
    expect(low.steps.map(x => x.month)).toEqual([13, 25])
    expect(low.steps[1].payment).toBe(plain.monthly.loan)
    expect(low.years.at(-1)!.interest).toBe(plain.years.at(-1)!.interest)
    expect(own.cashToClose - low.cashToClose).toBe(low.subsidy)
    expect(run(buy, 'step7', { down: 8_000_000, buydown: '1-0' }).problems).toHaveLength(1)
  })
  it('splits the money between a first and a second loan', () => {
    const c = run(buy, 'fixed30', { down: 4_000_000, secondAmount: 6_000_000 }, none, 'equity')
    expect([c.loan, c.second, c.monthly.insurance]).toEqual([30_000_000, 6_000_000, 0])
    expect(c.ltvPct).toBe(90)
    expect(c.monthly.second).toBe(Math.round((6_000_000 * 8.25) / 1200))
  })
  it('refuses what a product does not allow, and only warns about income', () => {
    expect(run(buy, 'fixed30', { down: 1_000_000 }).problems).toHaveLength(1)
    expect(run(buy, 'fixed30', { down: 40_000_000 }).problems).toHaveLength(1)
    const tight = run({ ...buy, income: 500_000 }, 'fixed30', { down: 8_000_000 })
    expect(tight.problems).toEqual([])
    expect(tight.warnings).toHaveLength(2)
  })
})

describe('a refinance', () => {
  const debts = [{ id: 'card', name: 'Card', balance: 1_000_000, ratePct: 20, payment: 40_000 }]
  it('compares with today and finds the break-even month', () => {
    const facts = refi(), c = run(facts, 'fixed30', {}, refiFees), now = baseline(facts)!
    expect(c.loan).toBe(24_000_000)
    expect(c.savingMonthly).toBe(now.total - c.total)
    expect(c.breakEven).toBe(Math.ceil(c.closing / c.savingMonthly!))
  })
  it('moves paid-off debts into the loan', () => {
    const facts = refi({ debts }), kept = run(facts, 'fixed30'), paid = run(facts, 'fixed30', { payDebts: ['card'] })
    expect(paid.loan).toBe(kept.loan + 1_000_000)
    expect([kept.monthly.debts, paid.monthly.debts]).toEqual([40_000, 0])
    expect(costAt(paid, 5).debts).toBe(0)
    expect(costAt(kept, 5).debts).toBeGreaterThan(0)
  })
  it('hands over cash after the costs', () => {
    const c = run(refi(), 'fixed30', { cashOut: 2_000_000 }, refiFees)
    expect(c.cashInHand).toBe(2_000_000 - c.closing)
    expect(c.cashToClose).toBe(0)
  })
  it('keeps the current loan with a second loan behind it', () => {
    const c = run(refi(), 'equity', { cashOut: 3_000_000 })
    expect(c.problems).toEqual([])
    expect([c.loan, c.monthly.second, c.ltvPct]).toEqual([3_000_000, 200_000, 67.5])
    expect(run(refi(), 'equity', { cashOut: 3_000_000, keep: false }).problems).toHaveLength(1)
    expect(run(refi(), 'fixed30', { keep: true, cashOut: 5_000_000 }).problems).toHaveLength(1)
  })
})

describe('longer questions', () => {
  it('compares renting with owning', () => {
    const facts = { ...buy, rent: 220_000 }, c = run(facts, 'fixed30', { down: 8_000_000 }, buyFees)
    const early = rentOrOwn(facts, c, DEFAULT_RULES, 1), late = rentOrOwn(facts, c, DEFAULT_RULES, 15)
    expect(early.own).toBeGreaterThan(early.rent)
    expect(late.own).toBeLessThan(late.rent)
  })
  it('finds a price that stays inside the guide', () => {
    const r = affordable({ income: 900_000, debts: 50_000, down: 6_000_000 }, product('fixed30'), DEFAULT_RULES)
    expect(r.monthly).toBeLessThanOrEqual(279_000)
    expect(r.monthly).toBeGreaterThan(277_000)
    expect(affordable({ income: 100_000, debts: 90_000, down: 0 }, product('fixed30'), DEFAULT_RULES).price).toBe(0)
  })
})
