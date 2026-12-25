import { randomId, type Unit } from '@sys/core'
import { Button, Check, Icon, LengthField, Pick, useApp } from '@sys/ui'
import { useEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from 'react'
import type { Catalog, Color, Material } from '../system/catalog'
import { keepInside, planCounter } from '../system/engine'
import type { CounterInput, Piece } from '../system/input'
import { apply, boxOf, edgesOf, extent, inverse, isInner, isSound, newPiece, onDrawing, placeOf, resize, runsOf, type Pt } from '../system/shape'
import { LETTERS, PlanView, frame, type Grab, type Picked } from './plan'

/** The width an element has on screen. */
export function useWidth<T extends Element>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, set] = useState(600)
  useEffect(() => { const o = new ResizeObserver(([e]) => set(e.contentRect.width || 600)); if (ref.current) o.observe(ref.current); return () => o.disconnect() }, [])
  return [ref, w]
}
const snap = (n: number, to = 10) => Math.round(n / to) * to
const EDGE_NAMES = { raw: { ar: 'عالحيط أو جهاز', en: 'Wall or appliance' }, edge: { ar: 'حافة مشغولة', en: 'Finished edge' }, splash: { ar: 'ظهرية', en: 'Splash' }, fall: { ar: 'شلال للأرض', en: 'Waterfall' } }
/** A free place beside what is already drawn. */
const beside = (pieces: Piece[]) => { const b = boxOf(pieces.flatMap(p => { const q = onDrawing(p); return [{ x: q.x, y: q.y }, { x: q.x + q.w, y: q.y + q.h }] })); return { x: snap(b.x), y: snap(b.y + b.h + 700) } }

type Drag = { grab: Grab; from: Pt; start: Piece[]; moved: boolean } | { grab: 'draw'; from: Pt; to: Pt }

/** Draws the counters: drag to add, move and resize; click an edge or an opening to change it. */
export function Board({ input, cat, material, color, photo, unit, onChange, simple }: { input: CounterInput; cat: Catalog; material: Material; color: Color; photo?: string | null; unit: Unit; onChange(i: CounterInput): void; simple?: boolean }) {
  const { t, tx } = useApp()
  const [box, px] = useWidth<HTMLDivElement>()
  const svg = useRef<SVGSVGElement>(null)
  const [picked, pick] = useState<Picked | null>({ piece: input.pieces[0].id })
  const [draft, setDraft] = useState<Piece[] | null>(null)
  const [drawing, setDrawing] = useState(false)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [past, setPast] = useState<Piece[][]>([])
  const pieces = draft ?? input.pieces
  const plan = useMemo(() => planCounter(material, { pieces, layout: input.layout }, cat.fixtures, cat.rates), [material, pieces, input.layout, cat])
  // The view holds still while something is dragged.
  const still = useMemo(() => { const f = frame(input.pieces, simple ? 380 : 480), w = Math.max(f.w, 2600), h = Math.max(f.h, simple ? 1300 : 1700); return { x: f.x - (w - f.w) / 2, y: f.y - (h - f.h) / 2, w, h } }, [input.pieces, simple])

  const commit = (next: Piece[], keep = true) => { if (keep) setPast([...past.slice(-30), input.pieces]); onChange({ ...input, pieces: next }) }
  const current = pieces.find(p => p.id === picked?.piece) ?? pieces[0]
  const change = (p: Piece) => commit(input.pieces.map(x => (x.id === p.id ? keepInside(p, cat.fixtures) : x)))
  const add = (p: Piece) => { commit([...input.pieces, p]); pick({ piece: p.id }) }
  const remove = (id: string) => { const next = input.pieces.filter(p => p.id !== id); if (next.length) { commit(next); pick({ piece: next[0].id }) } }

  const spot = (e: PointerEvent): Pt => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return { x: p.x, y: p.y } }
  const grab = (e: PointerEvent, g: Grab) => {
    if (drawing || !e.isPrimary) return
    e.stopPropagation()
    const id = input.pieces[g.piece].id
    pick(g.what === 'edge' ? { piece: id, edge: g.edge } : g.what === 'cut' ? { piece: id, cut: g.cut } : { piece: id })
    svg.current!.setPointerCapture(e.pointerId)
    setDrag({ grab: g, from: spot(e), start: input.pieces, moved: false })
  }
  const move = (e: PointerEvent) => {
    if (!drag) return
    const now = spot(e)
    if (drag.grab === 'draw') return setDrag({ ...drag, to: now })
    const { grab: g, from, start } = drag as Exclude<Drag, { grab: 'draw' }>
    if (g.what === 'edge') return
    if (!(drag as { moved: boolean }).moved && Math.hypot(now.x - from.x, now.y - from.y) < (still.w / px) * 5) return
    const p = start[g.piece]
    let next: Piece
    if (g.what === 'piece') {
      next = { ...p, x: snap(p.x + now.x - from.x), y: snap(p.y + now.y - from.y) }
      // Pull towards the lines of the other pieces.
      const mine = onDrawing(next), near = (still.w / px) * 9
      for (const [axis, size] of [['x', 'w'], ['y', 'h']] as const) {
        const lines = start.flatMap((o, i) => { if (i === g.piece) return []; const b = onDrawing(o); return [b[axis], b[axis] + b[size]] })
        const pull = lines.flatMap(l => [l - mine[axis], l - mine[axis] - mine[size]]).sort((a, b) => Math.abs(a) - Math.abs(b))[0]
        if (pull !== undefined && Math.abs(pull) < near) next = { ...next, [axis]: next[axis] + pull }
      }
    } else {
      const back = inverse(placeOf(p)), a = apply(back, from), b = apply(back, now)
      if (g.what === 'cut') next = keepInside({ ...p, cuts: p.cuts.map(c => (c.id === g.cut ? { ...c, x: snap(c.x + b.x - a.x, 5), y: snap(c.y + b.y - a.y, 5) } : c)) }, cat.fixtures)
      else if (g.what === 'size') { next = resize(p, { [g.key]: Math.min(20_000, Math.max(100, snap(p[g.key] + b[g.axis] - a[g.axis]))) }); if (!isSound(next)) return; next = keepInside(next, cat.fixtures) } else return
    }
    setDrag({ ...(drag as Exclude<Drag, { grab: 'draw' }>), moved: true })
    setDraft(start.map((x, i) => (i === g.piece ? next : x)))
  }
  const drop = () => {
    if (drag?.grab === 'draw') {
      const b = boxOf([drag.from, drag.to])
      if (b.w > 150 && b.h > 150) {
        // A tall counter is a long one turned a quarter.
        const tall = b.h > b.w
        add(newPiece(randomId(6), 'rect', { x: snap(b.x), y: snap(b.y), a: snap(tall ? b.h : b.w), d: snap(tall ? b.w : b.h), turn: tall ? 3 : 0 }))
      }
      setDrawing(false)
    } else if (draft) commit(draft)
    setDrag(null); setDraft(null)
  }
  const ghost = drag?.grab === 'draw' ? boxOf([drag.from, drag.to]) : null
  return <div className="board2">
    {!simple && <div className="tools row">
      <Button small aria-pressed={drawing} onClick={() => setDrawing(!drawing)}><Icon name="plus" />{t('ارسم بالسحب', 'Draw')}</Button>
      {(['rect', 'L', 'U'] as const).map(s => <Button key={s} small onClick={() => add(newPiece(randomId(6), s, beside(input.pieces)))}>{s === 'rect' ? t('مستطيل', 'Rectangle') : s}</Button>)}
      <Button small kind="quiet" disabled={!past.length} onClick={() => { onChange({ ...input, pieces: past.at(-1)! }); setPast(past.slice(0, -1)) }}>{t('تراجع', 'Undo')}</Button>
      {drawing && <small>{t('اسحب على اللوحة لترسم سطح جديد.', 'Drag on the board to draw a new top.')}</small>}</div>}
    <div ref={box} className={`paperboard ${drawing ? 'drawing' : ''}`}>
      <PlanView svgRef={svg} pieces={pieces} plan={plan} color={color} material={material} fixtures={cat.fixtures} photo={photo} unit={unit} view={still} px={px} picked={picked} letters onGrab={grab}
        onPointerDown={e => { if (drawing) { svg.current!.setPointerCapture(e.pointerId); const p = spot(e); setDrag({ grab: 'draw', from: p, to: p }) } }} onPointerMove={move} onPointerUp={drop} onPointerCancel={() => { setDrag(null); setDraft(null) }}>
        {ghost && <rect x={ghost.x} y={ghost.y} width={ghost.w} height={ghost.h} className="ghost" strokeWidth={(2 * still.w) / px} />}
      </PlanView>
    </div>
    {input.pieces.length > 1 && <div className="chips">{input.pieces.map((p, i) => <button key={p.id} type="button" aria-pressed={current.id === p.id} onClick={() => pick({ piece: p.id })}>{t('قطعة', 'Piece')} {i + 1}</button>)}</div>}
    <Inspector key={current.id} p={current} cat={cat} unit={unit} picked={picked} pick={pick} change={change} simple={simple} names={EDGE_NAMES}
      onCopy={() => add({ ...current, id: randomId(6), ...beside(input.pieces) })} onRemove={input.pieces.length > 1 ? () => remove(current.id) : undefined} tx={tx} />
  </div>
}

function Inspector({ p, cat, unit, picked, pick, change, simple, names, onCopy, onRemove, tx }: { p: Piece; cat: Catalog; unit: Unit; picked: Picked | null; pick(p: Picked): void; change(p: Piece): void; simple?: boolean; names: typeof EDGE_NAMES; onCopy(): void; onRemove?: () => void; tx(x?: { ar: string; en: string }): string }) {
  const { t } = useApp()
  const up = (c: Partial<Piece>) => change({ ...p, ...c })
  const size = (key: 'a' | 'b' | 'c' | 'd' | 'e' | 'f', label: string) => <LengthField key={key} label={label} unit={unit} value={p[key]} onChange={n => { if (n > 0 && n <= 20_000) change(resize(p, { [key]: n })) }} />
  const edge = (i: number, c: Partial<Piece['edges'][number]>) => up({ edges: p.edges.map((e, k) => (k === i ? { ...e, ...c } : e)) })
  const kindOf = (i: number, kind: Piece['edges'][number]['kind']) => edge(i, { kind, h: kind === 'fall' ? 900 : kind === 'splash' ? 100 : p.edges[i].h })
  const lengths = edgesOf(p).map(e => e.length)
  const outer = p.corners.map((_, i) => i).filter(i => !isInner(p, i))
  const list = (l: typeof cat.fixtures) => l.map(f => ({ id: f.id, label: tx(f.name) }))
  const usable = cat.fixtures.filter(f => f.active)
  const chosen = picked?.piece === p.id ? picked : null
  const runs = runsOf(p)
  const runName = (k: number) => k === 0 ? t('الظهر', 'Back') : k === 1 ? t('الجنب الأول', 'First leg') : t('الجنب التاني', 'Second leg')
  const edgeRow = (i: number) => <div key={i} className={`edgerow ${chosen?.edge === i ? 'on' : ''}`}><b>{LETTERS[i]}</b>
    <Pick label={t('الحرف', 'Edge')} value={p.edges[i].kind} onChange={k => kindOf(i, k)} items={(Object.keys(names) as (keyof typeof names)[]).map(id => ({ id, label: tx(names[id]) }))} />
    {(p.edges[i].kind === 'splash' || p.edges[i].kind === 'fall') && <LengthField label={t('الارتفاع', 'Height')} unit={unit} value={p.edges[i].h} onChange={h => h > 0 && edge(i, { h })} />}
    {!simple && (p.edges[i].kind === 'edge' || p.edges[i].kind === 'fall') && <Pick label={t('الشكل', 'Profile')} value={p.edges[i].profile} onChange={profile => edge(i, { profile })} items={[{ id: '', label: t('متل الباقي', 'Same as the rest') }, ...cat.edges.filter(e => e.active || e.id === p.edges[i].profile).map(e => ({ id: e.id, label: tx(e.name) }))]} />}</div>
  const cutRow = (c: Piece['cuts'][number]) => {
    const f = cat.fixtures.find(x => x.id === c.fixtureId), set = (n: Partial<typeof c>) => up({ cuts: p.cuts.map(x => (x.id === c.id ? { ...x, ...n } : x)) })
    return <div key={c.id} className={`edgerow ${chosen?.cut === c.id ? 'on' : ''}`} onFocus={() => pick({ piece: p.id, cut: c.id })}>
      <Pick label={t('الفتحة', 'Opening')} value={c.fixtureId} onChange={fixtureId => set({ fixtureId })} items={list(cat.fixtures.filter(x => x.active || x.id === c.fixtureId))} />
      {!simple && <><LengthField label={t('المركز من أول القطعة', 'Centre along')} unit={unit} value={c.x} onChange={x => set({ x })} /><LengthField label={t('المركز من الظهر', 'Centre from the back')} unit={unit} value={c.y} onChange={y => set({ y })} /></>}
      {f && (simple ? f.kind === 'sink' : f.price > 0 || c.own) && <Check label={simple ? t('عندي مغسلة', 'I have my own') : t('من عند الزبون', 'Customer brings it')} value={c.own} onChange={own => set({ own })} />}
      <button type="button" className="iconbtn" aria-label={t('شيل الفتحة', 'Remove opening')} onClick={() => up({ cuts: p.cuts.filter(x => x.id !== c.id) })}><Icon name="close" /></button></div>
  }
  const addCut = (fixtureId: string) => { const id = randomId(6), f = cat.fixtures.find(x => x.id === fixtureId), sink = p.cuts.find(c => cat.fixtures.find(x => x.id === c.fixtureId)?.kind === 'sink')
    // A tap goes behind the sink; anything else to the middle, then along until it is free.
    const at = f?.kind === 'tap' && sink ? { x: sink.x, y: 55 } : { x: Math.round((p.a * (p.cuts.length + 1)) / (p.cuts.length + 2)), y: Math.round(p.d / 2) }
    up({ cuts: [...p.cuts, { id, fixtureId, own: false, ...at }] }); pick({ piece: p.id, cut: id }) }
  return <div className="inspector">
    <div className="grid3">{p.shape === 'rect' ? <>{size('a', t('الطول', 'Length'))}{size('d', t('العمق', 'Depth'))}</> : <>{size('a', t('طول الظهر', 'Back length'))}{size('d', t('عمقه', 'Its depth'))}{size('b', t('طول الجنب الأول', 'First side'))}{size('e', t('عمقه', 'Its depth'))}{p.shape === 'U' && <>{size('c', t('طول الجنب التاني', 'Second side'))}{size('f', t('عمقه', 'Its depth'))}</>}</>}</div>
    <div className="row">{(!simple || p.shape !== 'rect') && <Button small onClick={() => up({ flip: !p.flip })}>{t('اقلبه يمين يسار', 'Mirror')}</Button>}
      {!simple && <><Button small onClick={() => { const { w, h } = extent(p), swap = p.turn % 2 === 0; up({ turn: (p.turn + 1) % 4, x: p.x + Math.round((swap ? w - h : h - w) / 2), y: p.y + Math.round((swap ? h - w : w - h) / 2) }) }}>{t('لفّه', 'Turn')}</Button><Button small onClick={onCopy}>{t('نسخ القطعة', 'Duplicate')}</Button></>}
      {onRemove && <Button small kind="danger" onClick={onRemove}>{t('حذف القطعة', 'Remove piece')}</Button>}</div>
    {chosen?.edge !== undefined && <section><h3>{t('الحرف المختار', 'Selected edge')}</h3>{edgeRow(chosen.edge)}</section>}
    <section><h3>{t('المغاسل والفتحات', 'Sinks and openings')}</h3>{p.cuts.map(cutRow)}
      {usable.length > 0 && <select className="adder" aria-label={t('ضيف فتحة', 'Add an opening')} value="" onChange={e => e.target.value && addCut(e.target.value)}><option value="">{t('+ ضيف مغسلة أو فتحة', '+ Add a sink or opening')}</option>{list(usable).map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select>}</section>
    <details><summary>{t('كل الحروف', 'All edges')} ({LETTERS.slice(0, p.edges.length).split('').join(' ')})</summary>{p.edges.map((_, i) => edgeRow(i))}</details>
    {!simple && <details><summary>{t('الزوايا والبروزات والوصلات', 'Corners, bump-outs and seams')}</summary>
      <h4>{t('الزوايا', 'Corners')}</h4>{outer.map(i => { const c = p.corners[i], set = (n: Partial<typeof c>) => up({ corners: p.corners.map((x, k) => (k === i ? { ...x, ...n } : x)) }); return <div key={i} className="edgerow"><b>{LETTERS[(i + p.edges.length - 1) % p.edges.length]}{LETTERS[i]}</b>
        <Pick label={t('الزاوية', 'Corner')} value={c.kind} onChange={kind => set({ kind })} items={[{ id: 'square', label: t('قائمة', 'Square') }, { id: 'round', label: t('مدورة', 'Rounded') }, { id: 'clip', label: t('مشطوفة', 'Clipped') }]} />{c.kind !== 'square' && <LengthField label={t('القياس', 'Size')} unit={unit} value={c.r} onChange={r => r > 0 && set({ r })} />}</div> })}
      <h4>{t('البروزات', 'Bump-outs')}</h4>{p.bumps.map(b => { const set = (n: Partial<typeof b>) => up({ bumps: p.bumps.map(x => (x.id === b.id ? { ...x, ...n } : x)) }); return <div key={b.id} className="edgerow">
        <Pick label={t('على الحرف', 'On edge')} value={String(b.edge)} onChange={e => set({ edge: Number(e) })} items={p.edges.map((_, i) => ({ id: String(i), label: LETTERS[i] }))} /><LengthField label={t('يبدأ من', 'Starts at')} unit={unit} value={b.at} onChange={at => at >= 0 && set({ at })} /><LengthField label={t('العرض', 'Width')} unit={unit} value={b.w} onChange={w => w > 0 && set({ w })} /><LengthField label={t('البروز', 'Sticks out')} unit={unit} value={b.d} onChange={d => d > 0 && set({ d })} />
        <Check label={t('مقوّس', 'Curved')} value={b.curve} onChange={curve => set({ curve })} /><button type="button" className="iconbtn" aria-label={t('شيل البروز', 'Remove bump-out')} onClick={() => up({ bumps: p.bumps.filter(x => x.id !== b.id) })}><Icon name="close" /></button></div> })}
      {p.bumps.length < 8 && <Button small onClick={() => { const i = Math.max(0, p.edges.findIndex(e => e.kind === 'edge')), w = Math.min(900, snap(lengths[i] / 2)); up({ bumps: [...p.bumps, { id: randomId(6), edge: i, at: snap((lengths[i] - w) / 2), w, d: 150, curve: true }], edges: p.edges.map((e, k) => (k === i ? { ...e, kind: 'edge' } : e)) }) }}>{t('زيد بروز', 'Add a bump-out')}</Button>}
      <h4>{t('وصلات بمكان محدد', 'Seams in a chosen place')}</h4><p className="muted">{t('إذا السطح أطول من اللوح منقسمه لحالنا وبعيد عن المغسلة.', 'A top longer than the slab is split for you, away from the sink.')}</p>
      {p.seams.map(s => { const set = (n: Partial<typeof s>) => up({ seams: p.seams.map(x => (x.id === s.id ? { ...x, ...n } : x)) }); return <div key={s.id} className="edgerow">{runs.length > 1 && <Pick label={t('الجزء', 'Part')} value={String(s.run)} onChange={r => set({ run: Number(r) })} items={runs.map((_, k) => ({ id: String(k), label: runName(k) }))} />}<LengthField label={t('البعد عن أول الجزء', 'Distance from its start')} unit={unit} value={s.at} onChange={at => at > 0 && set({ at })} /><button type="button" className="iconbtn" aria-label={t('شيل الوصلة', 'Remove seam')} onClick={() => up({ seams: p.seams.filter(x => x.id !== s.id) })}><Icon name="close" /></button></div> })}
      {p.seams.length < 12 && <Button small onClick={() => up({ seams: [...p.seams, { id: randomId(6), run: 0, at: snap(p.a / 2) }] })}>{t('زيد وصلة', 'Add a seam')}</Button>}
    </details>}
  </div>
}
