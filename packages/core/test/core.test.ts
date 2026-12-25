import { describe, expect, it } from 'vitest'
import { MemoryStore, computeTotals, currencyDigits, formatMoney, publicLines, toMinor, type PricedLine } from '../src/index'

const l = (id: string, unitPrice: number, qty = 1, status: PricedLine['status'] = 'included', unitCost = 0): PricedLine => ({ id, unitPrice, qty, status, unitCost })
const none = { kind: 'pct', value: 0 } as const

describe('totals', () => {
  it('counts options only when picked, and internal lines only as cost', () => {
    const lines = [l('a', 1000, 2, 'included', 600), l('b', 500, 1, 'optional', 200), l('c', 900, 1, 'draft', 900), l('d', 700, 1, 'internal', 300)]
    const rules = { taxPct: 10, taxInclusive: false, depositPct: 50 }
    expect(computeTotals(lines, none, rules)).toMatchObject({ subtotal: 2000, tax: 200, total: 2200, deposit: 1100, cost: 1500, margin: 500 })
    expect(computeTotals(lines, none, rules, ['b', 'c'])).toMatchObject({ subtotal: 2500, cost: 1700 })
  })
  it('takes tax out of inclusive prices after the discount', () => {
    expect(computeTotals([l('a', 12000)], { kind: 'amount', value: 500 }, { taxPct: 15, taxInclusive: true, depositPct: 0 })).toMatchObject({ total: 11500, tax: 1500, net: 10000 })
  })
  it('never discounts below zero', () => expect(computeTotals([l('a', 100)], { kind: 'amount', value: 900 }, { taxPct: 5, taxInclusive: false, depositPct: 0 }).total).toBe(0))
})
it('knows currencies with three decimals', () => {
  expect(currencyDigits('JOD')).toBe(3)
  expect(toMinor(1.255, 'JOD')).toBe(1255)
  expect(formatMoney(1255, 'JOD')).toContain('1.255')
})
it('rolls back a failed group of writes', () => {
  const s = new MemoryStore()
  expect(() => s.atomic(() => { s.put('x', { id: '1', companyId: 'c' }); throw new Error('no') })).toThrow()
  expect(s.get('x', '1')).toBeUndefined()
})
it('keeps a typed cost out of what customers read', () => {
  const calc = { title: { ar: '', en: 'x' }, unitPrice: 10, unitCost: 4, breakdown: [], specs: [], problems: [], materials: [] }
  const line = { id: 'a', room: '', qty: 1, status: 'included' as const, note: '', input: { type: 'custom', price: 10, cost: 4 }, calc }
  expect(publicLines([line])[0].input).toEqual({ type: 'custom', price: 10 })
  expect(publicLines([line], i => ({ type: i.type }))[0].input).toEqual({ type: 'custom' })
})
