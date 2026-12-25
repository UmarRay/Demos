import type { Ctx, Order, Supplier } from '@sys/core'
import type { Buy, BuyItem, Ingredient } from './catalog'
import { day, jobs } from './events'

export interface Need extends Omit<BuyItem, 'paid'> { supplierId: string; need: number; events: { order: string; date: string; qty: number }[] }
const tidy = (n: number) => Math.round(n * 100) / 100

/** Material that approved events between two days still need, waste included and rounded up to whole packs. */
export function needs(ctx: Ctx, companyId: string, from: string, to: string): Need[] {
  const ingredients = new Map(ctx.store.list<Ingredient>('ingredients', companyId).map(g => [g.id, g]))
  const bought = ctx.store.list<Buy>('buys', companyId).flatMap(b => b.items)
  const covered = (ref: string, orderId: string) => bought.some(i => i.ref === ref && Object.hasOwn(i.by, orderId))
  const out = new Map<string, Need>()
  for (const { order, event } of jobs(ctx, companyId)) {
    if (!order || !event?.date || event.date < from || event.date > to || order.stage === 'installed') continue
    for (const l of order.lines) for (const m of l.calc.materials) {
      const g = m.ref ? ingredients.get(m.ref) : undefined
      if (!g || covered(g.id, order.id)) continue
      const n = out.get(g.id) ?? { ref: g.id, supplierId: g.supplierId, label: g.name, unit: g.unit, pack: g.pack, packs: 0, est: 0, need: 0, by: {}, events: [] }
      n.by[order.id] = (n.by[order.id] ?? 0) + m.qty * l.qty * (1 + g.waste / 100)
      out.set(g.id, n)
      if (!n.events.some(e => e.order === order.number)) n.events.push({ order: order.number, date: event.date, qty: 0 })
      n.events.find(e => e.order === order.number)!.qty = tidy(n.by[order.id])
    }
  }
  for (const n of out.values()) {
    for (const k of Object.keys(n.by)) n.by[k] = tidy(n.by[k])
    n.need = tidy(Object.values(n.by).reduce((a, b) => a + b, 0))
    n.packs = Math.ceil(n.need / n.pack - 1e-9)
    n.est = Math.round(n.packs * n.pack * ingredients.get(n.ref)!.cost)
    n.events.sort((a, b) => a.date.localeCompare(b.date))
  }
  return [...out.values()]
}

/** The same list by supplier, with the last day to order: two days of conditioning plus the supplier's lead time. */
export function bySupplier(ctx: Ctx, companyId: string, list: Need[]) {
  const suppliers = new Map(ctx.store.list<Supplier>('suppliers', companyId).map(s => [s.id, s]))
  return Object.entries(Object.groupBy(list, n => n.supplierId)).map(([supplierId, items]) => {
    const s = suppliers.get(supplierId)
    const first = items!.map(n => n.events[0].date).sort()[0]
    return { supplierId, supplier: s?.name ?? '', items: items!, needBy: day(first, -2), orderBy: day(first, -2 - (s?.leadDays ?? 0)) }
  }).sort((a, b) => a.orderBy.localeCompare(b.orderBy))
}

/** What an order's material really cost: its share of every paid supplier invoice. */
export function paidFor(buys: Buy[], order: Order): Map<string, number> {
  const out = new Map<string, number>()
  for (const b of buys) for (const i of b.items) {
    const mine = i.by[order.id]
    if (!mine || i.paid === null) continue
    const all = Object.values(i.by).reduce((n, x) => n + x, 0)
    out.set(i.ref, (out.get(i.ref) ?? 0) + Math.round((i.paid * mine) / all))
  }
  return out
}
