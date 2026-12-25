import type { BreakdownRow, Money, SpecRow, Text } from '@sys/core'
import type { Catalog, Glass, Make, Markup, Piece, Profile, ProfileSystem, WindowCalc } from './catalog'
import type { Leaf, LineInput, Node, Open, UnitInput } from './input'
import { boxOf, isDoor, isSlide, kitOf, layOut, leaves } from './layout'

const T = (ar: string, en: string): Text => ({ ar, en })
export const OPEN_NAMES: Record<Open, Text> = {
  fixed: T('ثابت', 'Fixed'), turnL: T('فتح، مفصلات يسار', 'Turn, hinged left'), turnR: T('فتح، مفصلات يمين', 'Turn, hinged right'), ttL: T('فتح وقلب، مفصلات يسار', 'Tilt and turn, hinged left'), ttR: T('فتح وقلب، مفصلات يمين', 'Tilt and turn, hinged right'),
  tilt: T('قلّاب', 'Tilt'), double: T('درفتين بلا قاطع', 'Double, no mullion'), doorL: T('باب، مفصلات يسار', 'Door, hinged left'), doorR: T('باب، مفصلات يمين', 'Door, hinged right'), doorDouble: T('باب درفتين', 'Double door'),
  slide2: T('سحّاب درفتين', '2-panel slider'), slide3: T('سحّاب 3 درف', '3-panel slider'), slide4: T('سحّاب 4 درف', '4-panel slider'),
}
export const opensFor = (s: Pick<ProfileSystem, 'kind'> & { profiles: object }): Open[] => s.kind === 'sliding' ? ['slide2', 'slide3', 'slide4', 'fixed']
  : ['fixed', 'ttL', 'ttR', 'turnL', 'turnR', 'tilt', ...('meeting' in s.profiles && s.profiles.meeting ? ['double' as const] : []), 'doorL', 'doorR', ...('meeting' in s.profiles && s.profiles.meeting ? ['doorDouble' as const] : [])]

const cm = (mm: number) => `${Number((mm / 10).toFixed(1))}`
const r2 = (n: number) => Math.round(n * 100) / 100
const blank = (title: Text, problem?: Text): WindowCalc => ({ title, unitPrice: 0, unitCost: 0, breakdown: [], specs: [], materials: [], problems: problem ? [problem] : [] })

export function priceLine(cat: Catalog, input: LineInput): WindowCalc {
  if (input.type === 'custom') return { ...blank(T(input.title, input.title)), unitPrice: input.price, unitCost: input.cost }
  return priceUnit(cat, input)
}

function priceUnit(cat: Catalog, i: UnitInput): WindowCalc {
  const s = cat.systems.find(x => x.id === i.systemId)
  if (!s) return blank(T('نظام محذوف', 'Removed system'), T('هالنظام ما عاد موجود بالكتالوج', 'This system is no longer in the catalog'))
  const { rules } = cat
  const all = leaves(i.root)
  const noun = all.some(l => isDoor(l.open)) ? T('باب', 'Door') : all.some(l => isSlide(l.open)) ? T('سحّاب', 'Slider') : all.every(l => l.open === 'fixed') ? T('واجهة ثابتة', 'Fixed window') : T('شباك', 'Window')
  const out = blank(T(`${noun.ar} ${s.name.ar || s.name.en}`, `${noun.en}, ${s.name.en || s.name.ar}`))
  const told = new Set<string>()
  const problem = (ar: string, en: string) => { if (!told.has(en)) { told.add(en); out.problems.push(T(ar, en)) } }
  const spec = (label: Text, value: string | Text, staff?: boolean) => {
    const v = typeof value === 'string' ? T(value, value) : value
    // The two marks keep numbers and Latin letters in order inside an Arabic sentence.
    const row: SpecRow = { label, value: T(`\u2068${v.ar}\u2069`, v.en) }
    ;(out.specs as SpecRow[]).push(staff ? { ...row, staff } : row)
  }
  const rows: BreakdownRow[] = out.breakdown
  const add = (label: Text, qty: number, unit: string, each: Money, group: Markup, supplierId?: string, material?: Text) => {
    if (!qty) return
    const up = 1 + rules.markup[group] / 100
    const old = rows.find(r => r.label.en === label.en && r.label.ar === label.ar && r.unit === unit)
    const row = old ?? { label, qty: 0, unit, rate: Math.round(each * up), amount: 0, cost: 0 }
    row.qty = r2(row.qty + qty); row.cost = Math.round(row.qty * each); row.amount = Math.round(row.qty * each * up)
    if (!old && each > 0) rows.push(row)
    if (supplierId) {
      const name = material ?? label, same = out.materials.find(m => m.label.en === name.en && m.label.ar === name.ar && m.supplierId === supplierId)
      if (same) same.qty = r2(same.qty + qty); else out.materials.push({ supplierId, label: name, qty: r2(qty), unit })
    }
  }

  // ---------- can it be made? ----------
  const box = boxOf(cat, i)
  const lay = layOut(s, i, box)
  if (!s.active) problem('النظام موقوف من الكتالوج', 'This system is switched off')
  if (i.width < s.minW || i.width > s.maxW) problem(`العرض المسموح من ${cm(s.minW)} لـ ${cm(s.maxW)} سم`, `Width must be ${cm(s.minW)} to ${cm(s.maxW)} cm`)
  if (i.height - box < s.minH || i.height > s.maxH) problem(`الارتفاع المسموح من ${cm(s.minH + box)} لـ ${cm(s.maxH)} سم`, `Height must be ${cm(s.minH + box)} to ${cm(s.maxH)} cm`)
  const allowed = opensFor(s)
  for (const f of lay.fields) {
    if (!allowed.includes(f.leaf.open)) problem(`${OPEN_NAMES[f.leaf.open].ar}: ما بتنعمل بهالنظام`, `${OPEN_NAMES[f.leaf.open].en}: not made in this system`)
    if (f.day.w < 100 || f.day.h < 100) problem('في قسم أصغر من 10 سم', 'A field is smaller than 10 cm')
    if (isDoor(f.leaf.open) && f.area.y + f.area.h < lay.frame.y + lay.frame.h) problem('الباب لازم يوصل لتحت', 'A door must reach the bottom')
  }

  // ---------- colour ----------
  const colors = cat.colors.filter(c => c.systemIds.includes(s.id))
  const outside = colors.find(c => c.id === i.colorOut), inside = colors.find(c => c.id === i.colorIn)
  if (!outside || !inside) problem('اختار اللون', 'Choose a colour')
  if ((outside && !outside.active) || (inside && !inside.active)) problem('اللون موقوف من الكتالوج', 'This colour is switched off')
  const colorCode = outside && inside ? (outside.id === inside.id ? outside.code : `${outside.code}/${inside.code}`) : ''
  const colorName = outside && inside ? (outside.id === inside.id ? outside.name : T(`${outside.name.ar} برّا، ${inside.name.ar} جوّا`, `${outside.name.en} outside, ${inside.name.en} inside`)) : T('', '')
  const colorPct = !outside || !inside ? 0 : outside.id === inside.id ? outside.both : outside.one + inside.one

  // ---------- profiles ----------
  const P = s.profiles
  const pieces: Piece[] = []
  let profileKg = 0
  const cut = (p: Profile, part: Piece['part'], len: number, ends: Piece['ends'], n = 1) => {
    const bare = part === 'steel'
    for (let k = 0; k < n; k++) pieces.push({ code: p.code, name: p.name, part, color: bare ? '' : colorCode, colorName: bare ? T('', '') : colorName, len: Math.round(len), ends, bar: s.bar, saw: s.saw })
    profileKg += (len / 1000) * p.kg * n
  }
  const steel = (clear: number, n: number) => { if (P.steel && clear >= 300) cut(P.steel, 'steel', clear - 10, '90', n) }
  const W = lay.frame.w, H = lay.frame.h, two = 2 * s.weld, side = lay.threshold ? s.weld : two
  cut(P.frame, 'frame', W + two, '45', lay.threshold ? 1 : 2); steel(W - 2 * lay.face, lay.threshold ? 1 : 2)
  cut(P.frame, 'frame', H + side, lay.threshold ? '45/90' : '45', 2); steel(H - lay.face - lay.bottomFace, 2)
  if (lay.threshold) cut(P.threshold!, 'threshold', W, '90')
  for (const b of lay.bars) { cut(P.mullion, 'mullion', b.len, '90'); steel(b.len - 2 * s.tenon, 1) }

  // ---------- glass, sashes, hardware ----------
  const set = cat.hardware.find(h => h.id === i.hardwareId && h.systemIds.includes(s.id))
  const moving = lay.fields.some(f => f.leaf.open !== 'fixed')
  if (moving && !set) problem('اختار الإكسسوار', 'Choose the hardware')
  if (moving && set && !set.active) problem('الإكسسوار موقوف من الكتالوج', 'This hardware is switched off')
  const make: Make = { pieces, panes: [], kits: [], kg: 0, uw: 0, rw: 0 }
  let glassArea = 0, glassLoss = 0, edgeLoss = 0, glassKg = 0, gasket = 0, sashes = 0, rw = s.rwMax
  const pane = (g: Glass, w: number, h: number, field: number) => {
    const m2 = (w * h) / 1e6, kg = m2 * g.kg
    if (m2 > g.maxM2) problem(`${g.name.ar}: أكبر لوح ${g.maxM2} م²`, `${g.name.en}: panes up to ${g.maxM2} m²`)
    make.panes.push({ code: g.code, name: g.name, w, h, kg: r2(kg), field })
    add(T(`${g.name.ar} ${g.build}`, `${g.name.en} ${g.build}`), r2(Math.max(m2, rules.minGlass)), 'm2', g.cost, 'glass')
    out.materials.push({ supplierId: g.supplierId, label: T(`${g.name.ar} ${g.build}، ${w} × ${h} مم`, `${g.name.en} ${g.build}, ${w} × ${h} mm`), qty: 1, unit: 'pc' })
    // What shows between the beads is what counts for heat.
    const sw = Math.max(0, w - 2 * s.bite), sh = Math.max(0, h - 2 * s.bite), seen = (sw * sh) / 1e6
    glassArea += seen; glassLoss += seen * g.ug; edgeLoss += ((2 * (sw + sh)) / 1000) * g.psi
    glassKg += kg; rw = Math.min(rw, g.rw); gasket += (4 * (sw + sh)) / 1000
    cut(P.bead, 'bead', sw, '45', 2); cut(P.bead, 'bead', sh, '45', 2)
    return kg
  }
  lay.fields.forEach((f, n) => {
    const g = cat.glass.find(x => x.id === f.leaf.glassId)
    if (!g) { problem('اختار الزجاج لكل قسم', 'Choose glass for every field'); return }
    if (!g.active) problem(`${g.name.ar}: موقوف من الكتالوج`, `${g.name.en}: switched off`)
    if (g.mm < s.glassMin || g.mm > s.glassMax) problem(`سماكة ${g.name.ar} (${g.mm} مم) ما بتركب، النظام بياخد ${s.glassMin} لـ ${s.glassMax} مم`, `${g.name.en} (${g.mm} mm) does not fit. This system takes ${s.glassMin} to ${s.glassMax} mm`)
    if (rules.safetyInDoors && isDoor(f.leaf.open) && !g.safety) problem('الباب بدو زجاج أمان', 'A door needs safety glass')
    if (!f.sashes.length) { pane(g, f.glass.w, f.glass.h, n + 1); return }
    const kind = kitOf(f.leaf.open)!, kit = set?.kits.find(k => k.kit === kind)
    if (set && !kit) problem(`${set.name.ar}: ما فيه طقم لـ ${OPEN_NAMES[f.leaf.open].ar}`, `${set.name.en}: has no kit for ${OPEN_NAMES[f.leaf.open].en}`)
    const profile = isDoor(f.leaf.open) ? P.doorSash ?? P.sash : P.sash
    for (const x of f.sashes) {
      const { w, h } = x.rect
      sashes++
      // A tilt sash hangs on its long side, so its limits turn with it.
      const lying = kind === 'tilt'
      const [loW, hiW, loH, hiH] = lying ? [s.minSashH, s.maxSashH, s.minSashW, s.maxSashW] : [s.minSashW, s.maxSashW, s.minSashH, s.maxSashH]
      if (w < loW || w > hiW || h < loH || h > hiH) problem(`درفة ${cm(w)} × ${cm(h)} سم: المسموح عرض ${cm(loW)}–${cm(hiW)} وارتفاع ${cm(loH)}–${cm(hiH)}`, `Sash ${cm(w)} × ${cm(h)} cm: must be ${cm(loW)}–${cm(hiW)} wide and ${cm(loH)}–${cm(hiH)} high`)
      const role = isDoor(f.leaf.open) && P.doorSash ? 'doorSash' as const : 'sash' as const
      cut(profile, role, w + two, '45', 2); cut(profile, role, h + two, '45', 2)
      steel(w - 2 * x.face, 2); steel(h - 2 * x.face, 2)
      gasket += (2 * (w + h)) / 1000
      const kg = pane(g, x.glass.w, x.glass.h, n + 1) + ((2 * (w + h)) / 1000) * profile.kg
      if (kit?.maxKg && kg > kit.maxKg) problem(`وزن الدرفة ${Math.round(kg)} كغ، والإكسسوار بيحمل ${kit.maxKg} كغ`, `The sash weighs ${Math.round(kg)} kg and the hardware carries ${kit.maxKg} kg`)
      if (kit && ((kit.maxW && w > kit.maxW) || (kit.maxH && h > kit.maxH))) problem(`${set!.name.ar}: أكبر درفة ${cm(kit.maxW)} × ${cm(kit.maxH)} سم`, `${set!.name.en}: sashes up to ${cm(kit.maxW)} × ${cm(kit.maxH)} cm`)
    }
    if (f.sashes.length === 2 && !isSlide(f.leaf.open) && P.meeting) cut(P.meeting, 'meeting', f.sashes[0].rect.h, '90')
    if (kit && set) {
      const qty = kind === 'slide' ? f.sashes.length : 1
      const label = T(`${set.name.ar}: ${KIT_NAMES[kind].ar}`, `${set.name.en}: ${KIT_NAMES[kind].en}`)
      add(label, qty, 'pc', kit.cost, 'hardware', set.supplierId, T(`${label.ar} (${kit.code})`, `${label.en} (${kit.code})`))
      const same = make.kits.find(k => k.code === kit.code)
      if (same) same.qty += qty; else make.kits.push({ code: kit.code, name: label, qty })
    }
  })

  // ---------- profile prices: metres with offcuts ----------
  const more = 1 + rules.waste / 100
  const byCode = new Map<string, { p: Piece; m: number; cost: Money }>()
  const costs = new Map(Object.values(P).filter(x => !!x).map(p => [p.code, p.cost]))
  for (const p of pieces) { const x = byCode.get(p.code) ?? { p, m: 0, cost: costs.get(p.code) ?? 0 }; x.m += p.len / 1000; byCode.set(p.code, x) }
  let tinted = 0
  const glassRows = rows.splice(0)
  for (const { p, m, cost } of byCode.values()) {
    const metres = r2(m * more)
    if (p.part !== 'steel') tinted += metres * cost
    add(p.name, metres, 'm', cost, 'profiles', s.supplierId, T([p.name.ar, p.code, p.colorName.ar].filter(Boolean).join('، '), [p.name.en, p.code, p.colorName.en].filter(Boolean).join(', ')))
  }
  if (colorPct) add(T(`لون: ${colorName.ar} (+${colorPct}% على البروفيل)`, `Colour: ${colorName.en} (+${colorPct}% on profiles)`), 1, 'pc', Math.round((tinted * colorPct) / 100), 'profiles')
  add(T('جلود', 'Gaskets'), r2(gasket), 'm', s.gasket, 'profiles', s.supplierId)
  rows.push(...glassRows)

  // ---------- extras and labour ----------
  const area = (i.width * i.height) / 1e6
  const chosen: { group: Text; name: Text; required: boolean }[] = []
  for (const g of cat.extras.filter(e => e.systemIds.includes(s.id))) {
    const c = g.choices.find(x => x.id === i.options[g.id])
    if (!c) { if (g.required) problem(`اختار: ${g.name.ar}`, `Choose: ${g.name.en}`); continue }
    if (c.maxW && i.width > c.maxW) problem(`${c.name.ar} أقصى عرض ${cm(c.maxW)} سم`, `${c.name.en}: up to ${cm(c.maxW)} cm wide`)
    chosen.push({ group: g.name, name: c.name, required: g.required })
    const unit = { item: 'pc', mWidth: 'm', mPerim: 'm', m2: 'm2' }[c.per]
    const qty = r2(Math.max(c.min, { item: 1, mWidth: i.width / 1000, mPerim: (2 * (i.width + i.height)) / 1000, m2: area }[c.per]))
    const label = T(`${g.name.ar}: ${c.name.ar}`, `${g.name.en}: ${c.name.en}`)
    if (c.cost) add(label, qty, unit, c.cost, 'extras', c.code ? g.supplierId : undefined, T(`${label.ar} (${c.code}) ${cm(i.width)} × ${cm(i.height)} سم`, `${label.en} (${c.code}) ${cm(i.width)} × ${cm(i.height)} cm`))
  }
  add(T('تصنيع وتجميع', 'Making and assembly'), 1, 'pc', Math.round(rules.labourUnit + sashes * rules.labourSash + area * rules.labourM2), 'labour')

  // ---------- what the customer reads ----------
  const frameArea = (W * H) / 1e6 - glassArea
  // Whole-window heat loss as in EN ISO 10077-1: glass, frame and the joint between them, by area.
  make.uw = Math.round(((glassLoss + frameArea * s.uf + edgeLoss) / (glassArea + frameArea)) * 100) / 100
  make.rw = Math.round(rw)
  make.kg = Math.round((profileKg + glassKg) * 10) / 10
  out.make = make
  const count = (l: Text[], sep: string, k: 'ar' | 'en') => [...l.reduce((m, x) => m.set(x[k], (m.get(x[k]) ?? 0) + 1), new Map<string, number>())].map(([x, n]) => (n > 1 ? `${n} × ${x}` : x)).join(sep)
  const opens = lay.fields.map(f => OPEN_NAMES[f.leaf.open])
  const glasses = [...new Set(lay.fields.map(f => f.leaf.glassId))].map(id => cat.glass.find(g => g.id === id)).filter(g => !!g)
  spec(T('المقاس (عرض × ارتفاع)', 'Size (width × height)'), T(`${cm(i.width)} × ${cm(i.height)} سم`, `${cm(i.width)} × ${cm(i.height)} cm`))
  spec(T('الفتح', 'Opening'), T(count(opens, ' + ', 'ar'), count(opens, ' + ', 'en')))
  spec(T('الزجاج', 'Glass'), T(glasses.map(g => g.name.ar || g.name.en).join(' + '), glasses.map(g => g.name.en || g.name.ar).join(' + ')))
  spec(T('اللون', 'Colour'), colorName)
  if (moving && set) spec(T('الإكسسوار', 'Hardware'), set.name)
  if (moving && s.kind === 'casement') spec(T('الجهة', 'Direction'), i.swing === 'in' ? T('بيفتح لجوّا', 'Opens inwards') : T('بيفتح لبرّا', 'Opens outwards'))
  for (const c of chosen) spec(c.required ? c.group : T('إضافة', 'Extra'), c.required ? c.name : T(`${c.group.ar}: ${c.name.ar}`, `${c.group.en}: ${c.name.en}`))
  spec(T('عزل الحرارة', 'Heat loss'), `Uw ${make.uw.toFixed(2)} W/m²K`)
  spec(T('عزل الصوت (تقريبي)', 'Sound (approx.)'), `Rw ${make.rw} dB`)
  spec(T('الوزن', 'Weight'), T(`${make.kg} كغ`, `${make.kg} kg`))
  if (box) spec(T('مقاس الإطار بلا العلبة', 'Frame without the box'), `${W} × ${H} mm`, true)
  out.unitPrice = rows.reduce((n, r) => n + r.amount, 0)
  out.unitCost = rows.reduce((n, r) => n + r.cost, 0)
  return out
}
export const KIT_NAMES: Record<NonNullable<ReturnType<typeof kitOf>>, Text> = {
  turn: T('طقم فتح', 'Turn kit'), tilt: T('طقم قلّاب', 'Tilt kit'), tt: T('طقم فتح وقلب', 'Tilt and turn kit'), double: T('طقم درفتين', 'Double sash kit'),
  door: T('طقم باب', 'Door kit'), doorDouble: T('طقم باب درفتين', 'Double door kit'), slide: T('طقم سحّاب للدرفة', 'Slider kit, per panel'),
}

// ---------- ready shapes ----------
type Shape = { id: string; name: Text; kind: ProfileSystem['kind']; w: number; h: number; door?: boolean; root(leaf: (o: Open) => Leaf, w: number, h: number): Node }
const V = (cuts: number[], ...kids: Node[]): Node => ({ k: 'split', dir: 'v', cuts, kids })
const Hz = (cuts: number[], ...kids: Node[]): Node => ({ k: 'split', dir: 'h', cuts, kids })
const part = (n: number, f: number) => Math.round(n * f)
export const SHAPES: Shape[] = [
  { id: 'one', name: T('درفة وحدة', 'Single'), kind: 'casement', w: 900, h: 1200, root: l => l('ttR') },
  { id: 'two', name: T('درفتين بقاطع', 'Two part'), kind: 'casement', w: 1600, h: 1400, root: (l, w) => V([part(w, .5)], l('turnL'), l('ttR')) },
  { id: 'pair', name: T('درفتين بلا قاطع', 'Double'), kind: 'casement', w: 1400, h: 1400, root: l => l('double') },
  { id: 'three', name: T('ثابت بالنص', 'Fixed centre'), kind: 'casement', w: 2400, h: 1400, root: (l, w) => V([part(w, .3), part(w, .7)], l('ttL'), l('fixed'), l('ttR')) },
  { id: 'light', name: T('شباك مع هوّاية', 'With top light'), kind: 'casement', w: 1500, h: 1800, root: (l, w, h) => Hz([part(h, .31)], l('tilt'), V([part(w, .5)], l('turnL'), l('ttR'))) },
  { id: 'fixed', name: T('ثابت', 'Fixed'), kind: 'casement', w: 1200, h: 1400, root: l => l('fixed') },
  { id: 'door', name: T('باب بلكون', 'Balcony door'), kind: 'casement', w: 900, h: 2150, door: true, root: l => l('doorR') },
  { id: 'doorside', name: T('باب مع ثابت', 'Door and sidelight'), kind: 'casement', w: 1700, h: 2150, door: true, root: (l, w) => V([part(w, .55)], l('doorL'), l('fixed')) },
  { id: 'doors', name: T('باب درفتين', 'Double door'), kind: 'casement', w: 1700, h: 2150, door: true, root: l => l('doorDouble') },
  { id: 'slide2', name: T('سحّاب درفتين', '2 panels'), kind: 'sliding', w: 2400, h: 2150, root: l => l('slide2') },
  { id: 'slide3', name: T('سحّاب 3 درف', '3 panels'), kind: 'sliding', w: 3300, h: 2200, root: l => l('slide3') },
  { id: 'slide4', name: T('سحّاب 4 درف', '4 panels'), kind: 'sliding', w: 4400, h: 2200, root: l => l('slide4') },
]
export const shapesFor = (s: ProfileSystem) => SHAPES.filter(x => x.kind === s.kind && (s.profiles.meeting || !['pair', 'doors'].includes(x.id)))
export const fits = (s: ProfileSystem, g: Glass) => g.mm >= s.glassMin && g.mm <= s.glassMax

/** A ready drawing with a sensible first choice for everything, so a price shows at once. */
export function shapeInput(cat: Catalog, systemId: string, shapeId: string, size?: { width: number; height: number }, keep?: UnitInput): UnitInput {
  const s = cat.systems.find(x => x.id === systemId)!
  const shape = shapesFor(s).find(x => x.id === shapeId) ?? shapesFor(s)[0]
  const usable = cat.glass.filter(g => g.active && g.kind === 'glass' && fits(s, g))
  const plain = usable[0]?.id ?? '', safe = usable.find(g => g.safety)?.id ?? plain
  const { width, height } = size ?? { width: shape.w, height: shape.h }
  const color = cat.colors.find(c => c.active && c.systemIds.includes(systemId))?.id ?? ''
  const mine = <X extends { id: string; systemIds: string[] }>(list: X[], id?: string) => list.find(x => x.id === id && x.systemIds.includes(systemId))?.id
  const extras = cat.extras.filter(g => g.systemIds.includes(systemId))
  const options = Object.fromEntries(extras.flatMap(g => { const was = keep?.options[g.id]; return g.choices.some(c => c.id === was) ? [[g.id, was!]] : g.required ? [[g.id, g.choices[0].id]] : [] }))
  const box = boxOf(cat, { systemId, options } as UnitInput)
  return {
    type: 'unit', systemId, width, height, root: shape.root(open => ({ k: 'leaf', open, glassId: isDoor(open) || open === 'slide2' || open === 'slide3' || open === 'slide4' ? safe : plain }), width, height - box),
    colorOut: mine(cat.colors, keep?.colorOut) ?? color, colorIn: mine(cat.colors, keep?.colorIn) ?? color,
    hardwareId: mine(cat.hardware, keep?.hardwareId) ?? cat.hardware.find(h => h.active && h.systemIds.includes(systemId))?.id ?? '', swing: keep?.swing ?? 'in', options,
  }
}
