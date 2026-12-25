import { useId, useMemo } from 'react'
import type { Color, Fixture, Material } from '../system/catalog'
import { toSlab, type Plan } from '../system/engine'
import type { Piece } from '../system/input'
import { EDGE_AT, apply, edgesOf, inverse, mul, outline, placeOf, runsOf, type Mat, type Pt } from '../system/shape'
import { PieceTop, Slab, css, shade } from './stone'

const C = Math.cos(Math.PI / 6), HEIGHT = 900
/** A view from the front right: the drawing's x runs down to the right, its y down to the left. */
const at = (z: number): Mat => [C, 0.5, -C, 0.5, 0, -z]
const see = (p: Pt, z: number) => apply(at(z), p)
const poly = (pts: Pt[]) => pts.map(p => `${Math.round(p.x)},${Math.round(p.y)}`).join(' ')
/** An upright face between two floor points. */
const upright = (a: Pt, b: Pt, z0: number, z1: number) => poly([see(a, z0), see(b, z0), see(b, z1), see(a, z1)])
/** Lays millimetres (along, down) on an upright face. */
const onFace = (a: Pt, b: Pt, length: number, top: number): Mat => { const p = see(a, top), q = see(b, top); return [(q.x - p.x) / length, (q.y - p.y) / length, 0, 1, p.x, p.y] }

function buildScene(pieces: Piece[], plan: Plan) {
  const items = pieces.flatMap((p, n) => {
    const place = placeOf(p), edges = edgesOf(p), ring = outline(p)
    // A mirrored piece runs the other way round, which turns its outward side over.
    const hand = p.flip ? -1 : 1
    const out = (a: Pt, b: Pt) => { const len = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { nx: ((b.y - a.y) / len) * hand, ny: (-(b.x - a.x) / len) * hand, len } }
    return runsOf(p).map((r, run) => {
      const [q0, q1] = [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y + r.h }].map(q => apply(place, q))
      const mine = (e: number) => EDGE_AT[p.shape][e].run === run
      const faces = ring.filter(s => mine(s.edge)).map(s => { const a = apply(place, s.from), b = apply(place, s.to); return { a, b, ...out(a, b) } }).filter(f => f.len > 1)
      const strips = plan.parts.filter(x => x.piece === n && x.edge >= 0 && mine(x.edge)).map(x => {
        const e = edges[x.edge], along = (d: number) => apply(place, { x: e.from.x + e.dir.x * d, y: e.from.y + e.dir.y * d })
        const a = along(x.start), b = along(x.start + x.w)
        return { a, b, ...out(a, b), h: x.h, w: x.w, kind: x.kind, slab: toSlab(p, x, plan.placed.find(q => q.key === x.key)) }
      })
      return { p, n, run, place, faces, strips, x0: Math.min(q0.x, q1.x), x1: Math.max(q0.x, q1.x), y0: Math.min(q0.y, q1.y), y1: Math.max(q0.y, q1.y) }
    })
  })
  // What stands behind is drawn first.
  const behind = (a: (typeof items)[number], b: (typeof items)[number]) => a.x1 <= b.x0 + 1 || a.y1 <= b.y0 + 1
  const order: typeof items = [], left = [...items]
  while (left.length) order.push(...left.splice(Math.max(0, left.findIndex(a => !left.some(b => b !== a && behind(b, a) && !behind(a, b)))), 1))
  const x0 = Math.min(...items.map(i => i.x0)), x1 = Math.max(...items.map(i => i.x1)), y0 = Math.min(...items.map(i => i.y0)), y1 = Math.max(...items.map(i => i.y1))
  /** Is there a wall edge along that side of the whole drawing? */
  const wall = (side: 'x' | 'y', line: number) => pieces.some(p => {
    const m = placeOf(p), hand = p.flip ? -1 : 1
    return edgesOf(p).some((e, i) => {
      const a = apply(m, e.from), b = apply(m, e.to), n = side === 'x' ? ((b.y - a.y) / e.length) * hand : (-(b.x - a.x) / e.length) * hand
      return ['raw', 'splash'].includes(p.edges[i].kind) && n < -0.99 && Math.abs(a[side] - line) < 60
    })
  })
  return { order, x0, x1, y0, y1, back: wall('y', y0), side: wall('x', x0) }
}

export interface KitchenProps { pieces: Piece[]; plan: Plan; color: Color; material: Pick<Material, 'slabW' | 'slabH'>; fixtures: Fixture[]; photo?: string | null; thickness: number; cabinet?: string }
/** The kitchen as it will stand: cabinets, stone tops, splashes and waterfalls. */
export function Kitchen({ pieces, plan, color, material, fixtures, photo, thickness, cabinet = '#3d5f58' }: KitchenProps) {
  const uid = `s${useId().replace(/\W/g, '')}`
  const s = useMemo(() => buildScene(pieces, plan), [pieces, plan])
  const { x0, x1, y0, y1 } = s, pad = 350
  const splash = Math.max(0, ...pieces.flatMap(p => p.edges.filter(e => e.kind === 'splash').map(e => HEIGHT + e.h + 60)))
  const top = Math.max(s.back || s.side ? 1450 : HEIGHT, splash)
  const gx = s.side ? x0 : x0 - pad, gy = s.back ? y0 : y0 - pad
  const ground = [{ x: gx, y: gy }, { x: x1 + pad, y: gy }, { x: x1 + pad, y: y1 + pad }, { x: gx, y: y1 + pad }]
  const all = [...ground.map(q => see(q, 0)), see({ x: x0, y: y0 }, top), see(ground[1], s.back ? top : 0), see(ground[3], s.side ? top : 0)]
  const vx = Math.min(...all.map(q => q.x)) - 40, vy = Math.min(...all.map(q => q.y)) - 40
  const thick = Math.max(thickness, 20) * 1.5, body = HEIGHT - thick
  const stone = (id: string, m: Mat, { w, h, slab }: { w: number; h: number; slab: Mat | null }, dark: number) => <g key={id} transform={css(m)}>
    <clipPath id={id}><rect width={w} height={h} /></clipPath><g clipPath={`url(#${id})`}>{slab ? <use href={`#${uid}`} transform={css(inverse(slab))} /> : <rect width={w} height={h} fill={color.base} />}</g>
    <rect width={w} height={h} opacity={dark} /></g>
  return <svg className="art" viewBox={`${vx} ${vy} ${Math.max(...all.map(q => q.x)) + 40 - vx} ${Math.max(...all.map(q => q.y)) + 40 - vy}`} aria-hidden="true">
    <defs><g id={uid}><Slab color={color} w={material.slabW} h={material.slabH} photo={photo} /></g></defs>
    <polygon points={poly(ground.map(q => see(q, 0)))} className="ground" />
    {s.back && <polygon points={upright(ground[0], ground[1], 0, top)} className="wallback" />}
    {s.side && <polygon points={upright(ground[0], ground[3], 0, top)} className="wallside" />}
    {s.order.map((it, k) => <g key={k}>
      {it.faces.filter(f => f.nx + f.ny > 0.05).sort((f, g) => f.a.x + f.a.y + f.b.x + f.b.y - (g.a.x + g.a.y + g.b.x + g.b.y)).map((f, j) => {
        const right = f.nx > f.ny, dark = right ? -0.28 : -0.05, doors = Math.max(1, Math.round(f.len / 600))
        const on = (t: number) => ({ x: f.a.x + (f.b.x - f.a.x) * t, y: f.a.y + (f.b.y - f.a.y) * t })
        return <g key={j}><polygon points={upright(f.a, f.b, 0, body)} fill={shade(cabinet, dark)} /><polygon points={upright(f.a, f.b, 0, 90)} fill={shade(cabinet, -0.55)} />
          {f.len > 300 && Array.from({ length: doors }, (_, d) => <polygon key={d} points={upright(on((d + 0.04) / doors), on((d + 0.96) / doors), 130, body - 35)} fill="none" stroke={shade(cabinet, dark - 0.25)} strokeWidth="9" />)}
          <polygon points={upright(f.a, f.b, body, HEIGHT)} fill={shade(color.base, right ? -0.3 : -0.16)} /></g>
      })}
      {it.strips.map((x, j) => x.kind === 'fall' && x.nx + x.ny > 0 ? stone(`${uid}f${k}-${j}`, onFace(x.a, x.b, x.w, HEIGHT), { ...x, h: Math.min(x.h, HEIGHT) }, x.nx > x.ny ? 0.2 : 0.07)
        : x.kind === 'splash' && x.nx + x.ny < 0 ? stone(`${uid}s${k}-${j}`, onFace(x.a, x.b, x.w, HEIGHT + x.h), x, x.nx < x.ny ? 0.12 : 0.05) : null)}
      <g transform={css(mul(at(HEIGHT), it.place))}><PieceTop p={it.p} n={it.n} plan={plan} uid={uid} fixtures={fixtures} fallback={color.base} run={it.run} /></g>
      {it.strips.map((x, j) => x.kind === 'splash' && x.nx + x.ny >= 0 ? <polygon key={j} points={upright(x.a, x.b, HEIGHT, HEIGHT + x.h)} fill={shade(color.base, -0.12)} /> : null)}
    </g>)}
  </svg>
}
