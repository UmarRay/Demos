import { MemoryStore } from '@sys/core'
import { describe, expect, it } from 'vitest'
import type { Catalog } from '../src/system/catalog'
import { defaultInput, keepInside, planCounter, priceLine, seamsFor, switchStone } from '../src/system/engine'
import { pieceInput, type CounterInput, type Piece } from '../src/system/input'
import { readCatalog } from '../src/system/methods'
import { nest, type Placed } from '../src/system/nest'
import { seedDemo } from '../src/system/seed'
import { edgesOf, newPiece, onDrawing, outline, resize } from '../src/system/shape'

const store = new MemoryStore()
seedDemo(store, new Date(2026, 11, 23, 9))
const cat = readCatalog(store, 'demo')
const slab = { slabW: 3200, slabH: 1600, rotate: true }
const plain = (shape: Piece['shape'], at: Partial<Piece> = {}): Piece => { const p = newPiece('p1', shape, at); return { ...p, cuts: [], edges: p.edges.map(e => ({ ...e, kind: 'edge' as const })) } }
const plan = (p: Piece[], rates = { gap: 0, trim: 0 }) => planCounter(slab, { pieces: p, layout: {} }, cat.fixtures, rates)

describe('shapes', () => {
  it('starts every shape sound and valid', () => { for (const s of ['rect', 'L', 'U'] as const) expect(pieceInput.safeParse(newPiece('p1', s)).success).toBe(true) })
  it('closes the outline and adds up the edges of an L', () => {
    const p = plain('L', { a: 3000, d: 600, b: 2000, e: 600 })
    expect(edgesOf(p).reduce((n, e) => n + e.length, 0)).toBe(2 * (3000 + 2000))
    const o = outline(p); expect(o.at(-1)!.to).toEqual(o[0].from)
  })
  it('keeps the back corner in place when a turned or mirrored piece is resized', () => {
    for (const turn of [0, 1, 2, 3]) for (const flip of [false, true]) {
      const p = plain('rect', { a: 2000, d: 600, turn, flip }), a = onDrawing(p), b = onDrawing(resize(p, { a: 2500 }))
      const shared = [a.x === b.x, a.y === b.y, a.x + a.w === b.x + b.w, a.y + a.h === b.y + b.h].filter(Boolean)
      expect(shared).toHaveLength(3)
    }
  })
  it('moves an opening back inside when the piece shrinks', () => {
    const p: Piece = { ...plain('rect', { a: 3000, d: 620 }), cuts: [{ id: 'c', fixtureId: cat.fixtures.find(f => f.kind === 'hob')!.id, x: 2500, y: 310, own: false }] }
    expect(plan([{ ...p, a: 1500 }]).problems).toHaveLength(1)
    expect(plan([keepInside({ ...p, a: 1500 }, cat.fixtures)]).problems).toEqual([])
  })
})

describe('quantities', () => {
  it('measures a rectangle', () => { const p = plan([plain('rect', { a: 2000, d: 600 })]); expect([p.topM2, p.edges[''], p.seams, p.slabs]).toEqual([1.2, 5200, 0, 1]) })
  it('counts the corner of an L once and joins its legs', () => {
    const p = plan([plain('L', { a: 3000, d: 600, b: 2000, e: 600 })])
    expect(p.topM2).toBeCloseTo(3 * 0.6 + 1.4 * 0.6); expect(p.seams).toBe(1)
  })
  it('splits a top longer than the slab, away from the sink', () => {
    const cuts = seamsFor(5000, 3200, [], [[2300, 2800]])
    expect(cuts).toHaveLength(1)
    expect(cuts[0] <= 2300 || cuts[0] >= 2800).toBe(true)
    expect(Math.max(cuts[0], 5000 - cuts[0])).toBeLessThanOrEqual(3200)
  })
  it('adds stone for splashes and waterfalls', () => {
    const p = plain('rect', { a: 2000, d: 600 })
    p.edges[0] = { kind: 'splash', h: 100, profile: '' }; p.edges[1] = { kind: 'fall', h: 900, profile: '' }
    const r = plan([p]); expect(r.stoneM2 - r.topM2).toBeCloseTo(0.2 + 0.54); expect([r.splashM, r.fallM]).toEqual([2, 0.6])
  })
  it('refuses pieces wider than the slab and sizes that do not fit', () => {
    expect(plan([plain('rect', { a: 2000, d: 1700 })]).problems).toHaveLength(1)
    expect(plan([plain('L', { a: 500, e: 600 })]).problems).toHaveLength(1)
  })
})

describe('slab layout', () => {
  const apart = (a: Placed, b: Placed, gap: number) => a.slab !== b.slab || a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x || a.y + a.h + gap <= b.y || b.y + b.h + gap <= a.y
  it('places everything once, inside the rim, with the saw gap', () => {
    let seed = 7; const roll = (n: number) => (seed = (seed * 16807) % 2147483647) % n
    for (let round = 0; round < 20; round++) {
      const blanks = Array.from({ length: 14 }, (_, i) => ({ key: `k${i}`, w: 100 + roll(2600), h: 60 + roll(800) }))
      const { placed, tooBig } = nest(blanks, { w: 3200, h: 1600, gap: 5, trim: 20, rotate: true })
      expect(tooBig).toEqual([]); expect(new Set(placed.map(p => p.key)).size).toBe(14); expect(placed).toHaveLength(14)
      for (const p of placed) expect(p.x >= 20 && p.y >= 20 && p.x + p.w <= 3180 && p.y + p.h <= 1580).toBe(true)
      placed.forEach((a, i) => placed.slice(i + 1).forEach(b => expect(apart(a, b, 5)).toBe(true)))
    }
  })
  it('never turns stone whose veins run one way', () => {
    const r = nest([{ key: 'a', w: 600, h: 1700 }, { key: 'b', w: 2000, h: 600 }], { w: 3200, h: 1600, gap: 5, trim: 20, rotate: false })
    expect(r.tooBig).toEqual(['a']); expect(r.placed.every(p => !p.turned)).toBe(true)
  })
  it('keeps a piece where it was put by hand, unless it cannot be there', () => {
    const b = [{ key: 'a', w: 1000, h: 600 }], rules = { w: 3200, h: 1600, gap: 5, trim: 20, rotate: true }
    expect(nest(b, rules, { a: { slab: 0, x: 700, y: 300, turned: false } }).placed[0]).toMatchObject({ x: 700, y: 300, byHand: true })
    expect(nest(b, rules, { a: { slab: 0, x: 3000, y: 300, turned: false } }).placed[0].byHand).toBe(false)
  })
})

describe('prices', () => {
  const base = (over: Partial<CounterInput> = {}): CounterInput => ({ ...defaultInput(cat, [plain('rect', { a: 2000, d: 600 })])!, extras: [], ...over })
  const by = (billing: 'area' | 'slab') => cat.materials.find(m => m.billing === billing)!
  it('bills the area with waste, in steps, never under the minimum', () => {
    const m = by('area'), c = priceLine(cat, base({ materialId: m.id, colorId: m.colors[0].id }))
    expect(c.breakdown[0].qty).toBeCloseTo(Math.ceil((1.2 * (1 + m.wastePct / 100)) / cat.rates.stepM2 - 1e-9) * cat.rates.stepM2)
    const small = priceLine(cat, base({ materialId: m.id, colorId: m.colors[0].id, pieces: [plain('rect', { a: 500, d: 300 })] }))
    expect(small.breakdown[0].qty).toBe(cat.rates.minM2)
    expect(c.unitPrice).toBe(c.breakdown.reduce((n, r) => n + r.amount, 0))
  })
  it('bills whole slabs where the stone is sold that way', () => {
    const m = by('slab'), c = priceLine(cat, base({ materialId: m.id, colorId: m.colors[0].id, thickness: m.thicknesses[0].mm }))
    expect(c.breakdown[0].qty).toBeCloseTo((m.slabW * m.slabH) / 1e6)
  })
  it('gives a price list its percentages and fixed prices', () => {
    const l = cat.lists[0], full = priceLine(cat, base()), less = priceLine(cat, base({ listId: l.id }))
    expect(less.unitPrice).toBeLessThan(full.unitPrice); expect(less.unitCost).toBe(full.unitCost)
    const g = by('area').colors[0].groupId, fixed: Catalog = { ...cat, lists: [{ ...l, stonePct: -50, groupPrices: { [g]: 12345 } }] }
    expect(priceLine(fixed, base({ listId: l.id, materialId: by('area').id, colorId: by('area').colors[0].id })).breakdown[0].rate).toBe(12345)
  })
  it('does not charge for a sink the customer brings, only for its opening', () => {
    const f = cat.fixtures.find(x => x.kind === 'sink' && x.price > 0 && x.w < 700)!, sink = (own: boolean) => base({ pieces: [{ ...plain('rect', { a: 2000, d: 620 }), cuts: [{ id: 'c', fixtureId: f.id, x: 1000, y: 330, own }] }] })
    expect(priceLine(cat, sink(false)).unitPrice - priceLine(cat, sink(true)).unitPrice).toBe(f.price)
  })
  it('offers other stones at their own price without changing the line', () => {
    const [a, b] = cat.materials, i = base({ materialId: a.id, colorId: a.colors[0].id }), alt = { materialId: b.id, colorId: b.colors[0].id }
    const c = priceLine(cat, { ...i, alts: [alt] })
    expect(c.unitPrice).toBe(priceLine(cat, i).unitPrice)
    expect(c.specs.filter(s => s.offer)).toHaveLength(1)
    expect(priceLine(cat, switchStone(cat, i, alt.materialId, alt.colorId)).problems).toEqual([])
  })
  it('sells every ready shape in every stone above cost', () => {
    for (const x of cat.templates) for (const m of cat.materials) for (const c of m.colors) {
      const r = priceLine(cat, switchStone(cat, defaultInput(cat, x.pieces)!, m.id, c.id))
      expect(r.problems).toEqual([]); expect(r.unitPrice).toBeGreaterThan(r.unitCost)
    }
  })
  it('reports what was removed from the catalog', () => {
    expect(priceLine(cat, base({ materialId: 'gone' })).problems).toHaveLength(1)
    expect(priceLine(cat, base({ profile: 'gone' })).problems).toHaveLength(1)
    expect(priceLine(cat, base({ listId: 'gone' })).problems).toHaveLength(1)
  })
})
