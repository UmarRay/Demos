import { pct, type BreakdownRow, type Calc, type Money, type SpecRow, type Text } from '@sys/core'
import type { Catalog, GroupRole } from './catalog'
import type { Design, LineInput, Look, Sides, StandInput } from './input'
import { layout, wallLength } from './layout'

const T = (ar: string, en: string): Text => ({ ar, en })
export const SIDE_NAMES: Record<Sides, Text> = {
  row: T('جهة مفتوحة', 'One open side'), corner: T('زاوية، جهتين مفتوحين', 'Corner, two open sides'), peninsula: T('ثلاث جهات مفتوحة', 'Three open sides'), island: T('جزيرة مفتوحة من كل الجهات', 'Island, open all round'),
}
export const LOOK_NAMES: Record<Look, Text> = { arch: T('أقواس', 'Arches'), portal: T('بوابة', 'Portal'), slat: T('شرائح', 'Slats'), curve: T('منحنيات', 'Curves'), block: T('كتل', 'Blocks') }
export const m = (mm: number) => `${Number((mm / 1000).toFixed(2))}`
const m2 = (n: number) => Math.round(n * 100) / 100
const each = (qty: number, rate: Money) => Math.round(qty * rate)
export const areaOf = (d: Pick<Design, 'width' | 'depth'>) => m2((d.width * d.depth) / 1e6)

const blank = (title: Text): Calc => ({ title, unitPrice: 0, unitCost: 0, breakdown: [], specs: [], materials: [], problems: [] })
export function priceLine(cat: Catalog, input: LineInput): Calc {
  if (input.type === 'custom') return { ...blank(T(input.title, input.title)), unitPrice: input.price, unitCost: input.cost }
  return priceStand(cat, input)
}

/** The choice that decides how a part of the stand looks. */
export function tagOf(cat: Catalog, d: Design, role: GroupRole) {
  for (const g of cat.options) if (g.role === role) { const c = g.choices.find(x => x.id === d.options[g.id]); if (c) return c.tag }
  return ''
}

/**
 * Stand price = floor area × the build's rate, a step for extra height, every piece on the floor,
 * then finishes and services by stand, floor area or wall area. Percentages count on everything before them.
 */
function priceStand(cat: Catalog, { design: d, event, handover }: StandInput): Calc {
  const build = cat.builds.find(b => b.id === d.buildId)
  const out = blank(build ? T(`ستاند ${build.name.ar || build.name.en}`, `${build.name.en || build.name.ar} stand`) : T('ستاند', 'Stand'))
  const rows: BreakdownRow[] = out.breakdown
  const problem = (ar: string, en: string) => out.problems.push(T(ar, en))
  const add = (label: Text, qty: number, unit: string, rate: Money, amount: Money, cost: Money) => rows.push({ label, qty, unit, rate, amount, cost })
  const spec = (label: Text, value: Text, staff?: boolean) => (out.specs as SpecRow[]).push(staff ? { label, value, staff } : { label, value })
  const buy = (supplierId: string, label: Text, qty: number, unit: string) => { if (supplierId) out.materials.push({ supplierId, label, qty, unit }) }
  const area = areaOf(d)
  const wall = m2((wallLength(d) * d.height) / 1e6)

  spec(T('المقاس', 'Size'), T(`${m(d.width)} × ${m(d.depth)} م، ${area} م²`, `${m(d.width)} × ${m(d.depth)} m, ${area} m²`))
  spec(T('الجهات المفتوحة', 'Open sides'), SIDE_NAMES[d.sides])
  spec(T('الارتفاع', 'Height'), T(`${m(d.height)} م`, `${m(d.height)} m`))
  spec(T('الطابع', 'Style'), LOOK_NAMES[d.look])
  if (event) spec(T('المعرض', 'Show'), T(event, event))
  if (handover) spec(T('تسليم الستاند', 'Handover'), T(handover, handover))

  if (!build) problem('اختار نوع البناء', 'Choose a build type')
  else {
    if (!build.active) problem('نوع البناء موقوف من الكتالوج', 'This build type is switched off')
    if (d.height > build.maxH) problem(`${build.name.ar}: أعلى ارتفاع ${m(build.maxH)} م`, `${build.name.en}: up to ${m(build.maxH)} m high`)
    const billed = Math.max(area, build.minM2)
    add(billed > area ? T(`${build.name.ar}، أقل مساحة محسوبة`, `${build.name.en}, minimum billed area`) : build.name, billed, 'm2', build.perM2, each(billed, build.perM2), each(billed, build.costPerM2))
    buy(build.supplierId, T(`هيكل ${build.name.ar} ${m(d.width)}×${m(d.depth)}×${m(d.height)} م`, `${build.name.en} structure ${m(d.width)}×${m(d.depth)}×${m(d.height)} m`), 1, 'pc')
    const steps = Math.ceil(Math.max(0, d.height - build.stdH) / 500)
    if (steps && build.stepPct) add(T('ارتفاع زيادة', 'Extra height'), steps * build.stepPct, '%', rows[0].amount, pct(rows[0].amount, steps * build.stepPct), pct(rows[0].cost, steps * build.stepPct))
  }

  const plan = layout(cat, d)
  let watts = 0
  const names: { ar: string[]; en: string[] } = { ar: [], en: [] }
  for (const { id, qty } of d.items) {
    const item = cat.items.find(x => x.id === id)
    if (!item) { problem('في قطعة انحذفت من الكتالوج', 'A piece is no longer in the catalog'); continue }
    if (!item.active) problem(`${item.name.ar}: موقوف من الكتالوج`, `${item.name.en}: switched off`)
    if (item.h > d.height) problem(`${item.name.ar} أعلى من الستاند`, `${item.name.en} is taller than the stand`)
    add(item.name, qty, 'pc', item.price, qty * item.price, qty * item.cost)
    buy(item.supplierId, item.name, qty, 'pc')
    watts += qty * item.watts
    names.ar.push(qty > 1 ? `${item.name.ar} ×${qty}` : item.name.ar); names.en.push(qty > 1 ? `${item.name.en} ×${qty}` : item.name.en)
  }
  if (names.ar.length) spec(T('القطع', 'Pieces'), T(names.ar.join('، '), names.en.join(', ')))
  for (const x of plan.missing) {
    const item = cat.items.find(i => i.id === x.itemId)!
    problem(`ما في مكان لـ ${item.name.ar}${x.count > 1 ? ` ×${x.count}` : ''} مع ممرات مريحة`, `No room for ${item.name.en}${x.count > 1 ? ` ×${x.count}` : ''} with clear walkways`)
  }

  const chosen = cat.options.map(g => ({ g, c: g.choices.find(x => x.id === d.options[g.id]) }))
  // Percentages go last, on the same base, so their order never changes the price.
  for (const late of [false, true]) {
    const base = rows.reduce((n, r) => n + r.amount, 0), baseCost = rows.reduce((n, r) => n + r.cost, 0)
    for (const { g, c } of chosen) {
      if (!c) { if (g.required && !late) problem(`اختار: ${g.name.ar}`, `Choose: ${g.name.en}`); continue }
      if ((c.per === 'pct') !== late) continue
      const label = T(`${g.name.ar}: ${c.name.ar}`, `${g.name.en}: ${c.name.en}`)
      if (!c.price && !c.cost) continue
      if (c.per === 'pct') { add(label, c.price, '%', base, pct(base, c.price), pct(baseCost, c.cost)); continue }
      const qty = c.per === 'stand' ? 1 : c.per === 'm2' ? area : wall
      const unit = c.per === 'stand' ? 'pc' : 'm2'
      if (!qty) continue
      add(label, qty, unit, c.price, each(qty, c.price), each(qty, c.cost))
      buy(g.supplierId, label, qty, unit)
    }
  }
  for (const { g, c } of chosen) if (c) spec(g.name, c.name)
  spec(T('مساحة الحركة', 'Free floor'), T(`${plan.freePct}%`, `${plan.freePct}%`), true)
  if (wall) spec(T('مساحة الجدران', 'Wall area'), T(`${wall} م²`, `${wall} m²`), true)
  if (watts) spec(T('الكهربا المطلوبة', 'Power needed'), T(`${(watts / 1000).toFixed(1)} كيلوواط`, `${(watts / 1000).toFixed(1)} kW`), true)

  out.unitPrice = rows.reduce((n, r) => n + r.amount, 0)
  out.unitCost = rows.reduce((n, r) => n + r.cost, 0)
  return out
}
