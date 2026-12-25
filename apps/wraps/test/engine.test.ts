import { MemoryStore } from '@sys/core'
import { describe, expect, it } from 'vitest'
import { GLASS, PANELS, type Catalog } from '../src/system/catalog'
import { advise, defaultInput, priceLine } from '../src/system/engine'
import type { CarInput } from '../src/system/input'
import { publicCatalog, readCatalog } from '../src/system/methods'
import { seedDemo } from '../src/system/seed'
import { brush, feather, lasso, recolor, wand, type Pixels } from '../src/ui/photo'

const store = new MemoryStore()
seedDemo(store, new Date(2026, 11, 23, 9))
const cat = readCatalog(store, 'demo')
const car = (service: CarInput['service'], p: Partial<CarInput> = {}, c = cat) => ({ ...defaultInput(c, service, { classId: 'sedan' }), ...p })

describe('car prices', () => {
  it('charges the base price for a whole car in a 100% film', () => {
    expect(priceLine(cat, car('wrap', { filmId: 'gloss', colorId: 'coral' }))).toMatchObject({ unitPrice: 280000, problems: [] })
  })
  it('applies the film factor, a package price, a design and extras', () => {
    // 2,800 × 36% × 112% = 1,128.96, rounded to the step, plus 180 and 150
    const k = priceLine(cat, car('wrap', { filmId: 'satin', colorId: 'petrol', packageId: 'top', designId: 'side', extras: ['lamps'] }))
    expect(k.unitPrice).toBe(Math.round(112896 / cat.rules.step) * cat.rules.step + 18000 + 15000)
    expect(k.breakdown.reduce((n, r) => n + r.amount, 0)).toBe(k.unitPrice)
    expect(k.breakdown.reduce((n, r) => n + r.cost, 0)).toBe(k.unitCost)
  })
  it('charges parts picked one by one by share, with the surcharge, each part once', () => {
    const one = priceLine(cat, car('wrap', { packageId: '', parts: ['hood'] }))
    const share = cat.rules.shares.hood, near = (n: number) => Math.round(n / cat.rules.step) * cat.rules.step
    const full = near(280000 * share / 100)
    expect(one.unitPrice).toBe(full + near(full * cat.rules.customPct / 100))
    expect(priceLine(cat, car('wrap', { packageId: '', parts: ['hood', 'hood', 'glassFront'] })).unitPrice).toBe(one.unitPrice)
  })
  it('adds taking off an old film and orders enough roll', () => {
    const plain = priceLine(cat, car('wrap')), old = priceLine(cat, car('wrap', { oldFilm: true }))
    expect(old.unitPrice).toBeGreaterThan(plain.unitPrice)
    expect(plain.materials[0].qty * 1.52).toBeGreaterThanOrEqual(16)
  })
  it('names what stops a price', () => {
    const off: Catalog = { ...cat, films: cat.films.map(f => ({ ...f, active: false })) }
    const free: Catalog = { ...cat, classes: cat.classes.map(c => ({ ...c, base: { wrap: 0, ppf: 0, tint: 0 } })) }
    for (const [c, i] of [[off, car('wrap')], [free, car('wrap')], [cat, car('wrap', { packageId: '', parts: [] })], [cat, car('wrap', { colorId: 'nope' })], [cat, car('tint', { extras: ['trim'] })], [cat, car('ppf', { filmId: 'gloss' })]] as [Catalog, CarInput][])
      expect(priceLine(c, i).problems.length).toBeGreaterThan(0)
  })
  it('warns about dark front windows without blocking', () => {
    const i = car('tint', { colorId: 'v5' })
    expect(priceLine(cat, i).problems).toEqual([])
    expect(advise(cat, i).length).toBeGreaterThan(advise(cat, car('tint', { colorId: 'v5', packageId: 'rear' })).length)
  })
  it('splits the whole car into shares that add up to 100', () => {
    for (const g of [PANELS, GLASS]) expect(g.reduce((n, p) => n + cat.rules.shares[p], 0)).toBeCloseTo(100)
  })
})

describe('public catalog', () => {
  it('has no costs or suppliers, and no prices when the shop hides them', () => {
    const shown = publicCatalog(cat, true), hidden = publicCatalog(cat, false)
    expect(shown.films.every(f => !f.costPerM && !f.supplierId)).toBe(true)
    expect([...shown.designs, ...shown.extras].every(d => !d.cost)).toBe(true)
    expect(shown.rules.hourCost).toBe(0)
    expect(hidden.classes.every(c => !c.base.wrap && !c.base.ppf && !c.base.tint)).toBe(true)
    expect([...hidden.designs, ...hidden.extras].every(d => !d.price)).toBe(true)
  })
  it('keeps the colour of a film no longer offered, but not its name', () => {
    const pub = publicCatalog({ ...cat, films: cat.films.map(f => (f.id === 'satin' ? { ...f, isPublic: false } : f)) }, true)
    const f = pub.films.find(x => x.id === 'satin')!
    expect(f).toMatchObject({ active: false, name: { ar: '', en: '' } })
    expect(f.colors.find(c => c.id === 'petrol')).toMatchObject({ hex: '#0d6470', name: { ar: '', en: '' }, code: '' })
  })
})

describe('recolouring a photo', () => {
  const W = 40, H = 30
  // A grey car on a blue wall, with a dark window.
  const photo = (): Pixels => {
    const data = new Uint8ClampedArray(W * H * 4)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const inside = x >= 10 && x < 30 && y >= 8 && y < 22, glass = inside && x > 16 && x < 24 && y < 13
      data.set(glass ? [30, 34, 38, 255] : inside ? [150, 150, 150, 255] : [60, 90, 200, 255], (y * W + x) * 4)
    }
    return { width: W, height: H, data }
  }
  const count = (m: Uint8Array) => m.reduce((n, v) => n + (v ? 1 : 0), 0)
  it('selects one area and stops at its edges', () => {
    const m = new Uint8Array(W * H)
    wand(photo(), m, 12, 20, 30)
    expect(m[20 * W + 12]).toBeTruthy()
    expect(m[2 * W + 2]).toBe(0)
    expect(m[10 * W + 20]).toBe(0)
    expect(count(m)).toBeLessThanOrEqual(20 * 14)
  })
  it('follows coloured paint through shine and shadow, not onto grey ground', () => {
    const p = photo()
    // Red paint from dark to light on the left, grey ground of the same brightness range on the right.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = 0.4 + y / H; p.data.set(x < 20 ? [170 * k, 40 * k, 44 * k, 255] : [90 * k, 88 * k, 86 * k, 255], (y * W + x) * 4) }
    p.data.set([250, 250, 250, 255], (15 * W + 8) * 4) // a glint
    const m = new Uint8Array(W * H)
    wand(p, m, 4, 15, 46)
    expect(count(m)).toBe(20 * H)
    expect(m[15 * W + 8]).toBe(255)
  })
  it('adds and erases with the brush and the outline', () => {
    const m = new Uint8Array(W * H)
    brush(m, W, H, 0, 0, 3, 255) // at the corner, partly outside the picture
    expect(m[0]).toBe(255)
    lasso(m, W, H, [[10, 10], [20, 10], [20, 20], [10, 20]], 255)
    expect(m[15 * W + 15]).toBe(255)
    lasso(m, W, H, [[0, 0], [W, 0], [W, H], [0, H]], 0)
    expect(count(m)).toBe(0)
    expect(count(feather(m, W, H))).toBe(0)
  })
  it('changes the selected area only', () => {
    const p = photo(), body = new Uint8Array(W * H), glass = new Uint8Array(W * H)
    lasso(body, W, H, [[10, 14], [30, 14], [30, 22], [10, 22]], 255)
    lasso(glass, W, H, [[17, 8], [24, 8], [24, 13], [17, 13]], 255)
    const out = recolor(p, body, { color: '#e8472b', finish: 'gloss', clear: false }, glass, 5)
    const at = (x: number, y: number) => [...out.slice((y * W + x) * 4, (y * W + x) * 4 + 3)]
    expect(at(2, 2)).toEqual([60, 90, 200])
    const [r, g, b] = at(20, 18)
    expect(r).toBeGreaterThan(g + 60)
    expect(r).toBeGreaterThan(b + 60)
    expect(at(20, 10)[0]).toBeLessThan(15)
  })
})
