import { AppError } from './base'
import type { Calc, Line, Order, Quote, QuoteState, QuoteVersion } from './model'
import { can } from './permissions'
import type { AuthedCtx } from './api'
import { computeTotals } from './totals'

export const latest = <I>(q: Quote<I>) => q.versions[q.versions.length - 1]
/** What the customer's link shows: the newest version that was ever sent. */
export const published = <I>(q: Quote<I>) => q.versions.findLast(v => v.status !== 'draft')
export const isExpired = (v: QuoteVersion, today: string) => v.status === 'sent' && !!v.validUntil && v.validUntil < today
export function stateOf(v: QuoteVersion, today: string): QuoteState {
  if (isExpired(v, today)) return 'expired'
  return v.status === 'sent' && v.viewedAt ? 'viewed' : v.status
}
export const versionTotals = (v: QuoteVersion) => computeTotals(
  v.lines.map(l => ({ ...l, unitPrice: l.calc.unitPrice, unitCost: l.calc.unitCost })), v.discount, v.rules, v.picked)

export const hideCosts = (c: Calc): Calc => ({ ...c, unitCost: 0, breakdown: c.breakdown.map(b => ({ ...b, cost: 0 })), materials: [] })
const noCost = <T extends { cost: number; margin: number; marginPct: number }>(t: T): T => ({ ...t, cost: 0, margin: 0, marginPct: 0 })

export function quoteFor(ctx: AuthedCtx, q: Quote): Quote {
  if (can(ctx.user.role, 'costs')) return q
  return { ...q, versions: q.versions.map(v => ({ ...v, lines: v.lines.map(l => ({ ...l, input: zeroed(l.input, ['cost']), calc: hideCosts(l.calc) })) })) }
}
export const totalsFor = (ctx: AuthedCtx, v: QuoteVersion) => can(ctx.user.role, 'costs') ? versionTotals(v) : noCost(versionTotals(v))

const withoutCost = (input: unknown) => {
  if (!input || typeof input !== 'object') return input
  const { cost: _, ...rest } = input as { cost?: unknown }
  return rest
}
/** Staff keep the shape of the input, so the line still opens in the editor, with zero in place of hidden money. */
const zeroed = (input: unknown, keys: string[]) => {
  if (!input || typeof input !== 'object') return input
  return Object.fromEntries(Object.entries(input).map(([k, x]) => [k, keys.includes(k) && typeof x === 'number' ? 0 : x]))
}
/** Someone who cannot see costs cannot change one either: a saved line keeps the cost it had. */
export function keepCost(ctx: AuthedCtx, input: unknown, old: unknown) {
  if (can(ctx.user.role, 'costs') || !input || typeof input !== 'object' || !('cost' in input)) return input
  const before = old && typeof old === 'object' && 'cost' in old ? old.cost : 0
  return { ...input, cost: before }
}
/** Customers never see internal lines, costs, suppliers or staff notes on a line. */
export const publicLines = (lines: Line[], publicInput: (input: any) => unknown = withoutCost) => lines.filter(l => l.status !== 'internal' && l.status !== 'draft').map(l => ({
  id: l.id, room: l.room, qty: l.qty, status: l.status, title: l.calc.title, specs: l.calc.specs.filter(s => !s.staff), unitPrice: l.calc.unitPrice, input: publicInput(l.input),
}))

export function orderFor(ctx: AuthedCtx, o: Order): Order {
  const { role } = ctx.user
  if (can(role, 'costs')) return o
  const lines = o.lines.map(l => ({ ...l, input: zeroed(l.input, ['cost']), calc: hideCosts(l.calc) }))
  if (can(role, 'sales')) return { ...o, lines, totals: noCost(o.totals) }
  // The workshop needs sizes and materials, not money.
  const zero = { subtotal: 0, discount: 0, net: 0, tax: 0, total: 0, deposit: 0, cost: 0, margin: 0, marginPct: 0 }
  return { ...o, totals: zero, payments: [], lines: o.lines.map(l => ({ ...l, input: zeroed(l.input, ['cost', 'price']), calc: { ...l.calc, unitPrice: 0, unitCost: 0, breakdown: [] } })) }
}

/** Reads a record of the caller's company, and of the caller alone if they only see their own. */
export function owned<T extends { id: string; companyId: string; ownerId?: string | null }>(ctx: AuthedCtx, coll: string, id: string, teamWide = false): T {
  const r = ctx.store.get<T>(coll, id)
  if (!r || r.companyId !== ctx.company.id) throw new AppError('not_found', 404)
  if (!teamWide && 'ownerId' in r && !can(ctx.user.role, 'sales.all') && r.ownerId !== ctx.user.id) throw new AppError('not_found', 404)
  return r
}
export const mine = <T extends { ownerId: string | null }>(ctx: AuthedCtx, list: T[]) =>
  can(ctx.user.role, 'sales.all') ? list : list.filter(r => r.ownerId === ctx.user.id)
