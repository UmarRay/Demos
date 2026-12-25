import { addDays, dayOf, pct, type BreakdownRow, type Calc, type Line, type Money, type Text } from '@sys/core'
import type { Catalog, Design, Ingredient, Instalment, Package, RecipeItem, Rules } from './catalog'
import { SIZES, type DesignInput, type LineInput } from './input'

const T = (ar: string, en: string): Text => ({ ar, en })
export const SIZE_NAMES = { small: T('ناعم', 'Petite'), regular: T('عادي', 'Regular'), lush: T('فخم', 'Lush') }
const each = (qty: number, rate: number): Money => Math.round(qty * rate)
/** Up to one decimal, without the noise of binary fractions: 2.1 stays 2.1. */
const up = (n: number, step: number) => Math.round(Math.ceil(n / step - 1e-9) * step * 10) / 10
const list = (all: Text[]) => T(all.map(x => x.ar || x.en).join('، '), all.map(x => x.en || x.ar).join(', '))

/** Whole stems and pieces, ribbon to the next 10 cm. */
export function sized(design: Design, size: keyof typeof SIZES, ingredients: Ingredient[]): RecipeItem[] {
  return design.recipe.map(r => ({ id: r.id, qty: up(r.qty * SIZES[size], ingredients.find(x => x.id === r.id)?.unit === 'm' ? 0.1 : 1) }))
}
/** Cost of one unit that ends up in the piece, with its share of what is thrown away. */
export const usableCost = (g: Ingredient) => g.cost * (1 + g.waste / 100)

const blank = (title: Text, ...problems: Text[]): Calc => ({ title, unitPrice: 0, unitCost: 0, breakdown: [], specs: [], materials: [], problems })
const total = (c: Calc) => {
  c.unitPrice = c.breakdown.reduce((n, r) => n + r.amount, 0)
  c.unitCost = c.breakdown.reduce((n, r) => n + r.cost, 0)
  return c
}
/** The hand-made change and the rounding come last, so that the rows always add up to the price. */
function finish(c: Calc, rules: Rules, adjust: number) {
  const base = c.breakdown.reduce((n, r) => n + r.amount, 0)
  if (Math.abs(adjust) > rules.maxAdjust) c.problems.push(T(`تعديل السعر مسموح لحد ${rules.maxAdjust}%`, `The price can be moved by up to ${rules.maxAdjust}%`))
  if (adjust) c.breakdown.push({ label: T('تعديل السعر', 'Price change'), qty: adjust, unit: '%', rate: base, amount: pct(base, adjust), cost: 0 })
  const now = base + (adjust ? pct(base, adjust) : 0)
  const more = rules.roundTo > 0 ? Math.ceil(now / rules.roundTo) * rules.roundTo - now : 0
  if (more) c.breakdown.push({ label: T('تقريب', 'Rounding'), qty: 1, unit: 'pc', rate: more, amount: more, cost: 0 })
  return total(c)
}

export function priceLine(cat: Catalog, i: LineInput): Calc {
  const { rules } = cat
  if (i.type === 'design') return priceDesign(cat, i)
  if (i.type === 'rental') {
    const r = cat.rentals.find(x => x.id === i.rentalId)
    if (!r) return blank(T('قطعة محذوفة', 'Removed item'), T('هالقطعة ما عادت بالكتالوج', 'This item is no longer in the catalog'))
    const c = blank(r.name, ...(r.active ? [] : [T('هالقطعة موقوفة من الكتالوج', 'This item is switched off')]))
    c.breakdown.push({ label: T('إيجار', 'Rental'), qty: 1, unit: 'pc', rate: r.price, amount: r.price, cost: r.cost })
    c.specs.push({ label: T('النوع', 'Type'), value: T('إيجار وبيرجع بعد الحفل', 'Rented, returned after the event') })
    return finish(c, rules, i.adjust)
  }
  if (i.type === 'delivery') {
    const c = blank(T('توصيل', 'Delivery'))
    c.breakdown.push({ label: T('طلعة سيارة', 'Van trip'), qty: i.trips, unit: 'pc', rate: rules.tripPrice, amount: i.trips * rules.tripPrice, cost: i.trips * rules.tripCost })
    const km = i.km * i.trips
    if (km) c.breakdown.push({ label: T('المسافة', 'Distance'), qty: km, unit: 'km', rate: rules.kmPrice, amount: km * rules.kmPrice, cost: km * rules.kmCost })
    c.specs.push({ label: T('المسافة', 'Distance'), value: T(`${i.km} كم`, `${i.km} km`) }, { label: T('الطلعات', 'Trips'), value: T(i.trips === 1 ? 'طلعة وحدة' : i.trips === 2 ? 'طلعتين' : `${i.trips} طلعات`, i.trips === 1 ? '1 trip' : `${i.trips} trips`) })
    return total(c)
  }
  if (i.type === 'crew') {
    const hours = i.people * i.hours
    const c = blank(i.task ? T(i.task, i.task) : T('تركيب وفك', 'Set-up and take-down'))
    c.breakdown.push({ label: T('ساعات الفريق', 'Crew hours'), qty: hours, unit: 'h', rate: rules.hourPrice, amount: each(hours, rules.hourPrice), cost: each(hours, rules.hourCost) })
    c.specs.push({ label: T('الفريق', 'Crew'), value: T(`${i.people} أشخاص × ${i.hours} ساعة`, `${i.people} people × ${i.hours} h`) })
    return total(c)
  }
  return { ...blank(T(i.title, i.title)), unitPrice: i.price, unitCost: i.cost }
}

/** Selling price of the material: cost with waste, times the design's multiplier or the one of the ingredient's kind. */
const sellRate = (g: Ingredient, d: Design, rules: Rules) => Math.round(usableCost(g) * (d.times || rules.times[g.kind]))

function priceDesign({ designs, ingredients, rules }: Catalog, i: DesignInput): Calc {
  const d = designs.find(x => x.id === i.designId)
  if (!d) return blank(T('تصميم محذوف', 'Removed design'), T('هالتصميم ما عاد بالكتالوج', 'This design is no longer in the catalog'))
  const c = blank(d.name)
  if (!d.active) c.problems.push(T('هالتصميم موقوف من الكتالوج', 'This design is switched off'))
  const known = (r: RecipeItem[]) => r.flatMap(x => { const g = ingredients.find(y => y.id === x.id); return g ? [{ g, qty: x.qty }] : [] })
  const recipe = i.recipe ?? sized(d, i.size, ingredients)
  const items = known(recipe)
  if (items.length < recipe.length) c.problems.push(T('في مكوّن محذوف بالوصفة', 'The recipe uses a removed ingredient'))
  if (!items.length) c.problems.push(T('الوصفة فاضية', 'The recipe is empty'))
  for (const { g } of items) if (!g.active) c.problems.push(T(`${g.name.ar || g.name.en} موقوف من الكتالوج`, `${g.name.en || g.name.ar} is switched off`))

  // Material rows come first and in the same order as c.materials: materialCosts() relies on it.
  for (const { g, qty } of items) {
    const rate = d.fixed ? 0 : sellRate(g, d, rules)
    c.breakdown.push({ label: g.name, qty, unit: g.unit, rate, amount: each(qty, rate), cost: each(qty, usableCost(g)) })
    c.materials.push({ supplierId: g.supplierId, label: g.name, qty, unit: g.unit, ref: g.id })
  }
  const factor = i.recipe ? 1 : SIZES[i.size]
  const work = Math.round((d.mins * factor * rules.hourCost) / 60)
  if (d.fixed) {
    const row: BreakdownRow = { label: T('سعر ثابت للتصميم', 'Set price'), qty: 1, unit: 'pc', rate: each(factor, d.fixed), amount: each(factor, d.fixed), cost: work }
    c.breakdown.push(row)
    if (i.recipe) { // a changed recipe moves the set price by what the change is worth
      const worth = (r: RecipeItem[]) => known(r).reduce((n, x) => n + each(x.qty, sellRate(x.g, d, rules)), 0)
      const diff = Math.max(worth(i.recipe) - worth(d.recipe), -row.amount)
      if (diff) c.breakdown.push({ label: T('فرق تعديل الوصفة', 'Recipe change'), qty: 1, unit: 'pc', rate: diff, amount: diff, cost: 0 })
    }
  } else {
    const material = c.breakdown.reduce((n, r) => n + r.amount, 0)
    c.breakdown.push({ label: T('شغل التنسيق', 'Design work'), qty: rules.labourPct, unit: '%', rate: material, amount: pct(material, rules.labourPct), cost: work })
  }
  const flowers = items.filter(x => x.g.kind !== 'supply').map(x => x.g.name)
  if (flowers.length) c.specs.push({ label: T('الورد', 'Flowers'), value: list(flowers) })
  c.specs.push({ label: T('الحجم', 'Size'), value: i.recipe ? T('حسب الطلب', 'Made to order') : SIZE_NAMES[i.size] })
  if (items.length) c.specs.push({ label: T('الوصفة للقطعة', 'Recipe for one'), value: list(items.map(({ g, qty }) => T(`${qty} ${g.name.ar || g.name.en}`, `${qty} ${g.name.en || g.name.ar}`))), staff: true })
  c.specs.push({ label: T('وقت الشغل', 'Work time'), value: T(`${Math.round(d.mins * factor)} دقيقة`, `${Math.round(d.mins * factor)} min`), staff: true })
  return finish(c, rules, i.adjust)
}

/** What the ingredients of a saved line were expected to cost, by ingredient. */
export const materialCosts = (l: Line) => l.calc.materials.map((m, n) => ({ ref: m.ref ?? '', cost: (l.calc.breakdown[n]?.cost ?? 0) * l.qty }))

export const designInput = (designId: string, size: DesignInput['size'] = 'regular'): DesignInput => ({ type: 'design', designId, size, recipe: null, adjust: 0 })
export const tablesFor = (guests: number, rules: Pick<Rules, 'seats'>) => Math.ceil(guests / Math.max(1, rules.seats))
/** The pieces of a package for a number of guests. */
export function packagePieces(p: Pick<Package, 'items'>, guests: number, rules: Pick<Rules, 'seats'>) {
  const by = { event: 1, table: tablesFor(guests, rules), guest: guests }
  return p.items.map(x => ({ kind: x.kind, itemId: x.itemId, qty: Math.min(999, x.qty * by[x.per]) })).filter(x => x.qty > 0)
}

export interface PlanRow { name: Text; amount: Money; due: string; paid: Money }
/**
 * The deposit on signing, then each later payment as a share of what is still left.
 * The last one always takes the rest, so the plan adds up to the total exactly.
 */
export function paymentPlan(totalDue: Money, deposit: Money, later: Instalment[], signed: string, eventDate: string, paid: Money): PlanRow[] {
  if (!later.length) later = [{ name: T('الباقي', 'Balance'), pct: 100, days: 0 }]
  const rows: PlanRow[] = [{ name: T('الدفعة الأولى', 'Deposit'), amount: deposit, due: signed, paid: 0 }]
  let left = totalDue - deposit
  later.forEach((x, n) => {
    const amount = n === later.length - 1 ? left : Math.min(left, pct(left, x.pct))
    const day = eventDate ? dayOf(addDays(new Date(`${eventDate}T12:00`), -x.days)) : ''
    if (amount > 0) rows.push({ name: x.name, amount, due: day && day < signed ? signed : day, paid: 0 })
    left -= amount
  })
  for (const r of rows) { r.paid = Math.min(paid, r.amount); paid -= r.paid }
  return rows.filter(r => r.amount > 0)
}
