import { MemoryStore } from '@sys/core'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Catalog } from '../src/system/catalog'
import { check, defaultDesign, freeFloor, freeSpot, monthly, priceLine } from '../src/system/engine'
import { measures, resize } from '../src/system/geometry'
import type { Design } from '../src/system/input'
import { readCatalog, type Plan } from '../src/system/methods'
import { seedDemo } from '../src/system/seed'

let cat: Catalog, plans: Plan[]
const plan = (id: string): Design => structuredClone(plans.find(p => p.id === id)!.input)
const words = (d: Design) => check(cat, d).map(i => i.text.en)
beforeAll(() => { const s = new MemoryStore(); seedDemo(s, new Date(2026, 11, 25, 9)); cat = readCatalog(s, 'demo'); plans = s.list<Plan>('plans', 'demo') })

describe('sizes', () => {
  it('measures walls with their gables and the sloped roof', () => {
    const box = measures({ length: 6000, width: 4000, height: 2500, roof: 'flat' })
    expect(box).toMatchObject({ floor: 24, walls: 50, around: 20 })
    const gable = measures({ length: 6000, width: 4000, height: 2500, roof: 'gable' })
    expect(gable.walls).toBeCloseTo(50 + 4 * 0.84, 2)
    expect(gable.roof).toBeCloseTo(6.5 * 4.5 * Math.hypot(1, 0.42), 1)
    // A hip roof with the same slope and eaves covers the same ground.
    expect(measures({ length: 6000, width: 4000, height: 2500, roof: 'mono' }).walls).toBeGreaterThan(50)
  })
  it('keeps every sample design valid, also after a resize there and back', () => {
    for (const p of plans) expect([p.id, words(p.input)]).toEqual([p.id, []])
    const d = plan('p2')
    expect(words(resize(d, { length: 14000 }, cat))).toEqual([])
    expect(resize(resize(d, { length: 14000 }, cat), { length: 12000 }, cat).walls.map(w => w.to)).toEqual(d.walls.map(w => w.to))
  })
  it('opens every model with a design that can be made', () => {
    for (const m of cat.models) expect([m.id, words(defaultDesign(cat, m.id))]).toEqual([m.id, []])
  })
})

describe('what can be built', () => {
  const change = (id: string, f: (d: Design) => void) => { const d = plan(id); f(d); return words(d).join(' | ') }
  it('refuses doors and windows off the wall, on top of each other or cut by an inside wall', () => {
    expect(change('p1', d => { d.openings[1].at = 7000 })).toContain('off the wall')
    expect(change('p1', d => { d.openings[1].at = 3000 })).toContain('overlaps another opening')
    expect(change('p4', d => { d.openings[1].at = 3000 })).toContain('An inside wall ends in the middle')
    expect(change('p1', d => { d.openings = d.openings.filter(o => o.openingId !== 'glass') })).toContain('At least one outside door')
  })
  it('refuses furniture in walls, in doorways and on other furniture', () => {
    expect(change('p1', d => { Object.assign(d.items[3], { x: 2500, z: 3100 }) })).toContain('blocks a door')
    expect(change('p1', d => { Object.assign(d.items[3], { x: 3000, z: 200 }) })).toContain('overlaps another item')
    expect(change('p2', d => { Object.assign(d.items[4], { x: 6800 }) })).toContain('inside wall')
    expect(change('p1', d => { Object.assign(d.items[3], { x: 7000 }) })).toContain('outside the walls')
  })
  it('applies the shop’s own rules', () => {
    expect(change('p3', d => { d.options.axle = 'single' })).toContain('twin axle')
    expect(change('p3', d => { d.options.water = 'none' })).toContain('water and drains')
    expect(change('p2', d => { d.roof = 'flat' })).toContain('flat roof')
  })
  it('refuses sizes, colours and options that are not offered', () => {
    expect(change('p2', d => { d.length = 11000 })).toContain('not made in 11 × 8 m')
    expect(change('p1', d => { d.finishes.wall.color = 'nope' })).toContain('Choose a material')
    expect(change('p1', d => { delete d.options.power })).toContain('Choose: Electrics')
  })
  it('finds free places for new parts, and says so when there are none', () => {
    const d = plan('p1'), spot = freeSpot(cat, d, 'win')!
    expect(words({ ...d, openings: [...d.openings, { id: 'n', openingId: 'win', ...spot }] })).toEqual([])
    const floor = freeFloor(cat, d, 'closet')!
    expect(words({ ...d, items: [...d.items, { id: 'n', itemId: 'closet', ...floor }] })).toEqual([])
    expect(freeSpot(cat, defaultDesign(cat, 'kiosk'), 'shutter')).toBeNull()
  })
})

describe('price', () => {
  it('starts at the size price and leaves included doors and windows free', () => {
    const d = { ...defaultDesign(cat, 'cabin'), options: { insulation: 'standard', power: 'none', water: 'none', ground: 'ready' } }
    const base = 320000 + 24500 * 15
    expect(priceLine(cat, d).unitPrice).toBe(Math.round(base / 1000) * 1000)
    const extra = priceLine(cat, { ...d, openings: [...d.openings, { id: 'n', openingId: 'win', ...freeSpot(cat, d, 'win')! }] })
    expect(extra.unitPrice - priceLine(cat, d).unitPrice).toBe(21000)
  })
  it('adds the general change, the area price and the surcharge in order, then delivery', () => {
    const d = plan('p1'), plain = priceLine(cat, d).unitPrice
    const c: Catalog = { ...cat, pricing: { ...cat.pricing, markupPct: 10, surcharge: { name: { ar: '', en: 'Steel' }, pct: 5 } } }
    const step = (n: number, p: number) => n + Math.round((n * p) / 100)
    expect(priceLine(c, { ...d, regionId: 'hills' }).unitPrice).toBe(step(step(step(plain, 10), 6), 5) + 98000)
  })
  it('adds up, stays above cost and lists what to buy', () => {
    for (const p of plans) {
      const c = priceLine(cat, p.input)
      expect(c.breakdown.reduce((n, r) => n + r.amount, 0)).toBe(c.unitPrice)
      expect(c.unitCost).toBeLessThan(c.unitPrice)
      expect(c.materials.every(m => m.supplierId && m.qty > 0)).toBe(true)
    }
    expect(priceLine(cat, plan('p2')).materials.find(m => m.label.en.startsWith('Double-glazed'))?.qty).toBe(4)
  })
  it('spreads a rent-to-own price over equal months', () => expect(monthly(1200000, 24, 12)).toBe(62000))
})
