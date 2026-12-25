import { MemoryStore } from '@sys/core'
import { expect, it } from 'vitest'
import { NO_HOURS, type Catalog } from '../src/system/catalog'
import { engineer, priceLine } from '../src/system/engine'
import { readCatalog } from '../src/system/methods'
import { seedDemo } from '../src/system/seed'

const store = new MemoryStore()
seedDemo(store, new Date(2026, 11, 23, 9))
const cat: Catalog = readCatalog(store, 'demo')

it('adds labour and extras to the equipment price', () => {
  // Camera 260.00, extras 4% + 2%, installation 1.25 h at 65, programming 0.25 h at 110.
  const c = priceLine(cat, { type: 'item', itemId: 'camera', owned: false, hours: null })
  expect(c.unitPrice).toBe(26000 + 1040 + 520 + 8125 + 2750)
  expect(c.unitCost).toBe(15800 + 790 + 395 + 4000 + 1500)
  expect(c.materials).toHaveLength(1)
})
it('charges only the work for equipment the customer owns', () => {
  const c = priceLine(cat, { type: 'item', itemId: 'tv65', owned: true, hours: { ...NO_HOURS, install: 2 } })
  expect(c.unitPrice).toBe(13000)
  expect(c.materials).toHaveLength(0)
})
it('takes a package saving off equipment, not off labour', () => {
  const full = priceLine({ ...cat, bundles: cat.bundles.map(b => ({ ...b, discountPct: 0 })) }, { type: 'bundle', bundleId: 'bguard' })
  const c = priceLine(cat, { type: 'bundle', bundleId: 'bguard' })
  const gear = 26000 * 2 + 24000 + 33000 + 52000
  expect(full.unitPrice - c.unitPrice).toBe(gear * 0.05 * 1.06)
  expect(c.unitPrice).toBe(c.breakdown.reduce((n, r) => n + r.amount, 0))
})
it('prices a service plan by the month and reports removed equipment', () => {
  expect(priceLine(cat, { type: 'plan', planId: 'plus', months: 12 }).unitPrice).toBe(72000)
  expect(priceLine(cat, { type: 'item', itemId: 'gone', owned: false, hours: null }).problems).toHaveLength(1)
  expect(priceLine({ ...cat, items: cat.items.filter(i => i.id !== 'lock') }, { type: 'bundle', bundleId: 'bguard' }).problems).toHaveLength(1)
})
it('compares what the equipment needs with what it provides', () => {
  const l = (input: unknown, qty = 1) => ({ room: 'r', qty, status: 'included' as const, input })
  const r = engineer(cat, [l({ type: 'item', itemId: 'camera', owned: false, hours: null }, 9), l({ type: 'item', itemId: 'switch8', owned: false, hours: null })])
  expect(r.checks.map(c => [c.need, c.have, c.ok])).toEqual([[1, 0, false], [9, 8, false], [117, 70, false]])
  expect(r.btu).toBe(68)
})
