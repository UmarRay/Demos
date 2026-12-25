import { fromMm, type Unit } from '@sys/core'
import { useApp } from '@sys/ui'
import { useId, useRef } from 'react'
import type { Catalog } from '../system/catalog'
import { OPEN_NAMES } from '../system/engine'
import type { Open, UnitInput } from '../system/input'
import { boxOf, isDoor, layOut, nodeAt, type Layout, type Rect, type Sash } from '../system/layout'

/** Lightens (t > 0) or darkens (t < 0) a #rrggbb colour. */
export const shade = (hex: string, t: number) => `#${[1, 3, 5].map(i => { const n = parseInt(hex.slice(i, i + 2), 16); return Math.round(t > 0 ? n + (255 - n) * t : n * (1 + t)).toString(16).padStart(2, '0') }).join('')}`
const flat = (hex: string) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return r * .3 + g * .59 + b * .11 }

/** The same window as seen from the street. */
function mirror(l: Layout, W: number): Layout {
  const f = <R extends Rect>(r: R): R => ({ ...r, x: W - r.x - r.w })
  const swap = { left: 'right', right: 'left', bottom: 'bottom', none: 'none' } as const
  return { ...l, bars: l.bars.map(b => ({ ...b, rect: f(b.rect) })), fields: l.fields.map(x => ({ ...x, area: f(x.area), day: f(x.day), glass: f(x.glass), sashes: x.sashes.map(s => ({ ...s, rect: f(s.rect), glass: f(s.glass), hinge: swap[s.hinge], move: -s.move as Sash['move'] })) })) }
}
/** The lines of an opening meet at the handle side. Solid means towards the viewer. */
function Symbol({ open, sash, day }: { open: Open; sash: Sash; day: Rect }) {
  const { x, y, w, h } = day, d: string[] = []
  if (sash.hinge === 'left') d.push(`M${x} ${y}L${x + w} ${y + h / 2}L${x} ${y + h}`)
  if (sash.hinge === 'right') d.push(`M${x + w} ${y}L${x} ${y + h / 2}L${x + w} ${y + h}`)
  if (sash.hinge === 'bottom' || open.startsWith('tt') || (open === 'double' && sash.handle)) d.push(`M${x} ${y + h}L${x + w / 2} ${y}L${x + w} ${y + h}`)
  if (sash.move) { const a = Math.min(w, h) * .2, cx = x + w / 2, cy = y + h / 2, m = sash.move; d.push(`M${cx - a * m} ${cy}H${cx + a * m}M${cx + a * m * .5} ${cy - a * .35}L${cx + a * m} ${cy}L${cx + a * m * .5} ${cy + a * .35}`) }
  return <path d={d.join('')} />
}
const box = (r: Rect) => `M${r.x} ${r.y}h${r.w}v${r.h}h${-r.w}z`

export interface DrawProps {
  input: UnitInput; cat: Catalog; outside?: boolean; dims?: Unit
  selected?: string; onSelect?(path: string): void
  /** Dragging a mullion. to: its new place inside the field it splits. */
  onCut?(path: string, index: number, to: number): void
}
export function UnitDrawing({ input, cat, outside, dims, selected, onSelect, onCut }: DrawProps) {
  const id = useId(), svg = useRef<SVGSVGElement>(null)
  const { tx, t } = useApp()
  const s = cat.systems.find(x => x.id === input.systemId)
  if (!s) return <svg className="draw" viewBox="0 0 100 100" aria-hidden="true"><path d="M20 20h60v60H20zM50 20v60" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
  const plain = layOut(s, input, boxOf(cat, input)), lay = outside ? mirror(plain, input.width) : plain
  const W = input.width, H = input.height, big = Math.max(W, H)
  const hex = cat.colors.find(c => c.id === (outside ? input.colorOut : input.colorIn))?.hex ?? '#f7f8f6'
  const dark = flat(hex) < 110, line = dark ? shade(hex, .35) : shade(hex, -.45), hair = big / 420
  const font = big * .042, step = font * 2.1
  const uniq = (v: number[]) => [...new Set(v.map(Math.round))].sort((a, b) => a - b)
  const xs = uniq(lay.fields.flatMap(f => [f.area.x, f.area.x + f.area.w])), ys = uniq([0, ...lay.fields.flatMap(f => [f.area.y, f.area.y + f.area.h])])
  const rowsX = dims ? (xs.length > 2 ? 2 : 1) : 0, rowsY = dims ? (ys.length > 2 ? 2 : 1) : 0
  // Room for a height written beside its line.
  const pad = big * .03, wide = font * (.62 * (dims ? String(fromMm(H, dims)).length : 0) + 1.1), view = [-pad, -pad, W + 2 * pad + rowsY * wide, H + 2 * pad + rowsX * step]
  const glassOf = (gid: string) => cat.glass.find(g => g.id === gid)
  const drag = (path: string, index: number) => onCut && !outside ? {
    className: 'grab', onPointerDown: (e: React.PointerEvent<SVGElement>) => {
      e.preventDefault(); e.stopPropagation()
      const el = e.currentTarget, bar = plain.bars.find(b => b.path === path && b.index === index)!, n = nodeAt(input.root, path)
      if (n?.k !== 'split') return
      const v = bar.dir === 'v', centre = v ? bar.rect.x + bar.rect.w / 2 : bar.rect.y + bar.rect.h / 2, start = centre - n.cuts[index]
      const at = (ev: PointerEvent) => { const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return Math.min(Math.max(Math.round(((v ? p.x : p.y) - start) / 10) * 10, bar.from + 200), bar.to - 200) }
      const move = (ev: PointerEvent) => onCut(path, index, at(ev))
      el.setPointerCapture(e.pointerId); el.addEventListener('pointermove', move)
      el.addEventListener('lostpointercapture', () => el.removeEventListener('pointermove', move), { once: true })
    },
  } : {}
  const Profile = ({ outer, inner, k }: { outer: Rect; inner: Rect; k: string }) => <g key={k}>
    <path d={box(outer) + box(inner)} fillRule="evenodd" fill={hex} stroke={line} strokeWidth={hair} />
    <path d={`M${outer.x} ${outer.y}L${inner.x} ${inner.y}M${outer.x + outer.w} ${outer.y}L${inner.x + inner.w} ${inner.y}M${outer.x} ${outer.y + outer.h}L${inner.x} ${inner.y + inner.h}M${outer.x + outer.w} ${outer.y + outer.h}L${inner.x + inner.w} ${inner.y + inner.h}`} stroke={line} strokeWidth={hair * .7} /></g>
  const Pane = ({ r, gid }: { r: Rect; gid: string }) => { const g = glassOf(gid); return g?.kind === 'panel' ? <><path d={box(r)} fill={hex} stroke={line} strokeWidth={hair} /><path d={box({ x: r.x + r.w * .14, y: r.y + r.w * .14, w: Math.max(1, r.w * .72), h: Math.max(1, r.h - r.w * .28) })} fill="none" stroke={line} strokeWidth={hair} /></>
    : <><path d={box(r)} fill={g?.hex ?? '#bcdde6'} stroke={line} strokeWidth={hair} /><path d={box(r)} fill={`url(#${id}g)`} /></> }
  const label = (mm: number) => dims ? String(fromMm(mm, dims)) : ''
  const Dim = ({ a, b, at, v }: { a: number; b: number; at: number; v?: boolean }) => {
    const tick = font * .3, mid = (a + b) / 2, tight = b - a < font * 2.4
    return <g><path d={v ? `M${at} ${a}V${b}M${at - tick} ${a}h${2 * tick}M${at - tick} ${b}h${2 * tick}` : `M${a} ${at}H${b}M${a} ${at - tick}v${2 * tick}M${b} ${at - tick}v${2 * tick}`} />
      <text x={v ? at + font * .35 : mid} y={v ? mid + font * .35 : at - font * .3} textAnchor={v ? 'start' : 'middle'} fontSize={tight ? font * .75 : font}>{label(b - a)}</text></g>
  }
  const inner: Rect = { x: lay.face, y: lay.frame.y + lay.face, w: Math.max(1, W - 2 * lay.face), h: Math.max(1, lay.frame.h - lay.face - lay.bottomFace) }
  const toViewer = (input.swing === 'in') !== !!outside
  return <svg ref={svg} className="draw" viewBox={view.join(' ')} role={onSelect ? 'group' : 'img'} aria-label={`${tx(s.name)} ${W} × ${H} mm`} direction="ltr">
    <defs><linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff" stopOpacity=".55" /><stop offset=".38" stopColor="#fff" stopOpacity=".08" /><stop offset=".39" stopColor="#fff" stopOpacity=".28" /><stop offset=".55" stopColor="#fff" stopOpacity="0" /></linearGradient></defs>
    {lay.box > 0 && <g><rect width={W} height={lay.box} fill={hex} stroke={line} strokeWidth={hair} />{[.33, .66].map(k => <path key={k} d={`M0 ${lay.box * k}H${W}`} stroke={line} strokeWidth={hair * .6} />)}</g>}
    {lay.fields.map(f => !f.sashes.length && <Pane key={f.path} r={f.day} gid={f.leaf.glassId} />)}
    <Profile k="frame" outer={lay.frame} inner={inner} />
    {lay.bars.map(b => <path key={`${b.path}/${b.index}`} d={box(b.rect)} fill={hex} stroke={line} strokeWidth={hair} />)}
    {lay.fields.map(f => <g key={f.path}>{[...f.sashes].sort((a, b) => b.track - a.track).map((x, n) => {
      const bead = s.bite, seen: Rect = { x: x.glass.x + bead, y: x.glass.y + bead, w: Math.max(1, x.glass.w - 2 * bead), h: Math.max(1, x.glass.h - 2 * bead) }
      const lever = Math.min(150, x.rect.h * .14), hx = x.move ? (x.move > 0 ? x.rect.x + x.face * .5 : x.rect.x + x.rect.w - x.face * .5) : x.hinge === 'left' ? x.rect.x + x.rect.w - x.face * .5 : x.rect.x + x.face * .5
      const hy = isDoor(f.leaf.open) ? x.rect.y + x.rect.h - 1000 : x.rect.y + x.rect.h / 2
      const metal = dark ? '#c9ced0' : '#5d676b'
      return <g key={n}><Pane r={seen} gid={f.leaf.glassId} /><Profile k="s" outer={x.rect} inner={seen} />
        <g fill="none" stroke={glassOf(f.leaf.glassId)?.kind === 'panel' ? line : '#29434d'} strokeOpacity=".75" strokeWidth={hair * 1.2} strokeDasharray={toViewer || x.move ? undefined : `${hair * 7} ${hair * 5}`}><Symbol open={f.leaf.open} sash={x} day={seen} /></g>
        {!outside && x.handle && (x.hinge === 'bottom' ? <rect x={x.rect.x + x.rect.w / 2 - lever / 2} y={x.rect.y + x.face * .35} width={lever} height={x.face * .3} rx={x.face * .15} fill={metal} /> : <rect x={hx - x.face * .15} y={hy} width={x.face * .3} height={lever} rx={x.face * .15} fill={metal} />)}
        {(x.hinge === 'left' || x.hinge === 'right') && [.1, .9].map(k => <rect key={k} x={x.hinge === 'left' ? x.rect.x - 14 : x.rect.x + x.rect.w - 10} y={x.rect.y + x.rect.h * k - 45} width={24} height={90} rx={8} fill={metal} />)}</g>
    })}</g>)}
    {onSelect && lay.fields.map((f, n) => <rect key={f.path} className="hit" role="button" tabIndex={0} aria-pressed={selected === f.path} aria-label={`${t('قسم', 'Field')} ${n + 1}: ${tx(OPEN_NAMES[f.leaf.open])}`} x={f.day.x} y={f.day.y} width={f.day.w} height={f.day.h} strokeWidth={hair * 5}
      onClick={() => onSelect(f.path)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(f.path) } }} />)}
    {onCut && !outside && lay.bars.map(b => <rect key={`${b.path}/${b.index}`} {...drag(b.path, b.index)} style={{ cursor: b.dir === 'v' ? 'ew-resize' : 'ns-resize' }} x={b.rect.x - (b.dir === 'v' ? 20 : 0)} y={b.rect.y - (b.dir === 'h' ? 20 : 0)} width={b.rect.w + (b.dir === 'v' ? 40 : 0)} height={b.rect.h + (b.dir === 'h' ? 40 : 0)} fill="transparent" />)}
    {dims && <g className="dims" strokeWidth={hair}>
      {xs.length > 2 && xs.slice(1).map((x, i) => <Dim key={x} a={xs[i]} b={x} at={H + pad + step * .7} />)}<Dim a={0} b={W} at={H + pad + step * (rowsX - .3)} />
      {ys.length > 2 && ys.slice(1).map((y, i) => <Dim key={y} v a={ys[i]} b={y} at={W + pad + font * .3} />)}<Dim v a={0} b={H} at={W + pad + (rowsY - 1) * wide + font * .3} /></g>}
  </svg>
}
