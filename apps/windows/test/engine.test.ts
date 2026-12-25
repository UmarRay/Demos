import { MemoryStore } from '@sys/core'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Catalog, ProfileSystem } from '../src/system/catalog'
import { needs, piecesOf, planBars, type CutPiece } from '../src/system/cutting'
import { SHAPES, priceLine, shapeInput, shapesFor } from '../src/system/engine'
import { unitInput, type Node, type UnitInput } from '../src/system/input'
import { layOut, leaves, moveCut, removeAt, resizeField, splitAt } from '../src/system/layout'
import { readCatalog } from '../src/system/methods'
import { seedDemo } from '../src/system/seed'

let cat: Catalog, nord: ProfileSystem
beforeAll(() => { const s = new MemoryStore(); seedDemo(s, new Date(2026, 11, 25, 9)); cat = readCatalog(s, 'demo'); nord = cat.systems.find(x => x.id === 'nord70')! })
const unit = (shape: string, width: number, height: number, sys = 'nord70') => shapeInput(cat, sys, shape, { width, height })
const lens = (i: UnitInput, part: string) => priceLine(cat, i).make!.pieces.filter(p => p.part === part).map(p => p.len)

describe('drawing', () => {
  it('places fields, sashes and glass from the profile sizes', () => {
    // Frame 68, mullion 84, overlap 8, sash 77, glass 14 deep.
    const l = layOut(nord, unit('two', 1600, 1400))
    expect(l.fields.map(f => f.day)).toEqual([{ x: 68, y: 68, w: 690, h: 1264 }, { x: 842, y: 68, w: 690, h: 1264 }])
    expect(l.fields[0].sashes[0].rect).toMatchObject({ w: 706, h: 1280 })
    expect(l.fields[0].sashes[0].glass).toMatchObject({ w: 706 - 126, h: 1280 - 126 })
    expect(l.bars[0].len).toBe(1264 + 12)
  })
  it('puts a door on a low threshold and leaves shutter boxes out of the frame', () => {
    const door = layOut(nord, unit('door', 900, 2150))
    expect(door.fields[0].day.h).toBe(2150 - 68 - 20)
    const i = unit('one', 900, 1200)
    expect(layOut(nord, i, 170).frame).toEqual({ x: 0, y: 170, w: 900, h: 1030 })
  })
  it('laps sliding panels so that they fill the frame', () => {
    const s = cat.systems.find(x => x.id === 'glide')!
    for (const o of ['slide2', 'slide3', 'slide4']) {
      const l = layOut(s, { width: 4000, height: 2200, root: { k: 'leaf', open: o as 'slide2', glassId: 'x' } })
      const { sashes, day } = l.fields[0], last = sashes.at(-1)!.rect
      expect(sashes[0].rect.x).toBe(day.x - s.overlap)
      expect(Math.abs(last.x + last.w - (day.x + day.w + s.overlap))).toBeLessThanOrEqual(2)
    }
  })
  it('moves mullions, resizes, splits and joins fields without losing size', () => {
    const start = unit('three', 2400, 1400).root as Extract<Node, { k: 'split' }>
    expect(start.cuts).toEqual([720, 1680])
    expect((moveCut(start, '', 0, 900, 2400) as typeof start).cuts).toEqual([900, 1680])
    expect((resizeField(start, '2', 'v', 500, 2400, 1400) as typeof start).cuts).toEqual([720, 1900])
    const more = splitAt(start, '1', 'h', { x: 720, y: 0, w: 960, h: 1400 })
    expect(leaves(more)).toHaveLength(4)
    expect(resizeField(more, '1.0', 'h', 400, 2400, 1400)).toMatchObject({ kids: [{}, { cuts: [400] }, {}] })
    expect(removeAt(more, '1.0', () => 1400)).toEqual(start)
    expect((removeAt(start, '0', () => 2400) as typeof start).cuts).toEqual([1680])
  })
  it('refuses drawings nested too deep', () => {
    let root: Node = { k: 'leaf', open: 'fixed', glassId: 'dbl' }
    for (let i = 0; i < 4; i++) root = { k: 'split', dir: 'v', cuts: [500], kids: [root, { k: 'leaf', open: 'fixed', glassId: 'dbl' }] }
    expect(unitInput.safeParse({ ...unit('one', 900, 1200), root }).success).toBe(false)
  })
})

describe('cut list', () => {
  it('adds weld allowance and cuts steel for PVC only', () => {
    const i = unit('one', 900, 1200)
    expect(lens(i, 'frame')).toEqual([906, 906, 1206, 1206])
    expect(lens(i, 'sash')).toEqual([786, 786, 1086, 1086]) // 900 - 136 + 16 + 6
    expect(lens(i, 'steel')[0]).toBe(900 - 136 - 10)
    expect(lens(unit('one', 900, 1200, 'line65'), 'steel')).toEqual([])
    expect(lens(unit('one', 900, 1200, 'line65'), 'frame')[0]).toBe(900)
  })
  it('swaps the bottom frame piece for a threshold under a door', () => {
    const i = unit('door', 900, 2150)
    expect(lens(i, 'frame')).toHaveLength(3)
    expect(lens(i, 'threshold')).toEqual([900])
  })
  it('never overfills a bar and places every piece once', () => {
    const make = priceLine(cat, unit('light', 1700, 1900)).make!
    const pieces = piecesOf([{ lineId: 'a', label: '1', qty: 7, make }])
    expect(pieces).toHaveLength(make.pieces.length * 7)
    const plans = planBars(pieces)
    expect(plans.reduce((n, p) => n + p.bars.reduce((k, b) => k + b.pieces.length, 0), 0)).toBe(pieces.length)
    for (const p of plans) for (const b of p.bars) {
      expect(b.left).toBeGreaterThanOrEqual(0)
      expect(b.pieces.reduce((n, x) => n + x.len, 0)).toBeLessThanOrEqual(p.bar)
    }
  })
  it('fills bars with the best fit and flags pieces longer than a bar', () => {
    const piece = (len: number): CutPiece => ({ code: 'A', name: { ar: 'A', en: 'A' }, part: 'frame', color: '', colorName: { ar: '', en: '' }, len, ends: '45', bar: 6000, saw: 5, unit: '1' })
    const [p] = planBars([4000, 3000, 1900, 2900].map(piece))
    expect(p.bars.map(b => b.pieces.map(x => x.len))).toEqual([[4000, 1900], [3000, 2900]])
    expect(planBars([piece(6000)])[0].bars[0].left).toBe(0)
    expect(planBars([piece(6100)])[0].bars[0].left).toBeLessThan(0)
  })
  it('counts kits and bars for the store', () => {
    const make = priceLine(cat, unit('two', 1500, 1300)).make!
    const list = needs([{ lineId: 'a', label: '1', qty: 3, make }])
    expect(list.filter(n => n.unit === 'pc').map(n => [n.code, n.need])).toEqual([['KS-TURN', 3], ['KS-TT', 3]])
  })
})

describe('price and values', () => {
  it('adds up, and follows cost and markup', () => {
    const c = priceLine(cat, unit('two', 1500, 1300))
    expect(c.problems).toEqual([])
    expect(c.breakdown.reduce((n, r) => n + r.amount, 0)).toBe(c.unitPrice)
    expect(c.breakdown.reduce((n, r) => n + r.cost, 0)).toBe(c.unitCost)
    const flat = { ...cat, rules: { ...cat.rules, markup: { profiles: 0, glass: 0, hardware: 0, extras: 0, labour: 0 } } }
    expect(priceLine(flat, unit('two', 1500, 1300)).unitPrice).toBe(c.unitCost)
  })
  it('prices a fixed window by hand', () => {
    const i = { ...unit('fixed', 1000, 1000), options: { fit: 'none' } }
    const c = priceLine(cat, i), row = (en: string) => c.breakdown.find(r => r.label.en.startsWith(en))!
    // Clear opening 864, glass 892 × 892, four frame pieces of 1006 with 8% offcuts.
    expect(row('Frame 70').cost).toBe(Math.round(4.35 * 520))
    expect(row('Double low-E').qty).toBe(0.8)
    expect(row('Double low-E').amount).toBe(Math.round(0.8 * 3100 * 1.55))
    expect(row('Making').cost).toBe(1800 + 900)
  })
  it('works out heat loss from glass, frame and edge', () => {
    const c = priceLine(cat, unit('fixed', 1000, 1000)), glass = 0.864 ** 2
    expect(c.make!.uw).toBeCloseTo((glass * 1.1 + (1 - glass) * 1.3 + 4 * 0.864 * 0.06) / 1, 2)
    const better = unit('fixed', 1000, 1000, 'nord82'); better.root = { k: 'leaf', open: 'fixed', glassId: 'tri' }
    expect(priceLine(cat, better).make!.uw).toBeLessThan(c.make!.uw)
  })
  it('charges colour by side', () => {
    const i = unit('one', 900, 1200), price = (o: string, n: string) => priceLine(cat, { ...i, colorOut: o, colorIn: n }).unitPrice
    expect(price('anth', 'white')).toBeGreaterThan(price('white', 'white'))
    expect(price('anth', 'anth')).toBeGreaterThan(price('anth', 'white'))
  })
  it('makes every ready shape in every system at its own size, above cost', () => {
    for (const s of cat.systems) for (const shape of shapesFor(s)) {
      const c = priceLine(cat, shapeInput(cat, s.id, shape.id))
      expect([s.id, shape.id, c.problems]).toEqual([s.id, shape.id, []])
      expect(c.unitCost).toBeLessThan(c.unitPrice)
    }
    expect(SHAPES.length).toBe(12)
  })
  it('explains what cannot be made', () => {
    const says = (i: UnitInput) => priceLine(cat, i).problems.map(p => p.en).join(' | ')
    expect(says(unit('one', 1600, 1200))).toMatch(/Sash .* must be/)
    expect(says(unit('one', 300, 1200))).toContain('Width must be')
    const door = unit('door', 900, 2150)
    expect(says({ ...door, root: { k: 'leaf', open: 'doorR', glassId: 'dbl' } })).toContain('safety glass')
    expect(says({ ...unit('one', 900, 1200), root: { k: 'leaf', open: 'ttR', glassId: 'gone' } })).toContain('Choose glass')
    expect(says({ ...unit('one', 900, 1200, 'nord70'), root: { k: 'leaf', open: 'slide2', glassId: 'dbl' } })).toContain('not made in this system')
    expect(says({ ...unit('one', 1000, 1300), hardwareId: '' })).toContain('hardware')
    const weak = { ...cat, hardware: cat.hardware.map(h => ({ ...h, kits: h.kits.map(k => ({ ...k, maxKg: 20 })) })) }
    expect(priceLine(weak, unit('one', 1000, 1300)).problems[0].en).toMatch(/weighs \d+ kg and the hardware carries 20 kg/)
    const high = unit('doorside', 1800, 2200)
    expect(says({ ...high, root: { k: 'split', dir: 'h', cuts: [1500], kids: [{ k: 'leaf', open: 'doorL', glassId: 'dblsafe' }, { k: 'leaf', open: 'fixed', glassId: 'dbl' }] } })).toContain('reach the bottom')
  })
})
