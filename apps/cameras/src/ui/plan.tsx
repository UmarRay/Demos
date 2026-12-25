import { memo, useEffect, useId, useMemo, useRef, useState, type PointerEvent as RPointer, type ReactNode } from 'react'
import { fromMm } from '@sys/core'
import { useApp } from '@sys/ui'
import type { Catalog, Product, SystemKind } from '../system/catalog'
import { blindSpots, cablePath, isNode, reach, sight } from '../system/plan'
import { LEVELS, type Comment, type Device, type Floor, type Install, type InstallStatus, type Level, type Point, type Wall } from '../system/survey'
import { GlyphPath, SYSTEM } from './glyphs'

export const LEVEL_TEXT: Record<Level, { ar: string; en: string }> = {
  detect: { ar: 'كشف حركة', en: 'Detect movement' }, observe: { ar: 'متابعة الحدث', en: 'Follow events' }, recognise: { ar: 'تمييز شخص معروف', en: 'Recognise a known person' }, identify: { ar: 'تحديد هوية', en: 'Identify a stranger' },
}
/** One hue, stronger where the picture is sharper. */
export const LEVEL_COLOR: Record<Level | 'far', string> = { far: '#dfe7fb', detect: '#b9cbf8', observe: '#8aa9f3', recognise: '#5580ea', identify: '#2456d6' }
export const INSTALL_COLOR: Record<InstallStatus, string> = { planned: '#8b90a0', cabled: '#c98a00', mounted: '#2456d6', live: '#17804a', issue: '#c32014' }

export type Target = { kind: 'device' | 'cable' | 'wall' | 'room' | 'turn' | 'comment'; id: string }
export interface Show { hidden: SystemKind[]; cover: boolean; cables: boolean; blind: boolean; names: boolean }
export const SHOW: Show = { hidden: [], cover: true, cables: true, blind: false, names: true }

const Cover = memo(function Cover({ walls, d, p, levels, id }: { walls: Wall[]; d: Device; p: Product; levels: Record<Level, number>; id: string }) {
  const c = p.cover!
  const shape = useMemo(() => sight({ walls }, d, c.range).map(q => `${q.x},${q.y}`).join(' '), [walls, d.x, d.y, d.angle, d.fov, c.range])
  if (!c.px) return <polygon points={shape} fill={SYSTEM[p.system].color} opacity=".16" />
  return <g opacity=".5"><clipPath id={id}><polygon points={shape} /></clipPath><g clipPath={`url(#${CSS.escape(id)})`}>
    <circle cx={d.x} cy={d.y} r={c.range * 1.01} fill={LEVEL_COLOR.far} />
    {LEVELS.map(l => <circle key={l} cx={d.x} cy={d.y} r={Math.min(c.range * 1.01, reach(c.px, d.fov, levels[l]))} fill={LEVEL_COLOR[l]} />)}
  </g></g>
})

interface Props {
  floor: Floor; cat: Catalog; image?: string; show?: Show; selected?: Target | null
  installs?: Install[]; comments?: Comment[]
  /** edit: gestures draw and move. view: the page still scrolls under a finger. */
  mode: 'edit' | 'view' | 'arrange'
  cursor?: string
  onDown?(at: Point, target: Target | null, e: RPointer): void
  onMove?(at: Point, e: RPointer): void
  onUp?(at: Point): void
  children?: ReactNode; label: string
}
/** The floor with everything on it. Sizes on screen stay the same at any zoom. */
export function PlanCanvas({ floor: f, cat, image, show = SHOW, selected, installs, comments, mode, cursor, onDown, onMove, onUp, children, label }: Props) {
  const { t, tx, settings } = useApp()
  const uid = useId()
  const svg = useRef<SVGSVGElement>(null)
  const margin = Math.max(f.w, f.h) * 0.03
  const fit = { x: -margin, y: -margin, w: f.w + 2 * margin, h: f.h + 2 * margin }
  const [view, setView] = useState(fit)
  const [px, setPx] = useState(800)
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const pan = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => setView(fit), [f.id, f.w, f.h]) // eslint-disable-line
  useEffect(() => { const ro = new ResizeObserver(() => setPx(svg.current?.clientWidth || 800)); ro.observe(svg.current!); return () => ro.disconnect() }, [])
  // The drawing is letterboxed, so the tighter side decides the scale.
  const box = svg.current ? Math.max(view.w / px, view.h / (svg.current.clientHeight || px)) : view.w / px
  const u = box // millimetres per screen pixel
  const at = (e: { clientX: number; clientY: number }): Point => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return { x: p.x, y: p.y } }
  const zoom = (k: number, c = { x: view.x + view.w / 2, y: view.y + view.h / 2 }) => setView(v => {
    const w = Math.min(Math.max(v.w * k, 2000), fit.w * 3), r = w / v.w
    return { x: c.x - (c.x - v.x) * r, y: c.y - (c.y - v.y) * r, w, h: v.h * r }
  })
  useEffect(() => {
    const el = svg.current!
    const wheel = (e: WheelEvent) => { if (mode !== 'edit' && !e.ctrlKey) return; e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004), at(e)) }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  })
  const targetOf = (e: RPointer): Target | null => { const el = (e.target as Element).closest('[data-kind]') as SVGElement | null; return el ? { kind: el.dataset.kind as Target['kind'], id: el.dataset.id! } : null }
  const down = (e: RPointer<SVGSVGElement>) => {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.current.size > 1) { pan.current = null; onUp?.(at(e)); return }
    const target = targetOf(e)
    if (mode !== 'view' || target) try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* the pointer is already gone */ }
    if (e.button === 1 || (!target && cursor === undefined && mode === 'edit')) pan.current = { x: e.clientX, y: e.clientY }
    onDown?.(at(e), target, e)
  }
  const move = (e: RPointer<SVGSVGElement>) => {
    const last = fingers.current.get(e.pointerId)
    if (last && fingers.current.size === 2 && mode === 'edit') {
      const other = [...fingers.current].find(([id]) => id !== e.pointerId)![1]
      const before = Math.hypot(last.x - other.x, last.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y)
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (before > 10 && after > 10) zoom(before / after, at({ clientX: (e.clientX + other.x) / 2, clientY: (e.clientY + other.y) / 2 }))
      return
    }
    if (last) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pan.current) { const dx = (e.clientX - pan.current.x) * u, dy = (e.clientY - pan.current.y) * u; pan.current = { x: e.clientX, y: e.clientY }; setView(v => ({ ...v, x: v.x - dx, y: v.y - dy })); return }
    onMove?.(at(e), e)
  }
  const up = (e: RPointer<SVGSVGElement>) => { const alone = fingers.current.size <= 1; fingers.current.delete(e.pointerId); pan.current = null; if (alone) onUp?.(at(e)) }

  const product = (id: string) => cat.products.find(p => p.id === id)
  const visible = f.devices.filter(d => { const p = product(d.productId); return !p || !show.hidden.includes(p.system) })
  const blind = useMemo(() => (show.blind ? blindSpots(f, cat) : null), [show.blind, f, cat])
  const unit = settings?.unit ?? 'm'
  const bar = [1000, 2000, 5000, 10_000, 20_000, 50_000].find(n => n / u > 60) ?? 100_000
  const isOn = (kind: Target['kind'], id: string) => selected?.kind === kind && selected.id === id
  const R = 15 * u
  return <div className={`plan ${mode}`}>
    <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} style={{ aspectRatio: `${fit.w} / ${fit.h}`, cursor }} role="img" aria-label={label} direction="ltr" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <defs><pattern id={`${uid}g`} width="1000" height="1000" patternUnits="userSpaceOnUse"><path d="M1000 0H0V1000" fill="none" stroke="#e3e6ee" strokeWidth={u} /></pattern></defs>
      <rect width={f.w} height={f.h} fill="#fbfbfd" /><rect width={f.w} height={f.h} fill={`url(#${uid}g)`} />
      {image && <image href={image} width={f.w} height={f.h} preserveAspectRatio="none" opacity=".75" />}
      {f.rooms.map(r => <g key={r.id} data-kind="room" data-id={r.id}><rect x={r.x} y={r.y} width={r.w} height={r.h} fill={r.outdoor ? '#e9efd9' : '#fff'} fillOpacity={image ? 0.35 : 1} stroke={isOn('room', r.id) ? '#d1430a' : r.outdoor ? '#a9b78a' : 'none'} strokeWidth={(isOn('room', r.id) ? 3 : 1.5) * u} strokeDasharray={r.outdoor && !isOn('room', r.id) ? `${6 * u} ${5 * u}` : undefined} /></g>)}
      {show.cover && visible.map(d => { const p = product(d.productId); return p?.cover ? <Cover key={d.id} id={`${uid}${d.id}`} walls={f.walls} d={d} p={p} levels={cat.setup.levels} /> : null })}
      {blind?.blind.map((p, i) => <rect key={i} x={p.x - blind.step / 2} y={p.y - blind.step / 2} width={blind.step} height={blind.step} fill="#e2231a" opacity=".2" pointerEvents="none" />)}
      {f.walls.filter(w => w.kind === 'wall').map(w => <g key={w.id} data-kind="wall" data-id={w.id}><line {...ends(w)} stroke="transparent" strokeWidth={Math.max(260, 14 * u)} /><line {...ends(w)} stroke={isOn('wall', w.id) ? '#d1430a' : '#20243a'} strokeWidth={Math.max(140, 2 * u)} strokeLinecap="square" /></g>)}
      {f.walls.filter(w => w.kind !== 'wall').map(w => <g key={w.id} data-kind="wall" data-id={w.id}><line {...ends(w)} stroke={isOn('wall', w.id) ? '#d1430a' : w.kind === 'door' ? '#fff' : '#a8d3ea'} strokeWidth={Math.max(190, 3 * u)} /><line {...ends(w)} stroke={w.kind === 'door' ? '#b98a4b' : '#4c8fb3'} strokeWidth={Math.max(40, u)} /></g>)}
      {show.names && f.rooms.map(r => r.w / u > 60 && <text key={r.id} x={r.x + r.w / 2} y={r.outdoor ? r.y + r.h - 9 * u : r.y + r.h / 2} fontSize={13 * u} textAnchor="middle" fill="#4a5068" pointerEvents="none" className="halo" strokeWidth={3 * u}>{r.name}</text>)}
      {show.cables && f.cables.map(c => {
        const path = cablePath(f, c), type = cat.cables.find(x => x.id === c.cableId), color = SYSTEM[type?.systems[0] ?? 'network'].color
        const free = [...(c.from ? [] : path.slice(0, 1)), ...(c.to ? [] : path.slice(-1))]
        const points = path.map(p => `${p.x},${p.y}`).join(' ')
        return <g key={c.id} data-kind="cable" data-id={c.id}><polyline points={points} fill="none" stroke="transparent" strokeWidth={16 * u} /><polyline points={points} fill="none" stroke={isOn('cable', c.id) ? '#d1430a' : color} strokeWidth={(isOn('cable', c.id) ? 4 : 1.8) * u} strokeLinejoin="round" strokeDasharray={isOn('cable', c.id) ? undefined : `${7 * u} ${3 * u}`} />{free.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={5 * u} fill="#fff" stroke="#c32014" strokeWidth={2 * u} />)}</g>
      })}
      {visible.map(d => {
        const p = product(d.productId), on = isOn('device', d.id), system = p?.system ?? 'network', state = installs && (installs.find(i => i.deviceId === d.id)?.status ?? 'planned')
        const turns = !!p?.cover && d.fov < 360, a = (d.angle * Math.PI) / 180
        return <g key={d.id} data-kind="device" data-id={d.id} className="device" style={{ touchAction: mode === 'view' ? undefined : 'none' }}><title>{`${d.label} ${tx(p?.name)}`}</title>
          <circle cx={d.x} cy={d.y} r={22 * u} fill="transparent" />
          {turns && <path d={`M${R + 7 * u} 0L${R - 2 * u} ${-7 * u}V${7 * u}Z`} transform={`translate(${d.x} ${d.y}) rotate(${d.angle})`} fill={state ? INSTALL_COLOR[state] : SYSTEM[system].color} />}
          {on && (isNode(p) ? <rect x={d.x - R - 5 * u} y={d.y - R - 5 * u} width={2 * R + 10 * u} height={2 * R + 10 * u} rx={7 * u} fill="none" stroke="#d1430a" strokeWidth={3 * u} /> : <circle cx={d.x} cy={d.y} r={R + 5 * u} fill="none" stroke="#d1430a" strokeWidth={3 * u} />)}
          <rect x={d.x - R} y={d.y - R} width={2 * R} height={2 * R} rx={isNode(p) ? 5 * u : R} fill={state ? INSTALL_COLOR[state] : d.existing ? '#fff' : SYSTEM[system].color} stroke={d.existing ? SYSTEM[system].color : '#fff'} strokeWidth={2 * u} strokeDasharray={d.optional ? `${4 * u} ${3 * u}` : undefined} />
          <g transform={`translate(${d.x - 9 * u} ${d.y - 9 * u}) scale(${(18 * u) / 24})`} color={d.existing && !state ? SYSTEM[system].color : '#fff'}><GlyphPath glyph={p?.glyph ?? 'part'} /></g>
          {show.names && <text x={d.x} y={d.y + R + 13 * u} fontSize={12 * u} fontWeight="600" textAnchor="middle" fill="#171b33" className="halo" strokeWidth={3 * u}>{d.label}</text>}
          {on && turns && mode !== 'view' && <g data-kind="turn" data-id={d.id} className="turn"><line x1={d.x + Math.cos(a) * (R + 7 * u)} y1={d.y + Math.sin(a) * (R + 7 * u)} x2={d.x + Math.cos(a) * 52 * u} y2={d.y + Math.sin(a) * 52 * u} stroke="#d1430a" strokeWidth={2 * u} /><circle cx={d.x + Math.cos(a) * 62 * u} cy={d.y + Math.sin(a) * 62 * u} r={11 * u} fill="#fff" stroke="#d1430a" strokeWidth={3 * u} /><circle cx={d.x + Math.cos(a) * 62 * u} cy={d.y + Math.sin(a) * 62 * u} r={20 * u} fill="transparent" /></g>}
        </g>
      })}
      {comments?.filter(c => c.floorId === f.id && !c.done && c.x !== null).map(c => <g key={c.id} data-kind="comment" data-id={c.id}><title>{c.text}</title><path d="M-11-26h22v16H4L0-3l-4-7h-7z" transform={`translate(${c.x} ${c.y}) scale(${u * (isOn('comment', c.id) ? 1.3 : 1)})`} fill="#f7c82b" stroke="#171b33" strokeWidth="1.500" /></g>)}
      {children}
    </svg>
    <div className="planbar" dir="ltr"><i style={{ width: bar / u }} /><span>{fromMm(bar, unit)} {unit}</span></div>
    <div className="planzoom"><button type="button" aria-label={t('قرّب', 'Zoom in')} onClick={() => zoom(0.75)}>+</button><button type="button" aria-label={t('بعّد', 'Zoom out')} onClick={() => zoom(1.33)}>−</button><button type="button" aria-label={t('كل المخطط', 'Fit the plan')} onClick={() => setView(fit)}>⤢</button></div>
  </div>
}
const ends = (w: Wall) => ({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 })

export function LevelKey({ levels }: { levels: Record<Level, number> }) {
  const { tx, t } = useApp()
  return <ul className="levelkey" aria-label={t('وضوح الصورة', 'Picture detail')}>{LEVELS.toReversed().map(l => <li key={l} title={`${levels[l]} px/m`}><i style={{ background: LEVEL_COLOR[l] }} />{tx(LEVEL_TEXT[l])}</li>)}</ul>
}
/** Switches for what the plan shows. Systems that are not on the floor are left out. */
export function Layers({ show, onChange, floor, cat }: { show: Show; onChange(s: Show): void; floor: Floor; cat: Catalog }) {
  const { t, tx } = useApp()
  const systems = [...new Set(floor.devices.map(d => cat.products.find(p => p.id === d.productId)?.system).filter(s => !!s))]
  const flip = (label: string, on: boolean, next: Show) => <button key={label} type="button" aria-pressed={on} onClick={() => onChange(next)}>{label}</button>
  return <div className="chips layers" role="group" aria-label={t('شو بيظهر عالمخطط', 'Shown on the plan')}>
    {flip(t('التغطية', 'Coverage'), show.cover, { ...show, cover: !show.cover })}{flip(t('النقاط العميا', 'Blind spots'), show.blind, { ...show, blind: !show.blind })}{flip(t('الكابلات', 'Cables'), show.cables, { ...show, cables: !show.cables })}{flip(t('الأسماء', 'Names'), show.names, { ...show, names: !show.names })}
    {systems.length > 1 && systems.map(s => flip(tx(SYSTEM[s].name), !show.hidden.includes(s), { ...show, hidden: show.hidden.includes(s) ? show.hidden.filter(x => x !== s) : [...show.hidden, s] }))}</div>
}
export const FloorTabs = ({ floors, value, onChange, children }: { floors: Floor[]; value: string; onChange(id: string): void; children?: ReactNode }) => floors.length > 1 || children ? <div className="chips">{floors.map(f => <button key={f.id} type="button" aria-pressed={f.id === value} onClick={() => onChange(f.id)}>{f.name}</button>)}{children}</div> : null

/** A plan nobody can change, with its floors and layers. */
export function PlanViewer({ floors, images, cat, installs, comments, selected, onPick, onSpot, cursor }: { floors: Floor[]; images: Record<string, string>; cat: Catalog; installs?: Install[]; comments?: Comment[]; selected?: Target | null; onPick?(t: Target | null, floor: Floor): void; onSpot?(at: Point, floor: Floor): void; cursor?: string }) {
  const { t } = useApp()
  const [id, setId] = useState(floors[0].id)
  const [show, setShow] = useState(SHOW)
  const f = floors.find(x => x.id === id) ?? floors[0]
  return <><FloorTabs floors={floors} value={f.id} onChange={setId} /><Layers show={show} onChange={setShow} floor={f} cat={cat} />
    <PlanCanvas mode="view" floor={f} cat={cat} image={images[f.imageId]} show={show} installs={installs} comments={comments} selected={selected} cursor={cursor} label={`${t('مخطط', 'Plan of')} ${f.name}`} onDown={(at, target) => (onSpot ? onSpot(at, f) : onPick?.(target, f))} />
    {show.cover && f.devices.some(d => cat.products.find(p => p.id === d.productId)?.cover?.px) && <LevelKey levels={cat.setup.levels} />}</>
}
