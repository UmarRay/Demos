import { pct, type Money } from './money'

/**
 * included: counted. optional: shown, counted only when the customer picks it.
 * draft: unfinished, blocks sending. internal: a cost only staff can see.
 */
export type LineStatus = 'included' | 'optional' | 'draft' | 'internal'

export interface PricedLine { id: string; qty: number; status: LineStatus; unitPrice: Money; unitCost: Money }
export interface Discount { kind: 'pct' | 'amount'; value: number }
export interface PriceRules { taxPct: number; taxInclusive: boolean; depositPct: number }
export interface Totals {
  subtotal: Money; discount: Money; net: Money; tax: Money; total: Money; deposit: Money
  cost: Money; margin: Money; marginPct: number
}

export function computeTotals(lines: PricedLine[], discount: Discount, rules: PriceRules, picked: string[] = []): Totals {
  const counted = lines.filter(l => l.status === 'included' || (l.status === 'optional' && picked.includes(l.id)))
  const subtotal = counted.reduce((s, l) => s + l.unitPrice * l.qty, 0)
  const cost = [...counted, ...lines.filter(l => l.status === 'internal')].reduce((s, l) => s + l.unitCost * l.qty, 0)
  const wanted = discount.kind === 'pct' ? pct(subtotal, discount.value) : Math.round(discount.value)
  const off = Math.min(Math.max(wanted, 0), subtotal)
  const after = subtotal - off
  const tax = rules.taxInclusive ? after - Math.round(after / (1 + rules.taxPct / 100)) : pct(after, rules.taxPct)
  const total = rules.taxInclusive ? after : after + tax
  const net = total - tax
  const margin = net - cost
  return {
    subtotal, discount: off, net, tax, total, deposit: pct(total, rules.depositPct),
    cost, margin, marginPct: net > 0 ? (margin / net) * 100 : 0,
  }
}

/** The discount as a percentage of the subtotal, whichever way it was typed. */
export function discountPct(discount: Discount, subtotal: Money) {
  if (discount.kind === 'pct') return discount.value
  return subtotal > 0 ? (discount.value / subtotal) * 100 : 0
}
