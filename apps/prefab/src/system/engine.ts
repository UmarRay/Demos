import { pct, type BreakdownRow, type Calc, type Money, type SpecRow, type Text } from '@sys/core'
import type { Catalog, Cond, Finish, FinishPart, Kind, Model, RoofShape, Wall } from './catalog'
import { INNER_DOOR, THICK, bend, cornerGap, doorway, hit, innerWallBox, isDoor, itemBox, measures, wallLength, wallTop } from './geometry'
import type { Design, LineInput } from './input'

const T = (ar: string, en: string): Text => ({ ar, en })
export const KINDS: Record<Kind, Text> = { house: T('بيوت جاهزة', 'Prefab houses'), office: T('مكاتب ومواقع', 'Offices and sites'), caravan: T('كرفانات', 'Caravans'), store: T('مستودعات وكراجات', 'Stores and garages') }
export const ROOFS: Record<RoofShape, Text> = { gable: T('جملون', 'Gable'), hip: T('أربع ميلات', 'Hip'), mono: T('ميلة وحدة', 'Single slope'), flat: T('مستوي', 'Flat'), round: T('زوايا مدوّرة', 'Rounded') }
export const WALL: Record<Wall, Text> = { front: T('قدّام', 'Front'), back: T('ورا', 'Back'), left: T('يسار', 'Left'), right: T('يمين', 'Right') }
export const PART: Record<FinishPart, Text> = { wall: T('الجدران', 'Walls'), roof: T('السقف', 'Roof'), floor: T('الأرضية', 'Floor'), trim: T('الزوايا والإطارات', 'Trim') }
export const m = (mm: number) => `${Number((mm / 1000).toFixed(2))}`
const each = (qty: number, rate: Money) => Math.round(qty * rate)
const round2 = (n: number) => Math.round(n * 100) / 100
const both = (a: Text, b?: Text) => (b ? T(`${a.ar}، ${b.ar || b.en}`, `${a.en}, ${b.en || b.ar}`) : a)

export function basePrice(model: Model, length: number, width: number) {
  const { lengths, widths, prices } = model.table
  return prices[widths.indexOf(width)]?.[lengths.indexOf(length)] ?? null
}
export function holds(c: Cond, d: Design): boolean {
  if (c.on === 'roof') return d.roof === c.id
  if (c.on === 'choice') return d.options[c.group] === c.id
  if (c.on === 'opening') return d.openings.some(o => o.openingId === c.id)
  if (c.on === 'item') return d.items.some(i => i.itemId === c.id)
  return d[c.on] >= c.min
}
export const fits = (x: { modelIds: string[] }, modelId: string) => x.modelIds.includes(modelId)

/** Everything that stops this design from being made. id: the door, wall or item to look at. */
export interface Issue { id?: string; text: Text }
export function check(cat: Catalog, d: Design): Issue[] {
  const out: Issue[] = []
  const add = (ar: string, en: string, id?: string) => out.push(id ? { id, text: T(ar, en) } : { text: T(ar, en) })
  const model = cat.models.find(x => x.id === d.modelId)
  if (!model) return [{ text: T('هالموديل ما عاد موجود بالكتالوج', 'This model is no longer in the catalog') }]
  if (!model.active) add('الموديل موقوف من الكتالوج', 'This model is switched off')
  if (basePrice(model, d.length, d.width) === null) add(`ما منصنع ${m(d.length)} × ${m(d.width)} م بهالموديل`, `This model is not made in ${m(d.length)} × ${m(d.width)} m`)
  if (!model.heights.some(h => h.mm === d.height)) add('اختار ارتفاع من القائمة', 'Choose a wall height from the list')
  if (!model.roofs.some(r => r.shape === d.roof)) add('شكل السقف مو متوفر لهالموديل', 'This roof shape is not offered for this model')
  for (const part of ['wall', 'roof', 'floor', 'trim'] as const) {
    const offered = cat.finishes.filter(f => f.part === part && fits(f, d.modelId))
    const f = offered.find(x => x.id === d.finishes[part].id)
    if (offered.length && !f?.colors.some(c => c.id === d.finishes[part].color)) add(`اختار مادة ولون: ${PART[part].ar}`, `Choose a material and colour: ${PART[part].en}`)
    else if (f && !f.active) add(`${f.name.ar} موقوف من الكتالوج`, `${f.name.en} is switched off`)
  }

  const placed = d.openings.flatMap(o => { const type = cat.openings.find(x => x.id === o.openingId); return type ? [{ ...o, type }] : [] })
  if (placed.length < d.openings.length) add('في باب أو شباك انحذف من الكتالوج', 'A door or window is no longer in the catalog')
  placed.forEach((o, n) => {
    const { type } = o, name = type.name, len = wallLength(d, o.wall), gap = cornerGap(d, o.wall)
    if (!type.active || !fits(type, d.modelId)) add(`${name.ar} مو متوفر لهالموديل`, `${name.en} is not offered for this model`, o.id)
    if (o.at < gap || o.at + type.w > len - gap) add(`${name.ar} (${WALL[o.wall].ar}) قريب كتير من الزاوية أو برّا الجدار`, `${name.en} (${WALL[o.wall].en}) is too close to a corner or off the wall`, o.id)
    if (type.sill + type.h > wallTop(d, o.wall) - 100) add(`${name.ar} أعلى من الجدار`, `${name.en} is too tall for this wall`, o.id)
    if (placed.slice(n + 1).some(p => p.wall === o.wall && o.at < p.at + p.type.w + 100 && p.at < o.at + type.w + 100 && o.type.sill < p.type.sill + p.type.h && p.type.sill < o.type.sill + o.type.h)) add(`${name.ar} (${WALL[o.wall].ar}) فوق شباك أو باب تاني`, `${name.en} (${WALL[o.wall].en}) overlaps another opening`, o.id)
    // An inside wall may not end in the middle of a door or window.
    for (const w of d.walls) {
      const meets = o.wall === 'front' || o.wall === 'back' ? w.dir === 'across' && (o.wall === 'front' ? w.to >= d.width - THICK - 20 : w.from <= THICK + 20) : w.dir === 'along' && (o.wall === 'right' ? w.to >= d.length - THICK - 20 : w.from <= THICK + 20)
      if (meets && w.at > o.at - THICK / 2 && w.at < o.at + type.w + THICK / 2) add(`${name.ar} (${WALL[o.wall].ar}) بنص جدار داخلي`, `An inside wall ends in the middle of ${name.en} (${WALL[o.wall].en})`, o.id)
    }
  })
  if (!placed.some(o => isDoor(o.type))) add('لازم باب واحد على الأقل', 'At least one outside door is needed')

  for (const w of d.walls) {
    const across = w.dir === 'across'
    if (w.at < 600 || w.at > (across ? d.length : d.width) - 600 || w.from < THICK || w.to > (across ? d.width : d.length) - THICK || w.to - w.from < 500) add('في جدار داخلي برّا المكان المسموح', 'An inside wall is out of place', w.id)
    else if (w.door && w.to - w.from < INNER_DOOR + 200) add('الجدار الداخلي قصير على باب', 'This inside wall is too short for a door', w.id)
  }
  const items = d.items.flatMap(i => { const type = cat.items.find(x => x.id === i.itemId); return type ? [{ ...i, type, box: itemBox(type, i) }] : [] })
  if (items.length < d.items.length) add('في قطعة داخلية انحذفت من الكتالوج', 'A furniture item is no longer in the catalog')
  items.forEach((i, n) => {
    const { box: b, type } = i
    if (!type.active || !fits(type, d.modelId)) add(`${type.name.ar} مو متوفر لهالموديل`, `${type.name.en} is not offered for this model`, i.id)
    if (b.x < THICK || b.z < THICK || b.x + b.w > d.length - THICK || b.z + b.d > d.width - THICK) add(`${type.name.ar} برّا الجدران`, `${type.name.en} is outside the walls`, i.id)
    // Near the rounded ends of a caravan there is less headroom.
    const r = bend(d), low = b.x < r || b.x + b.w > d.length - r
    if (type.h > d.height - (low ? r * 0.6 : 0) - 50) add(`${type.name.ar} أعلى من السقف`, `${type.name.en} is taller than the room`, i.id)
    if (items.slice(n + 1).some(x => hit(b, x.box))) add(`${type.name.ar} فوق قطعة تانية`, `${type.name.en} overlaps another item`, i.id)
    if (d.walls.some(w => hit(b, innerWallBox(w), 60))) add(`${type.name.ar} داخل بجدار`, `${type.name.en} runs through an inside wall`, i.id)
    if (placed.some(o => isDoor(o.type) && hit(b, doorway(d, o.type, o)))) add(`${type.name.ar} مسكّر الباب`, `${type.name.en} blocks a door`, i.id)
  })

  for (const g of cat.options.filter(o => fits(o, d.modelId))) if (g.required && !g.choices.some(c => c.id === d.options[g.id])) add(`اختار: ${g.name.ar}`, `Choose: ${g.name.en}`)
  for (const r of cat.rules) if (r.active && fits(r, d.modelId) && holds(r.when, d) && holds(r.then, d) === (r.effect === 'ban')) out.push({ text: r.message })
  if (d.regionId && !cat.regions.some(r => r.id === d.regionId && r.active)) add('ما عاد منوصّل عهالمنطقة', 'We no longer deliver to this area')
  return out
}

const blank = (title: Text): Calc => ({ title, unitPrice: 0, unitCost: 0, breakdown: [], specs: [], materials: [], problems: [] })
export function priceLine(cat: Catalog, input: LineInput): Calc {
  if (input.type === 'custom') return { ...blank(T(input.title, input.title)), unitPrice: input.price, unitCost: input.cost }
  return priceDesign(cat, input)
}

function priceDesign(cat: Catalog, d: Design): Calc {
  const model = cat.models.find(x => x.id === d.modelId)
  const out = blank(model?.name ?? T('موديل محذوف', 'Removed model'))
  const issues = check(cat, d)
  // The same words once: the plan marks each spot separately.
  out.problems = [...new Map(issues.map(i => [i.text.ar + i.text.en, i.text])).values()]
  if (!model) return out
  const size = measures(d), rows: BreakdownRow[] = out.breakdown
  const add = (label: Text, qty: number, unit: string, rate: Money, amount: Money, cost: Money) => { if (amount || cost) rows.push({ label, qty, unit, rate, amount, cost }) }
  const spec = (label: Text, value: Text, staff?: boolean) => { out.specs.push(staff ? { label, value, staff } : { label, value } satisfies SpecRow) }
  const buy = (supplierId: string, label: Text, qty: number, unit: string) => { if (qty > 0) out.materials.push({ supplierId, label, qty: round2(qty), unit }) }

  const dims = `${m(d.length)} × ${m(d.width)}`
  const base = basePrice(model, d.length, d.width) ?? 0
  add(T(`${model.name.ar} ${dims} م`, `${model.name.en} ${dims} m`), 1, 'pc', base, base, pct(base, model.costPct))
  spec(T('المقاس (طول × عرض)', 'Size (length × width)'), T(`${dims} م، ${size.floor} م²`, `${dims} m, ${size.floor} m²`))
  buy(model.supplierId, T(`هيكل ${model.name.ar} ${dims} م`, `Frame, ${model.name.en} ${dims} m`), 1, 'pc')
  buy(model.supplierId, T('ألواح جدران معزولة', 'Insulated wall panels'), size.walls, 'm2')
  buy(model.supplierId, T('ألواح أرضية', 'Floor panels'), size.floor, 'm2')

  const height = model.heights.find(h => h.mm === d.height)
  if (height) add(T(`ارتفاع ${m(d.height)} م`, `Wall height ${m(d.height)} m`), size.around, 'm', height.perM, each(size.around, height.perM), each(size.around, height.costPerM))
  const roof = model.roofs.find(r => r.shape === d.roof)
  if (roof) add(T(`سقف ${ROOFS[d.roof].ar}`, `${ROOFS[d.roof].en} roof`), size.floor, 'm2', roof.perM2, each(size.floor, roof.perM2), each(size.floor, roof.costPerM2))
  spec(T('ارتفاع الجدار والسقف', 'Wall height and roof'), T(`${m(d.height)} م، ${ROOFS[d.roof].ar}`, `${m(d.height)} m, ${ROOFS[d.roof].en}`))

  const amounts: Record<FinishPart, [number, string]> = { wall: [size.walls, 'm2'], roof: [size.roof, 'm2'], floor: [size.floor, 'm2'], trim: [size.around, 'm'] }
  for (const part of ['wall', 'roof', 'floor', 'trim'] as const) {
    const f = finishOf(cat, d, part)
    if (!f) continue
    const [qty, unit] = amounts[part], color = f.colors.find(c => c.id === d.finishes[part].color)?.name
    add(T(`${PART[part].ar}: ${f.name.ar}`, `${PART[part].en}: ${f.name.en}`), qty, unit, f.rate, each(qty, f.rate), each(qty, f.cost))
    spec(PART[part], both(f.name, color))
    buy(f.supplierId, both(f.name, color), qty, unit)
  }

  const count = new Map<string, number>()
  for (const o of d.openings) count.set(o.openingId, (count.get(o.openingId) ?? 0) + 1)
  const listed: Text[] = []
  for (const [id, qty] of count) {
    const o = cat.openings.find(x => x.id === id)
    if (!o) continue
    const free = Math.min(qty, model.included.find(i => i.openingId === id)?.qty ?? 0), extra = qty - free
    add(extra < qty ? T(`${o.name.ar} (زيادة عن ${free} ضمن السعر)`, `${o.name.en} (beyond ${free} included)`) : o.name, extra, 'pc', o.price, extra * o.price, extra * o.cost)
    listed.push(T(`${qty} ${o.name.ar}`, `${qty} ${o.name.en}`))
    buy(o.supplierId, T(`${o.name.ar} ${m(o.w)}×${m(o.h)} م`, `${o.name.en} ${m(o.w)}×${m(o.h)} m`), qty, 'pc')
  }
  const join = (l: Text[]) => T(l.map(x => x.ar).join('، '), l.map(x => x.en).join(', '))
  if (listed.length) spec(T('أبواب وشبابيك', 'Doors and windows'), join(listed))
  for (const wall of ['front', 'back', 'left', 'right'] as const) {
    const here = d.openings.filter(o => o.wall === wall).sort((a, b) => a.at - b.at).flatMap(o => { const type = cat.openings.find(x => x.id === o.openingId); return type ? [T(`${type.name.ar} على ${m(o.at)} م`, `${type.name.en} at ${m(o.at)} m`)] : [] })
    if (here.length) spec(T(`فتحات جدار ${WALL[wall].ar}`, `${WALL[wall].en} wall openings`), join(here), true)
  }

  if (d.walls.length) {
    const metres = round2(d.walls.reduce((n, w) => n + w.to - w.from, 0) / 1000), doors = d.walls.filter(w => w.door).length, w = model.innerWall
    add(T('جدران داخلية', 'Inside walls'), metres, 'm', w.perM, each(metres, w.perM), each(metres, w.costPerM))
    add(T('أبواب داخلية', 'Inside doors'), doors, 'pc', w.door, doors * w.door, doors * w.doorCost)
    spec(T('التقسيم الداخلي', 'Inside walls'), T(`${metres} م، أبواب: ${doors}`, `${metres} m, doors: ${doors}`))
    buy(model.supplierId, T('ألواح جدران داخلية', 'Inside wall panels'), (metres * d.height) / 1000, 'm2')
    buy(model.supplierId, T('باب داخلي', 'Inside door'), doors, 'pc')
  }
  const items = new Map<string, number>()
  for (const i of d.items) items.set(i.itemId, (items.get(i.itemId) ?? 0) + 1)
  const inside: Text[] = []
  for (const [id, qty] of items) {
    const i = cat.items.find(x => x.id === id)
    if (!i) continue
    add(i.name, qty, 'pc', i.price, qty * i.price, qty * i.cost)
    inside.push(qty > 1 ? T(`${qty} ${i.name.ar}`, `${qty} ${i.name.en}`) : i.name)
    buy(i.supplierId, i.name, qty, 'pc')
  }
  if (inside.length) spec(T('التجهيز الداخلي', 'Fitted inside'), join(inside))

  const total = () => rows.reduce((n, r) => n + r.amount, 0)
  // Percentages are taken from the building itself, so the order of the options does not matter.
  const built = total(), builtCost = rows.reduce((n, r) => n + r.cost, 0)
  for (const g of cat.options.filter(o => fits(o, d.modelId))) {
    const c = g.choices.find(x => x.id === d.options[g.id])
    if (!c) continue
    spec(g.name, c.name)
    const label = T(`${g.name.ar}: ${c.name.ar}`, `${g.name.en}: ${c.name.en}`)
    if (c.per === 'pct') { add(label, c.price, '%', built, pct(built, c.price), pct(builtCost, c.cost)); continue }
    const qty = c.per === 'item' ? 1 : c.per === 'm2' ? size.floor : round2(d.length / 1000), unit = c.per === 'item' ? 'pc' : c.per === 'm2' ? 'm2' : 'm'
    add(label, qty, unit, c.price, each(qty, c.price), each(qty, c.cost))
    if (c.cost) buy(g.supplierId, label, qty, unit)
  }
  const { markupPct, surcharge } = cat.pricing, region = cat.regions.find(r => r.id === d.regionId)
  const percent = (label: Text, rate: number) => { const on = total(); if (rate) add(label, rate, '%', on, pct(on, rate), 0) }
  percent(T('نسبة الأسعار العامة', 'General price change'), markupPct)
  if (region) percent(T(`فرق منطقة ${region.name.ar}`, `Area price, ${region.name.en}`), region.markupPct)
  percent(surcharge.name.ar || surcharge.name.en ? surcharge.name : T('رسم إضافي', 'Surcharge'), surcharge.pct)
  if (region) { add(T(`توصيل: ${region.name.ar}`, `Delivery: ${region.name.en}`), 1, 'pc', region.delivery, region.delivery, region.deliveryCost); spec(T('التوصيل', 'Delivery'), region.name) }
  out.unitPrice = Math.max(0, total())
  out.unitCost = rows.reduce((n, r) => n + r.cost, 0)
  return out
}
export const finishOf = (cat: Pick<Catalog, 'finishes'>, d: Design, part: FinishPart): Finish | undefined => cat.finishes.find(f => f.id === d.finishes[part].id && f.part === part)

/** A plain rent-to-own estimate: simple yearly interest, equal months. */
export const monthly = (price: Money, months: number, yearlyPct: number): Money => Math.round((price * (1 + (yearlyPct / 100) * (months / 12))) / months)

/** The model with its included doors and windows spread out, ready to change. */
export function defaultDesign(cat: Catalog, modelId: string, regionId = ''): Design {
  const model = cat.models.find(x => x.id === modelId)!
  const { lengths, widths, prices } = model.table
  const row = prices.findIndex(r => r.some(p => p !== null)), col = prices[Math.max(row, 0)].findIndex(p => p !== null)
  const first = (part: FinishPart) => { const f = cat.finishes.find(x => x.part === part && x.active && fits(x, modelId)); return { id: f?.id ?? '', color: f?.colors[0]?.id ?? '' } }
  const d: Design = {
    type: 'design', modelId, length: lengths[Math.max(col, 0)], width: widths[Math.max(row, 0)], height: model.heights[0].mm, roof: model.roofs[0].shape,
    finishes: { wall: first('wall'), roof: first('roof'), floor: first('floor'), trim: first('trim') }, openings: [], walls: [], items: [],
    options: Object.fromEntries(cat.options.filter(g => g.required && fits(g, modelId)).map(g => [g.id, g.choices[0].id])), regionId,
  }
  const parts = model.included.flatMap(i => { const o = cat.openings.find(x => x.id === i.openingId && x.active); return o ? Array.from({ length: i.qty }, () => o) : [] })
  for (const [n, o] of parts.entries()) {
    const spot = freeSpot(cat, d, o.id, isDoor(o) ? ['front', 'back', 'left', 'right'] : n % 2 ? ['front', 'back', 'right', 'left'] : ['back', 'front', 'left', 'right'])
    if (spot) d.openings.push({ id: `o${n + 1}`, openingId: o.id, ...spot })
  }
  return d
}
/** The free place nearest the middle of a wall, on the first of these walls that has one. */
export function freeSpot(cat: Catalog, d: Design, openingId: string, walls: Wall[] = ['front', 'back', 'left', 'right']): { wall: Wall; at: number } | null {
  const o = cat.openings.find(x => x.id === openingId)!
  for (const wall of walls) {
    const len = wallLength(d, wall), gap = cornerGap(d, wall), mid = Math.round((len - o.w) / 100) * 50
    for (let step = 0; step <= len; step += 50) for (const at of step ? [mid - step, mid + step] : [mid]) {
      if (at < gap || at + o.w > len - gap) continue
      const issues = check(cat, { ...d, openings: [...d.openings, { id: 'new', openingId, wall, at }] })
      // Compared with the design without it: older problems elsewhere do not block a new window.
      if (!issues.some(i => i.id === 'new') && issues.filter(i => i.id).length <= check(cat, d).filter(i => i.id).length) return { wall, at }
    }
  }
  return null
}
/** The first free floor for an item, trying along the walls first. */
export function freeFloor(cat: Catalog, d: Design, itemId: string): { x: number; z: number; turn: 0 | 90 | 180 | 270 } | null {
  const i = cat.items.find(x => x.id === itemId)!
  const before = check(cat, d).filter(x => x.id).length
  for (const turn of [0, 180, 90, 270] as const) {
    const b = itemBox(i, { x: 0, z: 0, turn }), farX = d.length - THICK - b.w, farZ = d.width - THICK - b.d
    if (farX < THICK || farZ < THICK) continue
    // The back of an item faces the wall it stands against.
    const xs = turn === 90 ? [farX] : turn === 270 ? [THICK] : steps(THICK, farX), zs = turn === 0 ? [THICK] : turn === 180 ? [farZ] : steps(THICK, farZ)
    for (const x of xs) for (const z of zs) {
      const issues = check(cat, { ...d, items: [...d.items, { id: 'new', itemId, x, z, turn }] }).filter(k => k.id)
      if (issues.length <= before) return { x, z, turn }
    }
  }
  return null
}
const steps = (from: number, to: number) => [...Array.from({ length: Math.floor((to - from) / 100) + 1 }, (_, i) => from + i * 100), to]
