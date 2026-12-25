import { fromMm, type Unit } from '@sys/core'
import { useId, type PointerEvent, type Ref } from 'react'
import type { Color, Fixture, Material } from '../system/catalog'
import type { Plan } from '../system/engine'
import type { Piece } from '../system/input'
import { apply, cutBox, edgesOf, extent, onDrawing, outlinePath, placeOf, type Box, type Pt } from '../system/shape'
import { PieceTop, Slab, css } from './stone'

export const LETTERS = 'ABCDEFGH'
/** The dimension each handle changes, and where the handle sits on the unturned piece. */
export const handlesOf = (p: Piece): { key: 'a' | 'b' | 'c' | 'd'; axis: 'x' | 'y'; at: Pt }[] => [
  { key: 'a', axis: 'x', at: { x: p.a, y: p.d / 2 } },
  ...(p.shape === 'rect' ? [{ key: 'd' as const, axis: 'y' as const, at: { x: p.a / 2, y: p.d } }] : [{ key: 'b' as const, axis: 'y' as const, at: { x: p.e / 2, y: p.b } }]),
  ...(p.shape === 'U' ? [{ key: 'c' as const, axis: 'y' as const, at: { x: p.a - p.f / 2, y: p.c } }] : []),
]
export function frame(pieces: Piece[], room = 420): Box {
  const all = pieces.map(onDrawing)
  const x0 = Math.min(...all.map(b => b.x)), y0 = Math.min(...all.map(b => b.y)), x1 = Math.max(...all.map(b => b.x + b.w)), y1 = Math.max(...all.map(b => b.y + b.h))
  return { x: x0 - room, y: y0 - room, w: x1 - x0 + 2 * room, h: y1 - y0 + 2 * room }
}
export type Grab = { what: 'piece' | 'edge'; piece: number; edge?: number } | { what: 'cut'; piece: number; cut: string } | { what: 'size'; piece: number; key: 'a' | 'b' | 'c' | 'd'; axis: 'x' | 'y' }
export interface Picked { piece: string; edge?: number; cut?: string }

/** The drawing from above, with sizes in the shop's unit. With onGrab it can be edited. */
export function PlanView({ pieces, plan, color, material, fixtures, photo, unit, view, px, picked, letters, onGrab, svgRef, children, ...on }: {
  pieces: Piece[]; plan: Plan; color: Color; material: Pick<Material, 'slabW' | 'slabH'>; fixtures: Fixture[]; photo?: string | null; unit: Unit
  view: Box; /** Width on screen, so text keeps one size. */ px: number; picked?: Picked | null; letters?: boolean
  onGrab?(e: PointerEvent, g: Grab): void; svgRef?: Ref<SVGSVGElement>; children?: React.ReactNode
  onPointerDown?(e: PointerEvent): void; onPointerMove?(e: PointerEvent): void; onPointerUp?(e: PointerEvent): void; onPointerCancel?(e: PointerEvent): void
}) {
  const uid = `p${useId().replace(/\W/g, '')}`
  const k = view.w / Math.max(px, 200), text = 13.5 * k
  return <svg ref={svgRef} className={`plan ${onGrab ? 'live' : ''}`} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} direction="ltr" aria-hidden="true" {...on}>
    <defs><g id={uid}><Slab color={color} w={material.slabW} h={material.slabH} photo={photo} /></g></defs>
    {pieces.map((p, n) => {
      const m = placeOf(p), chosen = picked?.piece === p.id, hand = p.flip ? -1 : 1
      return <g key={p.id}>
        <g transform={css(m)} onPointerDown={e => onGrab?.(e, { what: 'piece', piece: n })} className="stonepiece">
          <PieceTop p={p} n={n} plan={plan} uid={uid} fixtures={fixtures} fallback={color.base} />
          <path d={outlinePath(p)} fill="none" className="rim" strokeWidth={k} />
          {onGrab && p.cuts.map(c => { const f = fixtures.find(x => x.id === c.fixtureId); if (!f) return null; const b = cutBox(p, c, f), more = Math.max(0, 22 * k - Math.min(b.w, b.h)) / 2
            return <rect key={c.id} x={b.x - more} y={b.y - more} width={b.w + 2 * more} height={b.h + 2 * more} rx={30} className={`cutgrab ${picked?.cut === c.id ? 'on' : ''}`} strokeWidth={2.5 * k} onPointerDown={e => onGrab(e, { what: 'cut', piece: n, cut: c.id })} /> })}
        </g>
        {edgesOf(p).map((e, i) => {
          const a = apply(m, e.from), b = apply(m, e.to), kind = p.edges[i].kind, out = { x: ((b.y - a.y) / e.length) * hand, y: (-(b.x - a.x) / e.length) * hand }
          const off = kind === 'splash' || kind === 'fall' ? 5 * k : 0, far = off + 20 * k
          const mid = { x: (a.x + b.x) / 2 + out.x * far, y: (a.y + b.y) / 2 + out.y * far }
          const line = { x1: a.x + out.x * off, y1: a.y + out.y * off, x2: b.x + out.x * off, y2: b.y + out.y * off }
          return <g key={i} className={`edge ${kind} ${chosen && picked?.edge === i ? 'on' : ''}`}>
            <line {...line} className="mark" strokeWidth={(kind === 'raw' ? 1.5 : kind === 'edge' ? 3.5 : 6) * k} />
            {onGrab && <line {...line} className="grab" strokeWidth={18 * k} onPointerDown={ev => onGrab(ev, { what: 'edge', piece: n, edge: i })} />}
            <text x={mid.x} y={mid.y} fontSize={text} textAnchor="middle" dominantBaseline="central" transform={Math.abs(out.x) > 0.5 ? `rotate(-90 ${mid.x} ${mid.y})` : undefined}>{letters && <tspan className="letter">{LETTERS[i]} </tspan>}{fromMm(Math.round(e.length), unit)}</text>
          </g>
        })}
        {pieces.length > 1 && (() => { const { w, h } = extent(p), c = apply(m, { x: p.shape === 'rect' ? w / 2 : Math.min(p.d, p.e) / 2, y: p.shape === 'rect' ? h / 2 : Math.min(p.d, p.e) / 2 }); return <g className="num"><circle cx={c.x} cy={c.y} r={11 * k} /><text x={c.x} y={c.y} fontSize={text} textAnchor="middle" dominantBaseline="central">{n + 1}</text></g> })()}
        {onGrab && chosen && handlesOf(p).map(h => { const c = apply(m, h.at); return <circle key={h.key} cx={c.x} cy={c.y} r={9 * k} strokeWidth={3 * k} className="handle" onPointerDown={e => onGrab(e, { what: 'size', piece: n, key: h.key, axis: h.axis })} /> })}
      </g>
    })}
    {children}
  </svg>
}
