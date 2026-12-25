import { MemoryStore } from '@sys/core'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Catalog, SewnProduct } from '../src/system/catalog'
import { cutFabric, defaultInput, lookup, priceLine } from '../src/system/engine'
import { readCatalog } from '../src/system/methods'
import { seedDemo } from '../src/system/seed'
import { findTables, guessUnit, parseCsv, readNumber, transpose } from '../src/system/sheets'

let cat: Catalog
beforeAll(() => { const s = new MemoryStore(); seedDemo(s, new Date(2026, 11, 25, 9)); cat = readCatalog(s, 'demo') })
const curtain = { hems: 250, sides: 200 }

describe('grid lookup', () => {
  const g = { group: 'A', widths: [600, 900], heights: [1000, 1500], prices: [[10, 20], [30, null]] }
  it('uses the exact cell when the size matches', () => expect(lookup(g, 600, 1000)?.price).toBe(10))
  it('goes to the next size up between cells', () => expect(lookup(g, 601, 1000)?.price).toBe(20))
  it('has no price for blanks or sizes beyond the sheet', () => {
    expect(lookup(g, 900, 1500)).toBeNull()
    expect(lookup(g, 901, 1000)).toBeNull()
  })
})

describe('fabric cutting', () => {
  it('joins widths and buys whole drops', () => {
    // 3000 × 2 + 200 = 6200 flat, ÷1400 = 5 widths, each 2700 + 250
    expect(cutFabric(curtain, { width: 1400, repeat: 0, railroad: false }, 2, 3000, 2700)).toEqual({ widths: 5, drop: 2950, metres: 14.8, railroaded: false })
  })
  it('rounds each drop up to the pattern repeat', () => {
    expect(cutFabric(curtain, { width: 1400, repeat: 640, railroad: false }, 2, 3000, 2700)).toMatchObject({ drop: 3200, metres: 16 })
  })
  it('turns wide fabric when its width covers the height', () => {
    expect(cutFabric(curtain, { width: 3000, repeat: 0, railroad: true }, 2, 3000, 2700)).toMatchObject({ widths: 1, metres: 6.2, railroaded: true })
    expect(cutFabric(curtain, { width: 3000, repeat: 0, railroad: true }, 2, 3000, 2800).railroaded).toBe(false)
  })
})

describe('line price', () => {
  it('adds options to the grid price', () => {
    const base = defaultInput(cat, 'roller', 1500, 1500)
    const plain = priceLine(cat, base), motor = priceLine(cat, { ...base, options: { ...base.options, control: 'motor', cassette: 'square' } })
    expect(plain.unitPrice).toBe(Math.round(38 + 24 * 2.25) * 100 + 2500)
    expect(motor.unitPrice - plain.unitPrice).toBe(14500 + 2400)
  })
  it('prices a sewn curtain from metres, making, lining and track', () => {
    const i = { ...defaultInput(cat, 'curtain', 3000, 2700), liningId: 'standard' }
    const c = priceLine(cat, i)
    expect(c.problems).toEqual([])
    expect(c.unitPrice).toBe(Math.round(14.8 * 3200) + 5 * 2200 + Math.round(14.8 * 700) + 3 * 1400 + 2500)
    expect(c.breakdown.reduce((n, r) => n + r.amount, 0)).toBe(c.unitPrice)
  })
  it('bills the minimum area', () => {
    expect(priceLine(cat, { ...defaultInput(cat, 'wood', 500, 600), options: { fit: 'self' } }).unitPrice).toBe(9200)
  })
  it('reports sizes and options that cannot be made', () => {
    expect(priceLine(cat, defaultInput(cat, 'roller', 3100, 1500)).problems.length).toBeGreaterThan(0)
    const i = defaultInput(cat, 'roller', 2400, 1500)
    expect(priceLine(cat, { ...i, options: { ...i.options, control: 'spring' } }).problems[0].en).toContain('210 cm')
    expect(priceLine(cat, { ...i, options: {} }).problems.length).toBe(2)
  })
  it('never sells below cost in the sample catalog', () => {
    for (const p of cat.products) { const c = priceLine(cat, defaultInput(cat, p.id, 1500, 1500)); expect(c.unitCost).toBeLessThan(c.unitPrice) }
    expect((cat.products.find(p => p.id === 'curtain') as SewnProduct).headings.length).toBe(3)
  })
})

describe('price sheets', () => {
  it('reads numbers the way suppliers write them', () => {
    expect(['1,250.50', '$ 90', '120 cm', '١٢٠', '12,5', '', 'A2', '3-4'].map(readNumber)).toEqual([1250.5, 90, 120, 120, 12.5, null, null, null])
  })
  it('finds several titled tables in one sheet', () => {
    const rows = parseCsv('Roller A,,\nW/H,60,90,120\n100,10,20,30\n150,15,25,n/a\n\nRoller B\n,60,90\n100,11,21\n150,16,26\nNotes,,')
    const t = findTables(rows)
    expect(t.map(x => x.title)).toEqual(['Roller A', 'Roller B'])
    expect(t[0]).toMatchObject({ across: [60, 90, 120], down: [100, 150], cells: [[10, 20, 30], [15, 25, null]] })
    expect(transpose(t[1]).cells).toEqual([[11, 16], [21, 26]])
    expect(guessUnit(t[0])).toBe('cm')
  })
  it('does not take ordinary lists for price tables', () => expect(findTables([['Item', 'Qty', 'Price'], ['Hook', '2', '5'], ['Rail', '3', '9']])).toEqual([]))
  it('handles quotes and semicolons', () => expect(parseCsv('a;"b;""c"""\n1;2')).toEqual([['a', 'b;"c"'], ['1', '2']]))
})
