import {
  AppError, addDays, dayOf, published, randomId, stateOf,
  type AuthedCtx, type Company, type Ctx, type Order, type Quote, type QuoteVersion, type Store, type Text,
} from '@sys/core'
import type { Rental, Rules, WeddingEvent } from './catalog'
import { defaultRules } from './catalog'
import type { LineInput } from './input'

export const readRules = (store: Store, companyId: string) => store.get<Rules>('rules', companyId) ?? defaultRules(companyId)
export const day = (iso: string, n: number) => dayOf(addDays(new Date(`${iso}T12:00`), n))

export function newEvent(quote: Quote, rules: Rules, given: Partial<WeddingEvent> = {}): WeddingEvent {
  const e: WeddingEvent = {
    id: quote.id, companyId: quote.companyId, customerId: quote.customerId, kind: 'wedding', date: '', time: '19:00', venue: '', guests: 0,
    style: '', palette: [], images: [], timeline: [], later: rules.later, ...given,
    tasks: given.tasks ?? rules.tasks.map(t => ({ id: randomId(), text: t.text, due: '', done: false })),
  }
  return datedTasks(e, rules)
}
/** The company's standard tasks move with the event. Tasks written by hand keep their own day. */
export const datedTasks = (e: WeddingEvent, rules: Rules): WeddingEvent => ({
  ...e, tasks: e.tasks.map(t => { const std = rules.tasks.find(x => x.text === t.text); return std && e.date ? { ...t, due: day(e.date, -std.days) } : t }),
})

/** One quote with its event and, once approved, its order. */
interface Job { quote: Quote; event?: WeddingEvent; order?: Order }
export function jobs(ctx: Ctx, companyId: string): Job[] {
  const events = new Map(ctx.store.list<WeddingEvent>('events', companyId).map(e => [e.id, e]))
  const orders = new Map(ctx.store.list<Order>('orders', companyId).map(o => [o.quoteId, o]))
  return ctx.store.list<Quote>('quotes', companyId).map(quote => ({ quote, event: events.get(quote.id), order: orders.get(quote.id) }))
}
const openVersion = (q: Quote, today: string): QuoteVersion | undefined => {
  const v = published(q)
  return v && ['sent', 'viewed'].includes(stateOf(v, today)) ? v : undefined
}

export interface Usage { booked: number; pending: number }
/**
 * How many of each rental are out around one day. Booked: approved orders. Pending: quotes still waiting for an answer.
 * Each counts from the day it leaves to the day it is back; the busiest day of that span is what matters.
 */
export function rentalUse(all: Job[], rules: Rules, date: string, today: string, except?: string): Map<string, Usage> {
  const from = day(date, -rules.outDays), to = day(date, rules.backDays)
  const perDay = new Map<string, Map<string, Usage>>()
  for (const { quote, event, order } of all) {
    if (!event?.date || quote.id === except) continue
    const lines = order?.lines ?? openVersion(quote, today)?.lines
    if (!lines) continue
    const out = day(event.date, -rules.outDays)
    const due = day(event.date, rules.backDays)
    const back = event.returned && event.returned.at < due ? event.returned.at : due
    if (back < from || out > to) continue
    for (let d = out > from ? out : from; d <= to && d <= back; d = day(d, 1)) {
      const map = perDay.get(d) ?? new Map<string, Usage>()
      perDay.set(d, map)
      for (const l of lines) {
        const i = l.input as LineInput
        if (i.type !== 'rental' || l.status === 'draft') continue
        const u = map.get(i.rentalId) ?? { booked: 0, pending: 0 }
        u[order ? 'booked' : 'pending'] += l.qty
        map.set(i.rentalId, u)
      }
    }
  }
  const worst = new Map<string, Usage>()
  for (const map of perDay.values()) for (const [id, u] of map) {
    const w = worst.get(id) ?? { booked: 0, pending: 0 }
    worst.set(id, { booked: Math.max(w.booked, u.booked), pending: Math.max(w.pending, u.pending) })
  }
  return worst
}

/** 'shop' orders are made in the workshop and do not take one of the day's event places. */
export const bookedOn = (all: Job[], date: string, except?: string) => all.filter(j => j.order && j.event?.date === date && j.event.kind !== 'shop' && j.quote.id !== except).length
export function dayState(all: Job[], rules: Rules, date: string, today: string): 'past' | 'blocked' | 'full' | 'free' {
  if (date < today) return 'past'
  if (rules.blocked.includes(date)) return 'blocked'
  return bookedOn(all, date) >= rules.eventsPerDay ? 'full' : 'free'
}

export interface Warning { kind: 'date' | 'day' | 'stock' | 'season'; text: Text }
/** What could go wrong with this event as it is quoted now. */
export function warningsFor(ctx: AuthedCtx, q: Quote, e: WeddingEvent | undefined, lines: { status: string; qty: number; input: unknown; calc: QuoteVersion['lines'][number]['calc'] }[]): Warning[] {
  if (!e?.date) return [{ kind: 'date', text: { ar: 'حدد تاريخ الحفل لنفحص القطع المتوفرة ومواسم الورد.', en: 'Set the event date to check rentals and flower seasons.' } }]
  const out: Warning[] = []
  const rules = readRules(ctx.store, ctx.company.id), all = jobs(ctx, ctx.company.id), today = dayOf(ctx.now)
  if (e.kind !== 'shop') {
    const others = bookedOn(all, e.date, q.id)
    if (rules.blocked.includes(e.date)) out.push({ kind: 'day', text: { ar: 'هاليوم مسكّر بالتقويم.', en: 'This day is blocked in the calendar.' } })
    else if (others >= rules.eventsPerDay) out.push({ kind: 'day', text: { ar: `هاليوم مليان: ${others} حفلات مؤكدة.`, en: `This day is full: ${others} confirmed events.` } })
  }
  const need = new Map<string, number>(), refs = new Set<string>()
  for (const l of lines) {
    const i = l.input as LineInput
    if (i.type === 'rental' && l.status !== 'draft') need.set(i.rentalId, (need.get(i.rentalId) ?? 0) + l.qty)
    for (const m of l.calc.materials) if (m.ref) refs.add(m.ref)
  }
  const use = rentalUse(all, rules, e.date, today, q.id)
  for (const [id, n] of need) {
    const r = ctx.store.get<Rental>('rentals', id)
    if (!r) continue
    const { booked, pending } = use.get(id) ?? { booked: 0, pending: 0 }
    const free = Math.max(0, r.stock - booked)
    if (n > free) out.push({ kind: 'stock', text: { ar: `${r.name.ar || r.name.en}: لازم ${n} والمتوفر ${free}.`, en: `${r.name.en || r.name.ar}: ${n} needed, ${free} free.` } })
    else if (n > free - pending) out.push({ kind: 'stock', text: { ar: `${r.name.ar || r.name.en}: بتكفي هلأ، بس في عرض تاني ناطر جواب طالب ${pending}.`, en: `${r.name.en || r.name.ar}: enough for now, but another open quote asks for ${pending}.` } })
  }
  const month = Number(e.date.slice(5, 7))
  for (const ref of refs) {
    const g = ctx.store.get<{ id: string; companyId: string; name: Text; months: number[] }>('ingredients', ref)
    if (g?.months.length && !g.months.includes(month)) out.push({ kind: 'season', text: { ar: `${g.name.ar || g.name.en} مو بموسمه بهالشهر.`, en: `${g.name.en || g.name.ar} is out of season that month.` } })
  }
  return out
}

/** Finds the quote behind a customer's link, the way the shared quote page does. */
export function byToken(ctx: Ctx, token: string) {
  const quote = ctx.store.findBy<Quote>('quotes', 'token', token)
  const v = quote && published(quote)
  const company = quote && ctx.store.get<Company>('companies', quote.companyId)
  if (!quote || !v || !company?.active) throw new AppError('not_found', 404)
  return { quote, v, company, order: ctx.store.list<Order>('orders', company.id).find(o => o.quoteId === quote.id) }
}
