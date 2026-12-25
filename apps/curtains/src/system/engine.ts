import { pct, type BreakdownRow, type Calc, type Money, type SpecRow, type Text } from '@sys/core'
import type { Catalog, Grid, SewnProduct } from './catalog'
import type { LineInput, WindowInput } from './input'

const T = (ar: string, en: string): Text => ({ ar, en })
export const MOUNTS = { inside: T('داخل الفتحة', 'Inside the recess'), outside: T('خارج الفتحة', 'Outside the recess'), ceiling: T('على السقف', 'Ceiling') }
export const SIDES = { left: T('يسار', 'Left'), right: T('يمين', 'Right'), center: T('من النص', 'Centre split') }
const cm = (mm: number) => `${Number((mm / 10).toFixed(1))}`
const m2 = (n: number) => Math.round(n * 100) / 100
const each = (qty: number, rate: Money) => Math.round(qty * rate)

/** The smallest cell that covers the size: suppliers bill the next size up. */
export function lookup(grid: Grid, width: number, height: number) {
  const col = grid.widths.findIndex(w => w >= width)
  const row = grid.heights.findIndex(h => h >= height)
  if (col < 0 || row < 0) return null
  const price = grid.prices[row]?.[col] ?? null
  return price === null ? null : { price, width: grid.widths[col], height: grid.heights[row] }
}

export interface Cut { widths: number; drop: number; metres: number; railroaded: boolean }
/**
 * Fabric needed for one window, in mm except metres.
 * Normal: drops cut along the roll and joined; each drop is rounded up to a whole pattern repeat.
 * Railroaded: the roll is turned so its width covers the height, and the curtain is one piece.
 */
export function cutFabric(p: Pick<SewnProduct, 'hems' | 'sides'>, f: { width: number; repeat: number; railroad: boolean }, fullness: number, width: number, height: number): Cut {
  const flat = Math.ceil(width * fullness) + p.sides
  const raw = height + p.hems
  if (f.railroad && f.width >= raw) return { widths: 1, drop: raw, metres: m2(Math.ceil(flat / 100) / 10), railroaded: true }
  const drop = f.repeat > 0 ? Math.ceil(raw / f.repeat) * f.repeat : raw
  const widths = Math.ceil(flat / f.width)
  return { widths, drop, metres: m2(Math.ceil((widths * drop) / 100) / 10), railroaded: false }
}

const blank = (title: Text, problem?: Text): Calc => ({ title, unitPrice: 0, unitCost: 0, breakdown: [], specs: [], materials: [], problems: problem ? [problem] : [] })

export function priceLine(cat: Catalog, input: LineInput): Calc {
  if (input.type === 'custom') return { ...blank(T(input.title, input.title)), unitPrice: input.price, unitCost: input.cost }
  return priceWindow(cat, input)
}

function priceWindow(cat: Catalog, i: WindowInput): Calc {
  const p = cat.products.find(x => x.id === i.productId)
  if (!p) return blank(T('منتج محذوف', 'Removed product'), T('هالمنتج ما عاد موجود بالكتالوج', 'This product is no longer in the catalog'))
  const out = blank(p.name)
  const rows: BreakdownRow[] = out.breakdown
  const problem = (ar: string, en: string) => out.problems.push(T(ar, en))
  const add = (label: Text, qty: number, unit: string, rate: Money, amount: Money, cost: Money) => rows.push({ label, qty, unit, rate, amount, cost })
  const spec = (label: Text, value: string | Text, staff?: boolean) => { const v = typeof value === 'string' ? T(value, value) : value; (out.specs as SpecRow[]).push(staff ? { label, value: v, staff } : { label, value: v }) }

  if (!p.active) problem('المنتج موقوف من الكتالوج', 'This product is switched off')
  if (i.width < p.minW || i.width > p.maxW) problem(`العرض المسموح من ${cm(p.minW)} لـ ${cm(p.maxW)} سم`, `Width must be ${cm(p.minW)} to ${cm(p.maxW)} cm`)
  if (i.height < p.minH || i.height > p.maxH) problem(`الارتفاع المسموح من ${cm(p.minH)} لـ ${cm(p.maxH)} سم`, `Height must be ${cm(p.minH)} to ${cm(p.maxH)} cm`)

  spec(T('المقاس (عرض × ارتفاع)', 'Size (width × height)'), T(`${cm(i.width)} × ${cm(i.height)} سم`, `${cm(i.width)} × ${cm(i.height)} cm`))
  const fabrics = cat.fabrics.filter(f => f.productIds.includes(p.id))
  const fabric = fabrics.find(f => f.id === i.fabricId)
  const color = fabric?.colors.find(c => c.id === i.colorId)
  if (fabrics.length && (!fabric || !color)) problem('اختار القماش واللون', 'Choose a fabric and colour')
  if (fabric && !fabric.active) problem('القماش موقوف من الكتالوج', 'This fabric is switched off')
  if (fabric) spec(T('القماش', 'Fabric'), T([fabric.name.ar, color?.name.ar].filter(Boolean).join('، '), [fabric.name.en, color?.name.en].filter(Boolean).join(', ')))
  const area = (i.width * i.height) / 1e6
  const fabricLabel = fabric && T(`${fabric.name.ar} ${color?.name.ar ?? ''}`.trim(), `${fabric.name.en} ${color?.name.en ?? ''}`.trim())

  if (p.kind === 'grid') {
    const grid = p.grids.find(g => g.group === fabric?.group) ?? (fabrics.length ? undefined : p.grids[0])
    const hit = grid && lookup(grid, i.width, i.height)
    if (hit) add(T(`سعر الجدول ${cm(hit.width)} × ${cm(hit.height)} سم`, `Grid price ${cm(hit.width)} × ${cm(hit.height)} cm`), 1, 'pc', hit.price, hit.price, pct(hit.price, p.costPct))
    else if (fabric || !fabrics.length) problem('ما في سعر لهالمقاس بجدول المورد', 'The supplier sheet has no price for this size')
  } else if (p.kind === 'area') {
    const billed = m2(Math.max(area, p.minM2))
    const amount = each(billed, p.perM2)
    add(billed > area ? T('أقل مساحة محسوبة', 'Minimum billed area') : T('المساحة', 'Area'), billed, 'm2', p.perM2, amount, pct(amount, p.costPct))
  } else {
    const heading = p.headings.find(h => h.id === i.headingId)
    const lining = p.linings.find(l => l.id === i.liningId)
    if (!heading) problem('اختار نوع الكشكشة', 'Choose a heading')
    if (p.linings.length && !lining) problem('اختار البطانة', 'Choose a lining')
    if (heading && fabric) {
      const cut = cutFabric(p, fabric, heading.fullness, i.width, i.height)
      // A railroaded curtain has no joined widths, so sewing is billed on the equivalent flat width.
      const sewn = cut.railroaded ? Math.ceil((i.width * heading.fullness + p.sides) / 1400) : cut.widths
      add(fabric.name, cut.metres, 'm', fabric.perM, each(cut.metres, fabric.perM), each(cut.metres, fabric.costPerM))
      add(T(`خياطة ${heading.name.ar}`, `Making, ${heading.name.en}`), sewn, 'width', heading.making, sewn * heading.making, sewn * heading.makingCost)
      if (lining && lining.perM + lining.costPerM > 0) add(lining.name, cut.metres, 'm', lining.perM, each(cut.metres, lining.perM), each(cut.metres, lining.costPerM))
      const track = Math.ceil(i.width / 100) / 10
      if (p.trackPerM) add(T('سكة', 'Track'), track, 'm', p.trackPerM, each(track, p.trackPerM), each(track, p.trackCostPerM))
      spec(T('الكشكشة', 'Heading'), T(`${heading.name.ar} ×${heading.fullness}`, `${heading.name.en} ×${heading.fullness}`))
      if (lining) spec(T('البطانة', 'Lining'), lining.name)
      spec(T('القص', 'Cutting'), cut.railroaded
        ? T(`قطعة وحدة بالعرض، ${cut.metres} م`, `One piece, railroaded, ${cut.metres} m`)
        : T(`${cut.widths} عروض × ${cm(cut.drop)} سم، المجموع ${cut.metres} م`, `${cut.widths} widths × ${cm(cut.drop)} cm, ${cut.metres} m in total`), true)
      out.materials.push({ supplierId: fabric.supplierId, label: fabricLabel!, qty: cut.metres, unit: 'm' })
      if (lining && lining.costPerM > 0) out.materials.push({ supplierId: p.supplierId, label: lining.name, qty: cut.metres, unit: 'm' })
      if (p.trackPerM) out.materials.push({ supplierId: p.supplierId, label: T('سكة ستارة', 'Curtain track'), qty: track, unit: 'm' })
    }
  }

  spec(T('مكان التركيب', 'Mount'), MOUNTS[i.mount])
  spec(p.look === 'curtain' || p.look === 'sheer' ? T('الفتح', 'Opening') : T('جهة التحكم', 'Control side'), SIDES[i.side])

  const base = rows.reduce((n, r) => n + r.amount, 0)
  const baseCost = rows.reduce((n, r) => n + r.cost, 0)
  for (const g of cat.options.filter(o => o.productIds.includes(p.id))) {
    const c = g.choices.find(x => x.id === i.options[g.id])
    if (!c) { if (g.required) problem(`اختار: ${g.name.ar}`, `Choose: ${g.name.en}`); continue }
    if (c.maxW && i.width > c.maxW) problem(`${c.name.ar} أقصى عرض ${cm(c.maxW)} سم`, `${c.name.en}: up to ${cm(c.maxW)} cm wide`)
    spec(g.name, c.name)
    if (!c.price && !c.cost) continue
    const label = T(`${g.name.ar}: ${c.name.ar}`, `${g.name.en}: ${c.name.en}`)
    if (c.per === 'pct') add(label, c.price, '%', base, pct(base, c.price), pct(baseCost, c.cost))
    else {
      const qty = c.per === 'item' ? 1 : c.per === 'mWidth' ? m2(i.width / 1000) : m2(area)
      add(label, qty, c.per === 'item' ? 'pc' : c.per === 'mWidth' ? 'm' : 'm2', c.price, each(qty, c.price), each(qty, c.cost))
    }
  }
  if (p.kind !== 'sewn') {
    const picked = cat.options.flatMap(g => g.choices.filter(c => i.options[g.id] === c.id && g.productIds.includes(p.id)).map(c => c.name))
    out.materials.push({
      supplierId: p.supplierId, qty: 1, unit: 'pc',
      label: T([p.name.ar, fabricLabel?.ar, `${cm(i.width)}×${cm(i.height)} سم`, ...picked.map(x => x.ar)].filter(Boolean).join('، '), [p.name.en, fabricLabel?.en, `${cm(i.width)}×${cm(i.height)} cm`, ...picked.map(x => x.en)].filter(Boolean).join(', ')),
    })
  }
  out.unitPrice = rows.reduce((n, r) => n + r.amount, 0)
  out.unitCost = rows.reduce((n, r) => n + r.cost, 0)
  return out
}

/** A sensible first choice for every field of a product, so a price shows at once. */
export function defaultInput(cat: Catalog, productId: string, width: number, height: number): WindowInput {
  const p = cat.products.find(x => x.id === productId)
  const f = cat.fabrics.find(x => x.active && x.productIds.includes(productId))
  return {
    type: 'window', productId, fabricId: f?.id ?? '', colorId: f?.colors[0]?.id ?? '', width, height, mount: 'inside',
    side: p?.look === 'curtain' || p?.look === 'sheer' ? 'center' : 'right',
    headingId: p?.kind === 'sewn' ? p.headings[0]?.id ?? '' : '', liningId: p?.kind === 'sewn' ? p.linings[0]?.id ?? '' : '',
    options: Object.fromEntries(cat.options.filter(g => g.required && g.productIds.includes(productId)).map(g => [g.id, g.choices[0].id])),
  }
}
