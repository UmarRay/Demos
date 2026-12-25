import { MemoryStore } from '@sys/core'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Catalog, Design } from '../src/system/catalog'
import { designInput, materialCosts, packagePieces, paymentPlan, priceLine } from '../src/system/engine'
import { readCatalog } from '../src/system/methods'
import { seedDemo } from '../src/system/seed'

let cat: Catalog
beforeAll(() => { const s = new MemoryStore(); seedDemo(s, new Date(2026, 11, 25, 9)); cat = readCatalog(s, 'demo') })
/** A catalog with one design, so the arithmetic can be followed by hand. */
const small = (d: Partial<Design> = {}): Catalog => {
  const g = { ...cat.ingredients[0], id: 'g', kind: 'flower' as const, cost: 100, waste: 10, unit: 'stem' as const }
  return {
    ...cat, ingredients: [g, { ...g, id: 'r', kind: 'supply', cost: 50, waste: 0, unit: 'm' }], rules: { ...cat.rules, roundTo: 0, hourCost: 1200 },
    designs: [{ ...cat.designs[0], id: 'd', recipe: [{ id: 'g', qty: 10 }, { id: 'r', qty: 1.5 }], mins: 30, times: 0, fixed: 0, ...d }],
  }
}

describe('design price', () => {
  it('multiplies cost with waste by kind, then adds design work', () => {
    const c = priceLine(small(), designInput('d'))
    // Flowers 10 × 110 × 3.5 = 3850, ribbon 1.5 × 50 × 2 = 150, work 20% of 4000 = 800.
    expect([c.unitPrice, c.unitCost]).toEqual([4800, 1100 + 75 + 600])
    expect(c.breakdown.reduce((n, r) => n + r.amount, 0)).toBe(c.unitPrice)
  })
  it('matches the usual florist example: 200 at 3.5 times is 700', () => {
    const s = small({ times: 3.5, recipe: [{ id: 'g', qty: 2 }] })
    s.ingredients[0].waste = 0; s.rules.labourPct = 0
    expect(priceLine(s, designInput('d')).unitPrice).toBe(700)
  })
  it('scales to whole stems and to 10 cm of ribbon', () => {
    const c = priceLine(small(), designInput('d', 'small'))
    expect(c.materials.map(m => m.qty)).toEqual([7, 1.1])
    expect(priceLine(small(), designInput('d', 'lush')).materials.map(m => m.qty)).toEqual([14, 2.1])
  })
  it('keeps a set price, and moves it by the worth of a changed recipe', () => {
    const s = small({ fixed: 9000 })
    expect(priceLine(s, designInput('d')).unitPrice).toBe(9000)
    const c = priceLine(s, { ...designInput('d'), recipe: [{ id: 'g', qty: 12 }, { id: 'r', qty: 1.5 }] })
    expect(c.unitPrice).toBe(9000 + 2 * 385)
    expect(c.unitCost).toBe(1320 + 75 + 600)
  })
  it('rounds up last and limits changes made by hand', () => {
    const s = small(); s.rules.roundTo = 500
    const c = priceLine(s, { ...designInput('d'), adjust: 5 })
    expect(c.unitPrice).toBe(5500) // 4800 + 240 = 5040
    expect(c.breakdown.reduce((n, r) => n + r.amount, 0)).toBe(5500)
    expect(c.problems).toEqual([])
    expect(priceLine(s, { ...designInput('d'), adjust: -40 }).problems).toHaveLength(1)
  })
  it('reports removed and switched-off parts', () => {
    const s = small(); s.ingredients[0].active = false
    expect(priceLine(s, designInput('d')).problems[0].en).toContain('switched off')
    s.ingredients.shift()
    expect(priceLine(s, designInput('d')).problems[0].en).toContain('removed')
    expect(priceLine(s, designInput('nope')).problems).toHaveLength(1)
  })
  it('keeps material costs in step with the materials', () => {
    const calc = priceLine(small(), designInput('d'))
    expect(materialCosts({ id: 'x', room: '', qty: 2, status: 'included', note: '', input: {}, calc })).toEqual([{ ref: 'g', cost: 2200 }, { ref: 'r', cost: 150 }])
  })
  it('never sells below cost in the sample catalog', () => {
    for (const d of cat.designs) { const c = priceLine(cat, designInput(d.id)); expect(c.problems).toEqual([]); expect(c.unitCost).toBeLessThan(c.unitPrice) }
    for (const r of cat.rentals) expect(r.cost).toBeLessThan(r.price)
  })
})

it('prices delivery and crew', () => {
  expect(priceLine(cat, { type: 'delivery', km: 20, trips: 2 })).toMatchObject({ unitPrice: 2 * 6000 + 40 * 150, unitCost: 2 * 2500 + 40 * 60 })
  expect(priceLine(cat, { type: 'crew', people: 3, hours: 2.5, task: '' }).unitPrice).toBe(7.5 * 3500)
})
it('fills a package by tables and guests', () => {
  const p = cat.packages.find(x => x.id === 'grand')!
  const by = Object.fromEntries(packagePieces(p, 145, cat.rules).map(x => [x.itemId, x.qty]))
  expect(by).toMatchObject({ bridal: 1, tall: 15, stand: 15, chair: 145 })
  expect(packagePieces(p, 0, cat.rules).some(x => x.itemId === 'tall')).toBe(false)
})
describe('payment plan', () => {
  const later = [{ name: { ar: '', en: 'b' }, pct: 50, days: 45 }, { name: { ar: '', en: 'c' }, pct: 100, days: 14 }]
  it('always adds up, and spreads what was paid in order', () => {
    const p = paymentPlan(10001, 3000, later, '2026-12-25', '2027-06-01', 4000)
    expect(p.map(x => [x.amount, x.due, x.paid])).toEqual([[3000, '2026-12-25', 3000], [3501, '2027-04-17', 1000], [3500, '2027-05-18', 0]])
  })
  it('is due at once when the event is close, and has a balance without a plan', () => {
    expect(paymentPlan(100, 50, later, '2026-12-25', '2027-01-01', 0).every(x => x.due === '2026-12-25')).toBe(true)
    expect(paymentPlan(100, 30, [], '2026-12-25', '2027-01-01', 0).map(x => [x.amount, x.due])).toEqual([[30, '2026-12-25'], [70, '2027-01-01']])
  })
})
