import { MemoryStore } from '@sys/core'
import { describe, expect, it } from 'vitest'
import { priceLine } from '../src/system/engine'
import { conceive, defaultDesign, emptyBrief, refine } from '../src/system/generate'
import { LOOKS, SIDES, type Brief, type Design } from '../src/system/input'
import { layout, wallLength } from '../src/system/layout'
import { readCatalog } from '../src/system/methods'
import { seedDemo } from '../src/system/seed'

const store = new MemoryStore()
seedDemo(store, new Date(2026, 11, 23, 9))
const cat = readCatalog(store, 'demo')
const plain = (d: Partial<Design> = {}): Design => ({ width: 6000, depth: 4000, height: 3000, sides: 'corner', flip: false, plan: 0, look: 'arch', buildId: 'modular', brand: 'X', logo: '', main: '#111111', accent: '#eeeeee', items: [], options: { floor: 'carpet', finish: 'paint', light: 'soft', transport: 'city', crew: 'full' }, ...d })
const price = (d: Design) => priceLine(cat, { type: 'stand', design: d, event: '', handover: '' })
const overlap = (d: Design) => { const { pieces } = layout(cat, d); return pieces.some((a, i) => pieces.some((b, k) => k > i && a.x < b.x + b.w && b.x < a.x + a.w && a.z < b.z + b.d && b.z < a.z + a.d)) }

describe('price', () => {
  it('adds the build, finishes and services exactly', () => {
    // 24 m² × 245.00; carpet 24 × 14; light 24 × 19; paint on 10 m × 3 m of wall × 22; transport 450; crew 24 × 58
    expect(price(plain()).unitPrice).toBe(24 * 24500 + 24 * 1400 + 24 * 1900 + 30 * 2200 + 45000 + 24 * 5800)
    expect(price(plain()).problems).toEqual([])
  })
  it('bills the minimum area, and extra height by started half metres', () => {
    expect(price(plain({ width: 2000, depth: 2000 })).breakdown[0]).toMatchObject({ qty: 9, amount: 9 * 24500 })
    const high = price(plain({ height: 3600 })).breakdown[1]
    expect(high).toMatchObject({ qty: 10, unit: '%', amount: 24 * 2450 })
  })
  it('counts pieces and their power', () => {
    const c = price(plain({ items: [{ id: 'plinth', qty: 2 }, { id: 'tv55', qty: 1 }] }))
    expect(c.breakdown.filter(b => b.unit === 'pc').map(b => b.amount).slice(0, 2)).toEqual([29000, 24000])
    expect(c.specs.find(s => s.label.en === 'Power needed')?.value.en).toBe('0.2 kW')
    expect(c.specs.find(s => s.label.en === 'Power needed')?.staff).toBe(true)
  })
  it('an island has no wall to finish', () => {
    expect(wallLength(plain({ sides: 'island' }))).toBe(0)
    expect(price(plain({ sides: 'island' })).breakdown.some(b => b.label.en.startsWith('Wall finish'))).toBe(false)
  })
  it('stops what cannot be built', () => {
    const en = (d: Partial<Design>) => price(plain(d)).problems.map(p => p.en).join('|')
    expect(en({ height: 5000 })).toMatch(/up to 4 m high/)
    expect(en({ width: 3000, depth: 3000, items: [{ id: 'room', qty: 2 }] })).toMatch(/No room for Glass meeting room/)
    expect(en({ options: {} })).toMatch(/Choose: Floor/)
    expect(en({ buildId: '' })).toMatch(/Choose a build type/)
    expect(en({ height: 2400, items: [{ id: 'room', qty: 1 }] })).toMatch(/taller than the stand/)
    expect(en({ items: [{ id: 'gone', qty: 1 }] })).toMatch(/no longer in the catalog/)
  })
})

describe('plan', () => {
  it('never overlaps pieces or leaves the stand, in every shape', () => {
    for (const sides of SIDES) for (const [width, depth] of [[3000, 3000], [6000, 4000], [12000, 8000], [4000, 9000]]) {
      const b: Brief = { ...emptyBrief(), sides, width, depth, height: 3500, needs: ['reception', 'meeting', 'screens', 'products', 'hospitality', 'lounge', 'storage'], staff: 6 }
      for (const d of conceive(cat, b, 8)) {
        expect(overlap(d)).toBe(false)
        for (const p of layout(cat, d).pieces) expect(p.x >= 0 && p.z >= 0 && p.x + p.w <= width && p.z + p.d <= depth).toBe(true)
        expect(price(d).problems).toEqual([])
        expect(d.items.length).toBeGreaterThan(0)
      }
    }
  })
  it('mirrors the plan and the closed side', () => {
    const a = plain({ items: [{ id: 'room', qty: 1 }] }), b = { ...a, flip: true }
    expect(layout(cat, a).walls).toEqual({ back: true, left: true, right: false })
    expect(layout(cat, b).walls).toEqual({ back: true, left: false, right: true })
    expect(layout(cat, b).pieces[0].x).toBe(6000 - layout(cat, a).pieces[0].x - layout(cat, a).pieces[0].w)
  })
})

describe('ideas', () => {
  it('gives different ideas each time, and the same ones for the same start', () => {
    const b = emptyBrief()
    const all = [...conceive(cat, b, 5), ...conceive(cat, b, 5, 5)].map(d => JSON.stringify(d))
    expect(new Set(all).size).toBe(10)
    expect(conceive(cat, b, 5, 5).map(d => JSON.stringify(d))).toEqual(all.slice(5))
    expect(new Set(conceive(cat, b, 5).map(d => d.look)).size).toBe(LOOKS.length)
  })
  it('never opens the wrong side of a corner stand', () => expect(conceive(cat, emptyBrief(), 10).every(d => !d.flip)).toBe(true))
})

describe('changes by words', () => {
  const from = () => defaultDesign(cat, { width: 8000, depth: 6000, height: 3000, buildId: 'custom' })
  const en = (text: string, d = from()) => { const r = refine(cat, d, text); return { ...r, en: r.changes.map(c => c.en) } }
  it('understands Arabic', () => {
    const r = en('خلي اللون أزرق وخلي الأرضية خشب، ارفع الستاند، ضيف نبتتين')
    expect(r.en).toEqual(['Main colour: blue', 'Floor: Raised wood floor', 'Height 3.5 m', expect.stringMatching(/Added: Large plant ×2/)])
    expect(r.design).toMatchObject({ main: '#1f5fd0', height: 3500 })
    expect(r.design.options.finish).toBe(from().options.finish)
  })
  it('understands English', () => {
    expect(en('make it curved, dramatic lighting and remove the storage').en).toEqual(['Style: Curves', 'Lighting: Dramatic', 'Removed: Storage room'])
    expect(en('height 4.5 m').design.height).toBe(4500)
  })
  it('refuses what does not fit and leaves the unknown alone', () => {
    expect(en('height 9 m').refused).toHaveLength(1)
    const small = plain({ width: 3000, depth: 3000 })
    expect(en('add a meeting room', small)).toMatchObject({ en: [], refused: [{ en: 'No room for Glass meeting room' }] })
    expect(en('بدي شي بيشبه الغيوم')).toMatchObject({ en: [], refused: [] })
    expect(en('warm lighting').en.every(c => c.startsWith('Lighting'))).toBe(true)
  })
})
