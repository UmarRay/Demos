import { fromMm, type Unit } from '@sys/core'
import { useId, useRef, useState } from 'react'
import type { Color, Material } from '../system/catalog'
import { toSlab, type Part } from '../system/engine'
import type { Piece, Spot } from '../system/input'
import type { Placed } from '../system/nest'
import { outlinePath, pathOf } from '../system/shape'
import { Slab, css } from './stone'

export interface Cutting { key: string; name: string; piece: Piece; part: Part }
const SPACE = 160
/** Slabs one under the other with every piece in its place. With onMove, pieces can be dragged, also between slabs. */
export function SlabSheet({ items, placed, slabs, material: m, color, photo, unit, px, onMove, picked, onPick }: {
  items: Cutting[]; placed: Placed[]; slabs: number; material: Pick<Material, 'slabW' | 'slabH'>; color: Color; photo?: string | null; unit: Unit; px: number
  onMove?(key: string, to: Spot): void; picked?: string | null; onPick?(key: string): void
}) {
  const uid = `n${useId().replace(/\W/g, '')}`
  const ref = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<{ key: string; dx: number; dy: number; x: number; y: number } | null>(null)
  const count = slabs + (onMove ? 1 : 0), row = m.slabH + SPACE, k = m.slabW / Math.max(px, 200)
  const spot = (e: React.PointerEvent) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ref.current!.getScreenCTM()!.inverse()); return { x: p.x, y: p.y } }
  return <svg ref={ref} className="slabs" viewBox={`0 0 ${m.slabW} ${count * row - SPACE}`} direction="ltr" aria-hidden="true"
    onPointerMove={e => { if (drag) { const p = spot(e); setDrag({ ...drag, x: p.x - drag.dx, y: p.y - drag.dy }) } }}
    onPointerUp={() => {
      if (!drag) return
      const at = placed.find(q => q.key === drag.key)!
      const slab = Math.min(count - 1, Math.max(0, Math.floor((drag.y + at.h / 2) / row)))
      const to = { slab, x: Math.max(0, Math.round(drag.x)), y: Math.max(0, Math.round(drag.y - slab * row)), turned: at.turned }
      setDrag(null)
      if (Math.abs(to.x - at.x) + Math.abs(to.y - at.y) > 4 || slab !== at.slab) onMove?.(drag.key, to)
    }}
    onPointerCancel={() => setDrag(null)}>
    <defs><g id={uid}><Slab color={color} w={m.slabW} h={m.slabH} photo={photo} /></g></defs>
    {Array.from({ length: count }, (_, s) => <g key={s} transform={`translate(0 ${s * row})`}><rect width={m.slabW} height={m.slabH} className={s < slabs ? 'slabbed' : 'spare'} strokeWidth={2 * k} strokeDasharray={s < slabs ? undefined : `${10 * k}`} />{s < slabs && <use href={`#${uid}`} className="rest" />}</g>)}
    {placed.map(at => {
      const it = items.find(i => i.key === at.key)
      if (!it) return null
      const live = drag?.key === at.key, y = at.slab * row, mat = toSlab(it.piece, it.part, { ...at, key: it.part.key })!
      const move = live ? `translate(${drag.x} ${drag.y})` : `translate(${at.x} ${y + at.y})`
      const id = `${uid}c${items.indexOf(it)}`, long = Math.max(at.w, at.h), upright = at.h > at.w
      const size = Math.min(13 * k, long / 9, Math.min(at.w, at.h) * 0.6)
      return <g key={at.key} transform={move} className={`part ${onMove ? 'live' : ''} ${live ? 'moving' : ''} ${picked === at.key ? 'on' : ''}`} onPointerDown={e => {
        onPick?.(at.key)
        if (!onMove) return
        e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId)
        const p = spot(e); setDrag({ key: at.key, dx: p.x - at.x, dy: p.y - y - at.y, x: at.x, y: y + at.y })
      }}>
        <g transform={`translate(${-at.x} ${-at.y})`}>
          <clipPath id={`${id}b`}><rect x={at.x} y={at.y} width={at.w} height={at.h} /></clipPath>
          <clipPath id={id} clipPath={`url(#${id}b)`}>{it.part.shape ? <path d={outlinePath(it.piece)} transform={css(mat)} /> : <rect x={at.x} y={at.y} width={at.w} height={at.h} />}</clipPath>
          <rect x={at.x} y={at.y} width={at.w} height={at.h} className="blank" strokeWidth={k} /><g clipPath={`url(#${id})`}><use href={`#${uid}`} /></g>
          <g clipPath={`url(#${id}b)`}><path d={it.part.shape ? outlinePath(it.piece) : pathOf([{ x: 0, y: 0 }, { x: it.part.w, y: 0 }, { x: it.part.w, y: it.part.h }, { x: 0, y: it.part.h }])} transform={css(mat)} className="cutline" strokeWidth={2.5 * k} /></g>
        </g>
        <rect width={at.w} height={at.h} className="frame" strokeWidth={(picked === at.key ? 4 : 1) * k} />
        <text x={at.w / 2} y={at.h / 2} fontSize={size} strokeWidth={size / 4} textAnchor="middle" dominantBaseline="central" transform={upright ? `rotate(-90 ${at.w / 2} ${at.h / 2})` : undefined}>{`\u2068${it.name}\u2069`} · {fromMm(it.part.w, unit)}×{fromMm(it.part.h, unit)}</text>
      </g>
    })}
  </svg>
}
