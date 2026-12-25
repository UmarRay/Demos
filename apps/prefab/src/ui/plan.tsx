import { useApp } from '@sys/ui'
import { useRef, type PointerEvent } from 'react'
import type { ItemLook, Wall } from '../system/catalog'
import { INNER_DOOR, THICK, clamp, innerDoorAt, innerWallBox, itemBox, onWall, snap, wallLength, type Box } from '../system/geometry'
import type { Design } from '../system/input'
import { useSize } from './parts'
import type { Catalog, Unit } from './types'

type Change = (d: Design, done: boolean) => void
type Held = { kind: 'opening' | 'wall' | 'from' | 'to' | 'item'; id: string; dx: number; dz: number; moved: boolean; last: Design }
const HATCH: Partial<Record<ItemLook, string>> = { bath: '#cfe3ea', kitchen: '#ece3cf', bed: '#dce9d2', bunk: '#dce9d2', closet: '#e4d6c2' }

/** The floor plan seen from above, back wall at the top. With onChange everything on it can be dragged. */
export function FloorPlan({ cat, d, unit, selected, bad, onSelect, onChange }: { cat: Catalog; d: Design; unit?: Unit; selected?: string | null; bad?: Set<string>; onSelect?(id: string | null): void; onChange?: Change }) {
  const { t, tx } = useApp()
  const { size, long } = useSize(unit)
  const svg = useRef<SVGSVGElement>(null)
  const held = useRef<Held | null>(null)
  const { length: L, width: W } = d, big = Math.max(L, W * 1.3), font = clamp(big * (innerWidth < 640 ? 0.036 : 0.026), 90, 520), pad = font * 4.6
  const here = (e: PointerEvent) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return { x: p.x, z: p.y } }
  const grab = (kind: Held['kind'], id: string, x: number, z: number) => onChange && ((e: PointerEvent) => {
    if (e.button) return
    e.stopPropagation()
    svg.current!.setPointerCapture(e.pointerId)
    const p = here(e)
    held.current = { kind, id, dx: p.x - x, dz: p.z - z, moved: false, last: d }
    onSelect?.(id)
  })
  const drag = (e: PointerEvent) => {
    const h = held.current
    if (!h || !onChange) return
    const p = here(e), x = p.x - h.dx, z = p.z - h.dz
    let next = d
    if (h.kind === 'opening') next = { ...d, openings: d.openings.map(o => {
      if (o.id !== h.id) return o
      const w = cat.openings.find(c => c.id === o.openingId)?.w ?? 0
      // The nearest wall wins, with a little stickiness for the one it is on.
      const away: Record<Wall, number> = { front: Math.abs(W - p.z), back: Math.abs(p.z), left: Math.abs(p.x), right: Math.abs(L - p.x) }
      away[o.wall] -= font * 2
      const wall = (Object.keys(away) as Wall[]).reduce((a, b) => (away[b] < away[a] ? b : a)), along = wall === 'front' || wall === 'back' ? p.x : p.z
      return { ...o, wall, at: clamp(snap(along - w / 2), 0, wallLength(d, wall) - w) }
    }) }
    if (h.kind === 'item') next = { ...d, items: d.items.map(i => {
      const type = cat.items.find(c => c.id === i.itemId)
      if (i.id !== h.id || !type) return i
      const b = itemBox(type, i), near = (n: number, end: number) => (n < THICK + 150 ? THICK : n > end - 150 ? Math.max(THICK, end) : snap(n))
      return { ...i, x: near(x, L - THICK - b.w), z: near(z, W - THICK - b.d) }
    }) }
    if (h.kind === 'wall' || h.kind === 'from' || h.kind === 'to') next = { ...d, walls: d.walls.map(w => {
      if (w.id !== h.id) return w
      const across = w.dir === 'across', end = (across ? W : L) - THICK, along = across ? z : x
      if (h.kind === 'wall') return { ...w, at: clamp(snap(across ? x : z), 600, (across ? L : W) - 600) }
      const to = along < THICK + 150 ? THICK : along > end - 150 ? end : snap(along)
      return h.kind === 'from' ? { ...w, from: Math.min(to, w.to - 500) } : { ...w, to: Math.max(to, w.from + 500) }
    }) }
    if (JSON.stringify(next) === JSON.stringify(h.last)) return
    h.moved = true; h.last = next
    onChange(next, false)
  }
  const drop = () => { const h = held.current; held.current = null; if (h?.moved) onChange?.(h.last, true) }
  const tone = (id: string) => (bad?.has(id) ? 'bad' : selected === id ? 'on' : '')
  const rect = (b: Box) => ({ x: b.x, y: b.z, width: b.w, height: b.d })
  const Dim = ({ a, b, at, up }: { a: number; b: number; at: number; up?: boolean }) => {
    const mid = (a + b) / 2, k = font * 0.3
    return up
      ? <g className="dim"><path d={`M${at} ${a}V${b}M${at - k} ${a}h${2 * k}M${at - k} ${b}h${2 * k}`} /><text x={at - font * 0.5} y={mid} transform={`rotate(-90 ${at - font * 0.5} ${mid})`} fontSize={font}>{long(b - a)}</text></g>
      : <g className="dim"><path d={`M${a} ${at}H${b}M${a} ${at - k}v${2 * k}M${b} ${at - k}v${2 * k}`} /><text x={mid} y={at - font * 0.5} fontSize={font}>{b - a < font * 4 ? size(b - a) : long(b - a)}</text></g>
  }
  // The row of short sizes under the front wall: corners and openings.
  const stops = [...new Set([0, ...d.openings.filter(o => o.wall === 'front').flatMap(o => [o.at, o.at + (cat.openings.find(c => c.id === o.openingId)?.w ?? 0)]), L])].sort((a, b) => a - b)
  return <svg ref={svg} className={`plan ${onChange ? 'live' : ''}`} viewBox={`${-pad} ${-pad * 0.62} ${L + pad * 1.4} ${W + pad * 1.75}`} role="img" aria-label={t('المخطط الأرضي', 'Floor plan')} style={{ aspectRatio: `${L + pad * 1.4} / ${W + pad * 1.75}` }}
    onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop} onPointerDown={() => onSelect?.(null)}>
    <rect x="0" y="0" width={L} height={W} className="room" />
    <path className="shell" fillRule="evenodd" d={`M0 0H${L}V${W}H0zM${THICK} ${THICK}V${W - THICK}H${L - THICK}V${THICK}z`} />
    {d.items.map(i => {
      const type = cat.items.find(c => c.id === i.itemId)
      if (!type) return null
      const b = itemBox(type, i), cx = b.x + b.w / 2, cz = b.z + b.d / 2, w = type.w, h = type.d, f = Math.min(font * 0.85, b.w * 0.17, b.d * 0.42, (b.w * 1.75) / tx(type.name).length)
      return <g key={i.id} className={`item ${tone(i.id)}`} onPointerDown={grab('item', i.id, b.x, b.z)}>
        <rect {...rect(b)} rx="40" fill={HATCH[type.look] ?? '#e3e0ea'} />
        <g transform={`translate(${cx} ${cz}) rotate(${i.turn}) translate(${-w / 2} ${-h / 2})`} className="detail">
          {(type.look === 'bed' || type.look === 'bunk') && <path d={`M${w * 0.1} ${h * 0.05}h${w * 0.8}v${h * 0.16}h${-w * 0.8}zM0 ${h * 0.32}H${w}`} />}
          {type.look === 'kitchen' && <path d={`M${w * 0.12} ${h * 0.25}h${w * 0.22}v${h * 0.5}h${-w * 0.22}zM${w * 0.62} ${h * 0.5}m-90 0a90 90 0 1 0 180 0a90 90 0 1 0 -180 0M${w * 0.8} ${h * 0.5}m-90 0a90 90 0 1 0 180 0a90 90 0 1 0 -180 0`} />}
          {type.look === 'bath' && <path d={`M0 ${Math.min(900, h)}H${Math.min(900, w * 0.55)}V0M${w * 0.72} 160a130 190 0 1 0 1 0`} />}
          {type.look === 'sofa' && <path d={`M0 ${h * 0.28}H${w}M160 ${h * 0.28}V${h}M${w - 160} ${h * 0.28}V${h}`} />}
          {type.look === 'closet' && <path d={`M0 0L${w} ${h}M${w} 0L0 ${h}`} />}
          {type.look === 'desk' && <path d={`M${w * 0.3} ${h * 0.14}h${w * 0.4}`} />}
          {type.look === 'table' && <path d={`M${w * 0.08} ${h * 0.2}h${w * 0.84}v${h * 0.6}h${-w * 0.84}z`} />}
        </g>
        <text x={cx} y={cz} fontSize={f} className="name">{tx(type.name)}</text>
      </g>
    })}
    {d.walls.map(w => {
      const b = innerWallBox(w), across = w.dir === 'across', a = w.from + innerDoorAt(w), r = INNER_DOOR
      return <g key={w.id} className={`inner ${tone(w.id)}`}>
        <g onPointerDown={grab('wall', w.id, across ? w.at : 0, across ? 0 : w.at)} className={across ? 'ew' : 'ns'}><rect {...rect(b)} className="wall" />{onChange && <rect x={b.x - (across ? 120 : 0)} y={b.z - (across ? 0 : 120)} width={b.w + (across ? 240 : 0)} height={b.d + (across ? 0 : 240)} fill="transparent" />}</g>
        {w.door && w.to - w.from > r + 100 && <g className="swing">{across ? <><rect x={b.x - 10} y={a} width={THICK + 20} height={r} /><path d={`M${b.x + THICK} ${a}h${r}A${r} ${r} 0 0 1 ${b.x + THICK} ${a + r}`} /></> : <><rect x={a} y={b.z - 10} width={r} height={THICK + 20} /><path d={`M${a} ${b.z}v${-r}A${r} ${r} 0 0 1 ${a + r} ${b.z}`} /></>}</g>}
        {onChange && selected === w.id && (['from', 'to'] as const).map(k => <circle key={k} cx={across ? w.at : w[k]} cy={across ? w[k] : w.at} r={font * 0.7} className="handle" onPointerDown={grab(k, w.id, across ? 0 : w[k], across ? w[k] : 0)} />)}
      </g>
    })}
    {d.openings.map(o => {
      const type = cat.openings.find(c => c.id === o.openingId)
      if (!type) return null
      const side = o.wall === 'left' || o.wall === 'right', [x, , z] = onWall(d, o.wall, o.at, 0), w = type.w, leaf = Math.min(w, 1200), glass = type.look === 'window' || type.look === 'round'
      const b: Box = side ? { x: o.wall === 'left' ? 0 : L - THICK, z: o.at, w: THICK, d: w } : { x: o.at, z: o.wall === 'back' ? 0 : W - THICK, w, d: THICK }
      // Drawn as if on the front wall, then turned into place.
      const put = { front: `translate(${x} ${z})`, back: `translate(${x + w} ${z}) rotate(180)`, left: `translate(${x} ${z}) rotate(90)`, right: `translate(${x} ${z + w}) rotate(-90)` }[o.wall]
      return <g key={o.id} className={`open ${tone(o.id)}`} onPointerDown={grab('opening', o.id, x, z)}>
        <g transform={put}><rect x="0" y={-THICK - 8} width={w} height={THICK + 16} className="gap" />
          {glass ? <path d={`M0 ${-THICK}H${w}M0 ${-THICK / 2}H${w}M0 0H${w}`} /> : type.look === 'slider' || type.look === 'shutter' ? <path d={`M0 ${-THICK * 0.7}H${w * 0.55}M${w * 0.45} ${-THICK * 0.3}H${w}`} strokeWidth="45" />
            : type.look === 'double' ? <path d={`M0 ${-THICK}v${-w / 2}A${w / 2} ${w / 2} 0 0 1 ${w / 2} ${-THICK}M${w} ${-THICK}v${-w / 2}A${w / 2} ${w / 2} 0 0 0 ${w / 2} ${-THICK}`} /> : <path d={`M0 ${-THICK}v${-leaf}A${leaf} ${leaf} 0 0 1 ${leaf} ${-THICK}`} />}</g>
        {onChange && <rect x={b.x - 160} y={b.z - 160} width={b.w + 320} height={b.d + 320} fill="transparent" />}
      </g>
    })}
    <Dim a={0} b={L} at={W + pad * 0.86} /><Dim a={0} b={W} at={-pad * 0.42} up />
    {stops.length > 2 && stops.slice(1).map((s, i) => <Dim key={s} a={stops[i]} b={s} at={W + pad * 0.44} />)}
    <text x={L / 2} y={-font * 0.7} fontSize={font * 0.9} className="soft">{t('ورا', 'Back')}</text>
  </svg>
}
