import { pct, type Calc, type Line, type Text } from '@sys/core'
import { NO_HOURS, PHASE, PHASES, type Catalog, type Hours, type Item, type Phase, type Tech } from './catalog'
import type { LineInput } from './input'

const T = (ar: string, en: string): Text => ({ ar, en })
const same = (s: string) => T(s, s)
/** Keeps mixed Arabic and Latin names from swapping places in a list. */
export const isolate = (s: string) => `\u2068${s}\u2069`
const r2 = (n: number) => Math.round(n * 100) / 100

/** The catalog items inside a line. Work, plans and free lines have none. */
export function partsOf(cat: Pick<Catalog, 'items' | 'bundles'>, input: LineInput): { item: Item; qty: number }[] {
  const list = input.type === 'item' ? [{ itemId: input.itemId, qty: 1 }] : input.type === 'bundle' ? cat.bundles.find(b => b.id === input.bundleId)?.parts ?? [] : []
  return list.flatMap(p => { const item = cat.items.find(i => i.id === p.itemId); return item ? [{ item, qty: p.qty }] : [] })
}
export function tradeOf(cat: Pick<Catalog, 'items' | 'bundles'>, input: LineInput) {
  if (input.type === 'item') return cat.items.find(i => i.id === input.itemId)?.tradeId ?? ''
  if (input.type === 'bundle') return cat.bundles.find(b => b.id === input.bundleId)?.tradeId ?? ''
  return input.type === 'plan' ? 'plan' : input.tradeId
}

/** Prices one line. Rows are tagged 'equipment', 'extra', 'plan', 'other' or a kind of labour. */
export function priceLine(cat: Catalog, input: LineInput): Calc {
  const out: Calc = { title: same(''), unitPrice: 0, unitCost: 0, breakdown: [], specs: [], materials: [], problems: [] }
  const add = (tag: string, label: Text, qty: number, unit: string, rate: number, amount: number, cost: number) => out.breakdown.push({ label, qty, unit, rate, amount, cost, tag })
  const spec = (label: Text, value: Text, staff?: boolean) => out.specs.push(staff ? { label, value, staff } : { label, value })
  const problem = (ar: string, en: string) => out.problems.push(T(ar, en))
  const total = (tags: readonly string[], k: 'amount' | 'cost') => out.breakdown.filter(r => tags.includes(r.tag!)).reduce((n, r) => n + r[k], 0)
  const labour = (h: Hours) => {
    for (const p of PHASES) if (h[p] > 0) { const x = cat.rates.labour[p]; add(p, PHASE[p], r2(h[p]), 'h', x.price, Math.round(h[p] * x.price), Math.round(h[p] * x.cost)) }
  }
  const extras = () => {
    for (const x of cat.rates.extras) {
      const base = x.on === 'equipment' ? ['equipment'] : PHASES
      const amount = pct(total(base, 'amount'), x.pct), cost = pct(total(base, 'cost'), x.costPct)
      if (amount || cost) add('extra', x.name, x.pct, '%', total(base, 'amount'), amount, cost)
    }
  }

  if (input.type === 'custom') {
    out.title = same(input.title)
    add('other', out.title, 1, 'pc', input.price, input.price, input.cost)
  } else if (input.type === 'work') {
    out.title = same(input.title)
    labour({ ...NO_HOURS, [input.phase]: input.hours })
    extras()
    spec(T('نوع العمل', 'Kind of work'), PHASE[input.phase])
    spec(T('الساعات', 'Hours'), T(`${input.hours} ساعة`, `${input.hours} h`))
  } else if (input.type === 'plan') {
    const p = cat.plans.find(x => x.id === input.planId)
    if (!p?.active) problem('باقة الصيانة موقوفة أو محذوفة', 'This service plan is switched off or removed')
    if (p) {
      out.title = p.name
      add('plan', p.name, input.months, 'mo', p.monthly, input.months * p.monthly, input.months * p.cost)
      spec(T('المدة', 'Length'), T(`${input.months} شهر`, `${input.months} months`))
      spec(T('زيارات دورية', 'Check-up visits'), T(`${p.visitsPerYear} بالسنة`, `${p.visitsPerYear} a year`))
      spec(T('سرعة الرد', 'Reply time'), T(`خلال ${p.replyHours} ساعة`, `within ${p.replyHours} hours`))
    }
  } else {
    const parts = partsOf(cat, input)
    const bundle = input.type === 'bundle' ? cat.bundles.find(b => b.id === input.bundleId) : undefined
    const gone = input.type === 'item' ? !parts.length : !bundle || parts.length < bundle.parts.length
    if (gone) problem('في جهاز محذوف من الكتالوج', 'Equipment on this line is no longer in the catalog')
    if ((bundle && !bundle.active) || parts.some(p => !p.item.active)) problem('في جهاز موقوف من الكتالوج', 'Equipment on this line is switched off')
    const free = input.type === 'item' && input.owned
    out.title = bundle?.name ?? parts[0]?.item.name ?? T('جهاز محذوف', 'Removed item')
    if (free) add('equipment', T('الجهاز من عند الزبون', 'Equipment supplied by the customer'), 1, 'pc', 0, 0, 0)
    else {
      for (const { item, qty } of parts) {
        add('equipment', item.name, qty, 'pc', item.price, item.price * qty, item.cost * qty)
        out.materials.push({ supplierId: item.supplierId, label: T(`${item.name.ar || item.name.en}، ${item.brand} ${item.sku}`, `${item.name.en || item.name.ar}, ${item.brand} ${item.sku}`), qty, unit: 'pc' })
      }
      if (bundle?.discountPct) { const full = total(['equipment'], 'amount'); add('equipment', T('توفير الباقة', 'Package saving'), bundle.discountPct, '%', full, -pct(full, bundle.discountPct), 0) }
    }
    const h = { ...NO_HOURS }
    for (const { item, qty } of parts) for (const p of PHASES) h[p] += (input.type === 'item' && input.hours ? input.hours : item.hours)[p] * qty
    labour(h)
    extras()
    if (input.type === 'item' && parts[0]) {
      const { item } = parts[0]
      spec(T('الموديل', 'Model'), same(`${item.brand} ${item.sku}`.trim()))
      if (free) spec(T('الجهاز', 'Equipment'), T('من عندك، علينا التركيب', 'Yours, we install it'))
      else if (item.warrantyMonths) spec(T('الكفالة', 'Warranty'), T(`كفالة ${item.warrantyMonths} شهر`, `${item.warrantyMonths}-month warranty`))
    } else if (parts.length) spec(T('بتشمل', 'Contains'), T(parts.map(p => isolate(`${p.qty} × ${p.item.name.ar || p.item.name.en}`)).join('، '), parts.map(p => isolate(`${p.qty} × ${p.item.name.en || p.item.name.ar}`)).join(', ')))
    const worked = PHASES.filter(p => h[p] > 0)
    if (worked.length) spec(T('ساعات العمل', 'Labour hours'), T(worked.map(p => `${PHASE[p].ar} ${r2(h[p])}`).join('، '), worked.map(p => `${PHASE[p].en} ${r2(h[p])}`).join(', ')), true)
  }
  out.unitPrice = out.breakdown.reduce((n, r) => n + r.amount, 0)
  out.unitCost = out.breakdown.reduce((n, r) => n + r.cost, 0)
  return out
}

/** Hours sold for each kind of work, read from the saved prices. */
export function soldHours(lines: Line[]) {
  const h: Hours = { ...NO_HOURS }
  for (const l of lines) for (const r of l.calc.breakdown) if (PHASES.includes(r.tag as Phase)) h[r.tag as Phase] += r.qty * l.qty
  for (const p of PHASES) h[p] = r2(h[p])
  return h
}

const BTU_PER_WATT = 3.412
export interface Check { ok: boolean; label: Text; need: number; have: number; unit: string }
/** Adds up power, heat, rack space and network for a project, and compares needs with what its own equipment provides. */
export function engineer(cat: Catalog, lines: Pick<Line, 'room' | 'qty' | 'input' | 'status'>[]) {
  const sum: Tech = { watts: 0, units: 0, unitsOut: 0, ports: 0, portsOut: 0, poe: 0, poeOut: 0 }
  const rooms = new Map<string, number>()
  for (const l of lines) for (const { item, qty } of partsOf(cat, l.input as LineInput)) {
    const n = qty * l.qty
    for (const k of Object.keys(sum) as (keyof Tech)[]) sum[k] += item.tech[k] * n
    if (item.tech.watts) rooms.set(l.room, (rooms.get(l.room) ?? 0) + item.tech.watts * n)
  }
  const checks: Check[] = []
  const check = (label: Text, need: number, have: number, unit: string) => { if (need > 0) checks.push({ ok: need <= have, label, need: r2(need), have: r2(have), unit }) }
  check(T('مكان بالخزانة', 'Rack space'), sum.units, sum.unitsOut, 'U')
  check(T('منافذ شبكة', 'Network ports'), sum.ports, sum.portsOut, '')
  check(T('كهرباء عبر كبل الشبكة (PoE)', 'Power over network cable (PoE)'), sum.poe, sum.poeOut, 'W')
  return { watts: Math.round(sum.watts), btu: Math.round(sum.watts * BTU_PER_WATT), checks, rooms: [...rooms].map(([room, watts]) => ({ room, watts: Math.round(watts) })).sort((a, b) => b.watts - a.watts) }
}
export type Engineering = ReturnType<typeof engineer>
