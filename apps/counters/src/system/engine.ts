import { formatMoney, pct, type Calc, type Money, type SpecRow, type Text } from '@sys/core'
import type { Catalog, Fixture, Material, RateKey, Rates } from './catalog'
import type { CounterInput, LineInput, Piece } from './input'
import { nest, type Blank, type Placed } from './nest'
import { EDGE_AT, boxOf, bumpBox, bumpExtra, cutBox, edgesOf, extent, isInner, isSound, newPiece, runsOf, type Box, type Mat } from './shape'

const T = (ar: string, en: string): Text => ({ ar, en })
const cm = (mm: number) => `${Number((mm / 10).toFixed(1))}`
const r2 = (n: number) => Math.round(n * 100) / 100
const letter = (i: number) => 'ABCDEFGH'[i]
/** Stone that must stay around an opening. */
export const RIM: Record<Fixture['kind'], number> = { sink: 50, hob: 50, tap: 20, socket: 20 }
/** A seam keeps this far from an opening when we choose where it goes. */
const CLEAR = 80

/** One rectangle to cut. box is where it sits on its piece; splashes and falls have none. */
export interface Part extends Blank { piece: number; kind: 'top' | 'splash' | 'fall'; run: number; edge: number; start: number; box?: Box; shape?: Box[] }
export interface Plan {
  parts: Part[]; placed: Placed[]; slabs: number; problems: Text[]
  topM2: number; stoneM2: number; edges: Record<string, number>; splashM: number; fallM: number
  seams: number; round: number; clip: number; bump: number; curve: number; usedPct: number
}

/** Where to cut a length so that no part is longer than a slab and no seam falls in an opening. */
export function seamsFor(length: number, max: number, wanted: number[], avoid: [number, number][]): number[] {
  const marks = [...new Set(wanted.filter(x => x > 0 && x < length))].sort((a, b) => a - b)
  const out: number[] = []
  const ends = [0, ...marks, length]
  for (let i = 1; i < ends.length; i++) {
    const from = ends[i - 1], to = ends[i], span = to - from
    if (i > 1) out.push(from)
    if (span <= max) continue
    const least = Math.ceil(span / max)
    let best: number[] = []
    for (let n = least; n <= least + 2; n++) {
      let last = from
      const cuts: number[] = []
      for (let k = 1; k < n; k++) {
        const ideal = from + Math.round((span * k) / n)
        const zone = avoid.find(([a, b]) => ideal > a && ideal < b)
        const at = !zone ? ideal : [zone[0], zone[1]].filter(x => x > last && x < to && x - last <= max).sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0]
        if (at === undefined) break
        cuts.push(at); last = at
      }
      const all = [from, ...cuts, to]
      const fits = cuts.length === n - 1 && all.every((x, k) => k === 0 || (x > all[k - 1] && x - all[k - 1] <= max))
      const clean = fits && cuts.every(c => !avoid.some(([a, b]) => c > a && c < b))
      if (clean) { best = cuts; break }
      if (!best.length) best = Array.from({ length: least - 1 }, (_, k) => from + Math.round((span * (k + 1)) / least))
    }
    out.push(...best)
  }
  return out
}

const NO_RATES = { gap: 5, trim: 20 }
/** Measures a drawing and lays its parts on slabs. Used for the price, the pictures and the cutting plan. */
export function planCounter(m: Pick<Material, 'slabW' | 'slabH' | 'rotate'>, i: Pick<CounterInput, 'pieces' | 'layout'>, fixtures: Pick<Fixture, 'id' | 'kind' | 'w' | 'h'>[], rates: Pick<Rates, 'gap' | 'trim'> = NO_RATES): Plan {
  const problems: Text[] = []
  const parts: Part[] = []
  const out = { topM2: 0, stoneM2: 0, edges: {} as Record<string, number>, splashM: 0, fallM: 0, seams: 0, round: 0, clip: 0, bump: 0, curve: 0 }
  const maxLen = m.slabW - 2 * rates.trim
  const many = i.pieces.length > 1
  const say = (n: number, ar: string, en: string) => problems.push(many ? T(`قطعة ${n + 1}: ${ar}`, `Piece ${n + 1}: ${en}`) : T(ar, en[0].toUpperCase() + en.slice(1)))
  const finish = (profile: string, mm: number) => { out.edges[profile] = (out.edges[profile] ?? 0) + mm }

  i.pieces.forEach((p, n) => {
    if (!isSound(p)) return say(n, 'الأطوال مو راكبة مع بعضها: طول الجنب لازم يكون أكبر من العمق', 'the sizes do not fit together: each side must be longer than the depth')
    const runs = runsOf(p), edges = edgesOf(p)
    out.seams += runs.length - 1

    const openings = p.cuts.flatMap(c => {
      const f = fixtures.find(x => x.id === c.fixtureId)
      if (!f) { say(n, 'في فتحة لصنف انشال من الكتالوج', 'an opening uses an item that was removed'); return [] }
      const b = cutBox(p, c, f), r = runs[b.run], rim = RIM[f.kind]
      if (!r || b.x < r.x + rim || b.y < r.y + rim || b.x + b.w > r.x + r.w - rim || b.y + b.h > r.y + r.h - rim) say(n, `فتحة برا الحجر أو قريبة كتير من الحرف (لازم ${cm(rim)} سم)`, `an opening is outside the stone or too close to its edge (${cm(rim)} cm needed)`)
      return [b]
    })
    openings.forEach((a, k) => { if (openings.slice(0, k).some(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)) say(n, 'في فتحتين فوق بعض', 'two openings overlap') })

    const bumps = p.bumps.flatMap(b => {
      const e = edges[b.edge]
      if (!e || b.at + b.w > e.length) { say(n, 'بروز أطول من الحرف', 'a bump is longer than its edge'); return [] }
      if (p.edges[b.edge].kind === 'fall' || p.edges[b.edge].kind === 'splash') { say(n, 'ما بيصير بروز على حرف عليه شلال أو ظهرية', 'a bump cannot sit on an edge with a waterfall or splash'); return [] }
      out[b.curve ? 'curve' : 'bump']++
      return [{ ...b, e, box: bumpBox(e, b) }]
    })

    runs.forEach((r, k) => {
      const x = r.along === 'x', length = x ? r.w : r.h, origin = x ? r.x : r.y
      const zones = openings.filter(o => o.run === k).map((o): [number, number] => { const a = (x ? o.x : o.y) - origin; return [a - CLEAR, a + (x ? o.w : o.h) + CLEAR] })
      const wanted = p.seams.filter(s => s.run === k).map(s => s.at)
      if (wanted.some(w => zones.some(([a, b]) => w > a + CLEAR && w < b - CLEAR))) say(n, 'في وصلة بتقطع فتحة', 'a seam cuts through an opening')
      // A bump on the short end makes the stone longer, so room is kept for it.
      const ends = bumps.filter(b => EDGE_AT[p.shape][b.edge].run === k && ((x && 'LR'.includes(EDGE_AT[p.shape][b.edge].side)) || (!x && EDGE_AT[p.shape][b.edge].side === 'B')))
      const cuts = seamsFor(length, maxLen - ends.reduce((a, b) => a + b.d, 0), wanted, zones)
      out.seams += cuts.length
      const marks = [0, ...cuts, length]
      for (let s = 1; s < marks.length; s++) {
        const from = origin + marks[s - 1], to = origin + marks[s]
        const own: Box = x ? { x: from, y: r.y, w: to - from, h: r.h } : { x: r.x, y: from, w: r.w, h: to - from }
        const extra = bumps.filter(b => EDGE_AT[p.shape][b.edge].run === k).flatMap(b => {
          const across = b.e.dir.x !== 0 === x
          if (across) {
            const a = Math.max(x ? b.box.x : b.box.y, from), z = Math.min(x ? b.box.x + b.box.w : b.box.y + b.box.h, to)
            return z > a ? [x ? { ...b.box, x: a, w: z - a } : { ...b.box, y: a, h: z - a }] : []
          }
          const low = x ? b.box.x < r.x : b.box.y < r.y
          return (low ? s === 1 : s === marks.length - 1) ? [b.box] : []
        })
        const box = boxOf([own, ...extra].flatMap(q => [{ x: q.x, y: q.y }, { x: q.x + q.w, y: q.y + q.h }]))
        parts.push({ key: `${p.id}.t${k}.${s}`, piece: n, kind: 'top', run: k, edge: -1, start: marks[s - 1], box, shape: [own, ...extra], w: x ? box.w : box.h, h: x ? box.h : box.w })
      }
    })

    edges.forEach((e, k) => {
      const kind = p.edges[k].kind, len = Math.round(e.length)
      const strip = (what: 'splash' | 'fall', h: number) => {
        const marks = [0, ...seamsFor(len, maxLen, [], []), len]
        for (let s = 1; s < marks.length; s++) parts.push({ key: `${p.id}.${what[0]}${k}.${s}`, piece: n, kind: what, run: EDGE_AT[p.shape][k].run, edge: k, start: marks[s - 1], w: marks[s] - marks[s - 1], h })
      }
      if (kind === 'edge') finish(p.edges[k].profile, len + bumps.filter(b => b.edge === k).reduce((a, b) => a + bumpExtra(b), 0))
      if (kind === 'splash') { out.splashM += len / 1000; strip('splash', p.edges[k].h) }
      if (kind === 'fall') { out.fallM += len / 1000; finish(p.edges[k].profile, 2 * p.edges[k].h); strip('fall', p.edges[k].h) }
      const c = p.corners[k]
      if (c.kind !== 'square' && !isInner(p, k)) out[c.kind]++
    })
  })

  // A size typed in the wrong unit can ask for thousands of parts.
  if (parts.length > 300) { problems.push(T('الرسم كبير كتير، راجع المقاسات', 'The drawing is too large. Check the sizes')); parts.length = 0 }
  const laid = nest(parts, { w: m.slabW, h: m.slabH, gap: rates.gap, trim: rates.trim, rotate: m.rotate }, i.layout)
  if (laid.tooBig.length) problems.push(T(`في قطعة أعرض من اللوح (${cm(m.slabW)} × ${cm(m.slabH)} سم)`, `A piece is wider than the slab (${cm(m.slabW)} × ${cm(m.slabH)} cm)`))
  const m2 = (l: Part[]) => l.reduce((n, p) => n + (p.w * p.h) / 1e6, 0)
  out.topM2 = m2(parts.filter(p => p.kind === 'top'))
  out.stoneM2 = m2(parts)
  return { ...out, parts, placed: laid.placed, slabs: laid.slabs, problems, usedPct: laid.slabs ? (out.stoneM2 * 1e8) / (laid.slabs * m.slabW * m.slabH) : 0 }
}

/** From a part's own rectangle on the piece to the slab it is cut from. Null for a part with no place. */
export function toSlab(p: Piece, part: Part, at: Placed | undefined): Mat | null {
  if (!at) return null
  const { x, y, w, h } = part.box ?? { x: 0, y: 0, w: part.w, h: part.h }
  // A mirrored piece is cut mirrored; without this the plan would show the wrong hand.
  const flat: Mat = part.box && part.run > 0
    ? (p.flip ? [0, 1, 1, 0, -y, -x] : [0, -1, 1, 0, -y, x + w])
    : (p.flip && part.box ? [-1, 0, 0, 1, x + w, -y] : [1, 0, 0, 1, -x, -y])
  if (!at.turned) return [flat[0], flat[1], flat[2], flat[3], flat[4] + at.x, flat[5] + at.y]
  const deep = part.run > 0 && part.box ? w : h
  return [-flat[1], flat[0], -flat[3], flat[2], deep - flat[5] + at.x, flat[4] + at.y]
}

const blank = (title: Text, problem?: Text): Calc => ({ title, unitPrice: 0, unitCost: 0, breakdown: [], specs: [], materials: [], problems: problem ? [problem] : [] })
/** Rounds an area up to the shop's step, without letting 2.3000000004 climb a step. */
export const upTo = (n: number, step: number) => (step > 0 ? r2(Math.ceil(Number((n / step).toFixed(6))) * step) : r2(n))

export function priceLine(cat: Catalog, input: LineInput, currency = 'USD'): Calc {
  if (input.type === 'custom') return { ...blank(T(input.title, input.title)), unitPrice: input.price, unitCost: input.cost }
  return priceCounter(cat, input, currency)
}

function priceCounter(cat: Catalog, i: CounterInput, currency: string): Calc {
  const m = cat.materials.find(x => x.id === i.materialId)
  if (!m) return blank(T('حجر محذوف', 'Removed stone'), T('هالحجر ما عاد موجود بالكتالوج', 'This stone is no longer in the catalog'))
  const color = m.colors.find(c => c.id === i.colorId)
  const group = m.groups.find(g => g.id === color?.groupId)
  const out = blank(T(`${m.name.ar} ${color?.name.ar ?? ''}`.trim(), `${m.name.en} ${color?.name.en ?? ''}`.trim()))
  const problem = (ar: string, en: string) => out.problems.push(T(ar, en))
  if (!m.active || (color && !color.active)) problem('هالحجر موقوف من الكتالوج', 'This stone is switched off')
  if (!color || !group) problem('اختار اللون', 'Choose a colour')
  const thick = m.thicknesses.find(t => t.mm === i.thickness)
  if (!thick) problem('اختار السماكة', 'Choose a thickness')
  const list = i.listId ? cat.lists.find(l => l.id === i.listId) : undefined
  if (i.listId && !list?.active) problem('قائمة السعر موقوفة أو محذوفة', 'This price list is switched off or removed')

  const { rates } = cat
  const plan = planCounter(m, i, cat.fixtures, rates)
  out.problems.push(...plan.problems)

  const adjust = { stone: list?.stonePct ?? 0, work: list?.workPct ?? 0, items: list?.itemsPct ?? 0 }
  const add = (label: Text, qty: number, unit: string, kind: keyof typeof adjust, base: Money, cost: Money, fixed = false) => {
    if (qty <= 0 || (!base && !cost)) return
    const rate = fixed ? base : Math.max(0, base + pct(base, adjust[kind]))
    out.breakdown.push({ label, qty, unit, rate, amount: Math.round(qty * rate), cost: Math.round(qty * cost) })
  }
  const spec = (label: Text, value: Text, more: Partial<SpecRow> = {}) => out.specs.push({ label, value, ...more })
  const cmText = (s: string) => T(`${s} سم`, `${s} cm`)

  spec(T('المقاسات', 'Sizes'), (() => {
    const one = (p: Piece) => p.shape === 'rect' ? `${cm(p.a)} × ${cm(p.d)}` : p.shape === 'L' ? `L ${cm(p.a)} × ${cm(p.b)}` : `U ${cm(p.b)} × ${cm(p.a)} × ${cm(p.c)}`
    // Isolated, so sizes keep their order inside Arabic text.
    const all = i.pieces.map(p => `\u2066${one(p)}\u2069`)
    return T(`${all.join('، ')} سم`, `${all.join(', ')} cm`)
  })())
  if (thick) spec(T('السماكة', 'Thickness'), T(`${thick.mm} مم`, `${thick.mm} mm`))

  // ---------- stone ----------
  if (group && thick) {
    const own = list && Object.hasOwn(list.groupPrices, group.id) ? list.groupPrices[group.id] : undefined
    const base = own ?? group.perM2
    const perM2 = base + pct(base, thick.pct), cost = group.costPerM2 + pct(group.costPerM2, thick.pct)
    const slabM2 = r2((m.slabW * m.slabH) / 1e6)
    if (m.billing === 'slab') add(T(`${out.title.ar}، ${plan.slabs} لوح كامل`, `${out.title.en}, ${plan.slabs} whole slabs`), r2(plan.slabs * slabM2), 'm2', 'stone', perM2, cost, own !== undefined)
    else {
      const need = plan.stoneM2 * (1 + m.wastePct / 100)
      const billed = plan.stoneM2 ? upTo(Math.max(need, rates.minM2), rates.stepM2) : 0
      const note = need < rates.minM2 ? T('أقل كمية', 'minimum') : m.wastePct ? T(`مع هدر ${m.wastePct}%`, `with ${m.wastePct}% waste`) : undefined
      add(note ? T(`${out.title.ar}، ${note.ar}`, `${out.title.en}, ${note.en}`) : out.title, billed, 'm2', 'stone', perM2, cost, own !== undefined)
    }
    out.materials.push({ supplierId: m.supplierId, qty: plan.slabs, unit: 'slab', ref: m.id, label: T(`${out.title.ar} ${thick.mm} مم، لوح ${cm(m.slabW)}×${cm(m.slabH)} سم`, `${out.title.en} ${thick.mm} mm, slab ${cm(m.slabW)}×${cm(m.slabH)} cm`) })
  }

  // ---------- work ----------
  const stone = upTo(plan.stoneM2, rates.stepM2), top = upTo(plan.topM2, rates.stepM2)
  add(T('قص وتصنيع', 'Cutting and making'), stone, 'm2', 'work', m.fabPerM2, m.fabCostPerM2)
  let missing = false
  let metres = 0
  const profiles = new Map<string, number>()
  for (const [id, mm] of Object.entries(plan.edges)) profiles.set(id || i.profile, (profiles.get(id || i.profile) ?? 0) + mm)
  for (const [id, mm] of profiles) {
    const e = cat.edges.find(x => x.id === id), len = upTo(mm / 1000, 0.1)
    metres += len
    if (!e) { missing = true; continue }
    if (!e.active) problem(`الحافة "${e.name.ar || e.name.en}" موقوفة`, `Edge "${e.name.en || e.name.ar}" is switched off`)
    add(T(`حافة ${e.name.ar}`, `Edge, ${e.name.en}`), len, 'm', 'work', e.perM, e.costPerM)
    spec(T('الحافة', 'Edge'), T(`${e.name.ar}، ${len} م`, `${e.name.en}, ${len} m`))
  }
  if (missing) problem('اختار شكل الحافة', 'Choose an edge profile')
  const rate = (k: RateKey, label: Text, qty: number, unit: string) => add(label, qty, unit, 'work', rates.items[k].price, rates.items[k].cost)
  rate('splash', T('تركيب الظهرية', 'Splash work'), upTo(plan.splashM, 0.1), 'm')
  rate('fall', T('وصلة شلال 45 درجة', 'Waterfall mitre'), upTo(plan.fallM, 0.1), 'm')
  rate('seam', T('وصلات', 'Seams'), plan.seams, 'pc')
  rate('round', T('زوايا مدورة', 'Rounded corners'), plan.round, 'pc')
  rate('clip', T('زوايا مشطوفة', 'Clipped corners'), plan.clip, 'pc')
  rate('bump', T('بروز مستقيم', 'Straight bump-out'), plan.bump, 'pc')
  rate('curve', T('بروز مقوّس', 'Curved bump-out'), plan.curve, 'pc')
  if (plan.splashM) spec(T('الظهرية', 'Splash'), cmText([...new Set(i.pieces.flatMap(p => p.edges.filter(e => e.kind === 'splash').map(e => cm(e.h))))].join(' / ')))
  if (plan.fallM) spec(T('الشلال', 'Waterfall'), T(`${r2(plan.fallM)} م`, `${r2(plan.fallM)} m`))

  // ---------- openings ----------
  const counted = new Map<string, { f: Fixture; all: number; ours: number }>()
  for (const p of i.pieces) for (const c of p.cuts) {
    const f = cat.fixtures.find(x => x.id === c.fixtureId)
    if (!f) continue
    const row = counted.get(f.id) ?? { f, all: 0, ours: 0 }
    row.all++; if (!c.own && (f.price || f.cost)) row.ours++
    counted.set(f.id, row)
  }
  for (const { f, all, ours } of counted.values()) {
    if (!f.active) problem(`"${f.name.ar || f.name.en}" موقوف من الكتالوج`, `"${f.name.en || f.name.ar}" is switched off`)
    add(T(`فتحة: ${f.name.ar}`, `Opening: ${f.name.en}`), all, 'pc', 'work', f.cut, f.cutCost)
    add(f.name, ours, 'pc', 'items', f.price, f.cost)
    const n = all > 1 ? ` × ${all}` : ''
    const own = (f.price || f.cost) && ours < all
    spec(T('فتحات', 'Openings'), T(`${f.name.ar}${n}${own ? ' (من عند الزبون)' : ''}`, `${f.name.en}${n}${own ? ' (yours)' : ''}`))
    if (ours) out.materials.push({ supplierId: f.supplierId, label: f.name, qty: ours, unit: 'pc', ref: f.id })
  }

  rate('install', T('نقل وتركيب', 'Delivery and fitting'), stone, 'm2')
  for (const id of i.extras) {
    const x = cat.extras.find(e => e.id === id)
    if (!x) { problem('في خدمة انشالت من الكتالوج', 'A service was removed from the catalog'); continue }
    if (!x.active) problem(`"${x.name.ar || x.name.en}" موقوفة`, `"${x.name.en || x.name.ar}" is switched off`)
    add(x.name, x.per === 'job' ? 1 : x.per === 'm2' ? top : metres, x.per === 'job' ? 'pc' : x.per, 'work', x.price, x.cost)
    spec(T('خدمة', 'Service'), x.name)
  }

  if (plan.seams) spec(T('الوصلات', 'Seams'), T(String(plan.seams), String(plan.seams)), { staff: true })
  spec(T('الألواح', 'Slabs'), T(`${plan.slabs}، مستعمل ${Math.round(plan.usedPct)}%`, `${plan.slabs}, ${Math.round(plan.usedPct)}% used`), { staff: true })
  const KIND = { top: T('سطح', 'Top'), splash: T('ظهرية', 'Splash'), fall: T('شلال', 'Waterfall') }
  const cutList = (lang: 'ar' | 'en') => plan.parts.map(p => `${KIND[p.kind][lang]}${p.edge >= 0 ? ` ${letter(p.edge)}` : ''} \u2066${cm(p.w)}×${cm(p.h)}\u2069`).join(lang === 'ar' ? '، ' : ', ')
  if (plan.parts.length) spec(T('قائمة القص (سم)', 'Cut list (cm)'), T(cutList('ar'), cutList('en')), { staff: true })

  out.unitPrice = out.breakdown.reduce((n, r) => n + r.amount, 0)
  out.unitCost = out.breakdown.reduce((n, r) => n + r.cost, 0)
  for (const a of i.alts) {
    const x = priceCounter(cat, switchStone(cat, { ...i, alts: [] }, a.materialId, a.colorId), currency)
    if (!x.problems.length) spec(T('بحجر تاني', 'In another stone'), T(`بديل: ${x.title.ar} بـ ${formatMoney(x.unitPrice, currency)}`, `Or in ${x.title.en}: ${formatMoney(x.unitPrice, currency)}`), { offer: true })
  }
  return out
}

/** The same drawing in another stone. A hand-made layout belongs to one slab size, so it goes. */
export function switchStone(cat: Pick<Catalog, 'materials'>, i: CounterInput, materialId: string, colorId: string): CounterInput {
  const m = cat.materials.find(x => x.id === materialId)
  const thickness = m?.thicknesses.some(t => t.mm === i.thickness) ? i.thickness : m?.thicknesses[0]?.mm ?? i.thickness
  return { ...i, materialId, colorId, thickness, layout: materialId === i.materialId ? i.layout : {} }
}

/** A drawing to start from. The public site starts from shown items only. */
export function defaultInput(cat: Catalog, pieces?: Piece[]): CounterInput | null {
  const m = cat.materials.find(x => x.active && x.colors.some(c => c.active))
  const color = m?.colors.find(c => c.active)
  if (!m || !color) return null
  const known = new Set(cat.fixtures.map(f => f.id))
  const from = pieces ?? [newPiece('p1', 'rect')]
  return {
    type: 'counter', listId: '', materialId: m.id, colorId: color.id, thickness: m.thicknesses[0]?.mm ?? 20, profile: cat.edges.find(e => e.active)?.id ?? '',
    pieces: from.map(p => ({ ...p, cuts: p.cuts.filter(c => known.has(c.fixtureId)) })), extras: cat.extras.filter(e => e.active && e.auto).map(e => e.id), alts: [], layout: {},
  }
}
/** Moves openings back inside a piece after its size changes. */
export function keepInside(p: Piece, fixtures: Pick<Fixture, 'id' | 'kind' | 'w' | 'h'>[]): Piece {
  if (!isSound(p)) return p
  const runs = runsOf(p), size = extent(p)
  return {
    ...p,
    cuts: p.cuts.map(c => {
      const f = fixtures.find(x => x.id === c.fixtureId)
      const x = Math.min(Math.max(c.x, 0), size.w), y = Math.min(Math.max(c.y, 0), size.h)
      if (!f) return { ...c, x, y }
      const near = runs.map(r => ({ r, away: Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h)) })).sort((a, b) => a.away - b.away)[0].r
      const w = near.along === 'x' ? f.w : f.h, h = near.along === 'x' ? f.h : f.w, rim = RIM[f.kind]
      const fit = (v: number, from: number, len: number, half: number) => (len < 2 * (half + rim) ? from + len / 2 : Math.min(Math.max(v, from + half + rim), from + len - half - rim))
      return { ...c, x: Math.round(fit(x, near.x, near.w, w / 2)), y: Math.round(fit(y, near.y, near.h, h / 2)) }
    }),
  }
}
