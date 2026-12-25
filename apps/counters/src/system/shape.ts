import { SIDES_OF, type Piece } from './input'

export interface Pt { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }
/** x' = a·x + c·y + e and y' = b·x + d·y + f, the order SVG uses. */
export type Mat = [a: number, b: number, c: number, d: number, e: number, f: number]
export const apply = (m: Mat, p: Pt): Pt => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] })
/** Applies n first, then m. */
export const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
]
export function inverse([a, b, c, d, e, f]: Mat): Mat {
  const k = a * d - b * c
  return [d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k]
}

type Side = 'T' | 'R' | 'B' | 'L'
/** Which run of stone each edge belongs to, and on which side of it. Edges go clockwise from the back. */
export const EDGE_AT: Record<Piece['shape'], { run: number; side: Side }[]> = {
  rect: [{ run: 0, side: 'T' }, { run: 0, side: 'R' }, { run: 0, side: 'B' }, { run: 0, side: 'L' }],
  L: [{ run: 0, side: 'T' }, { run: 0, side: 'R' }, { run: 0, side: 'B' }, { run: 1, side: 'R' }, { run: 1, side: 'B' }, { run: 1, side: 'L' }],
  U: [{ run: 0, side: 'T' }, { run: 2, side: 'R' }, { run: 2, side: 'B' }, { run: 2, side: 'L' }, { run: 0, side: 'B' }, { run: 1, side: 'R' }, { run: 1, side: 'B' }, { run: 1, side: 'L' }],
}
/** The straight rectangles a piece is cut as. Run 0 is the back; legs start below it. */
export function runsOf(p: Piece): (Box & { along: 'x' | 'y' })[] {
  const back = { x: 0, y: 0, w: p.a, h: p.d, along: 'x' as const }
  if (p.shape === 'rect') return [back]
  const left = { x: 0, y: p.d, w: p.e, h: p.b - p.d, along: 'y' as const }
  return p.shape === 'L' ? [back, left] : [back, left, { x: p.a - p.f, y: p.d, w: p.f, h: p.c - p.d, along: 'y' as const }]
}
export function vertices(p: Piece): Pt[] {
  const { a, b, c, d, e, f } = p
  const at = (x: number, y: number) => ({ x, y })
  if (p.shape === 'rect') return [at(0, 0), at(a, 0), at(a, d), at(0, d)]
  if (p.shape === 'L') return [at(0, 0), at(a, 0), at(a, d), at(e, d), at(e, b), at(0, b)]
  return [at(0, 0), at(a, 0), at(a, c), at(a - f, c), at(a - f, d), at(e, d), at(e, b), at(0, b)]
}
/** Inner corners of an L or U, where a corner cannot be rounded. */
export const isInner = (p: Piece, i: number) => (p.shape === 'L' && i === 3) || (p.shape === 'U' && (i === 4 || i === 5))
/** Sizes that do not close into the shape would break every sum after this. */
export const isSound = (p: Piece) => p.shape === 'rect' || (p.b > p.d && (p.shape === 'L' ? p.a > p.e : p.c > p.d && p.a > p.e + p.f))
export const extent = (p: Piece) => ({ w: p.a, h: p.shape === 'rect' ? p.d : p.shape === 'L' ? Math.max(p.b, p.d) : Math.max(p.b, p.c, p.d) })

export interface Edge { i: number; from: Pt; to: Pt; length: number; dir: Pt; out: Pt }
export function edgesOf(p: Piece): Edge[] {
  const v = vertices(p)
  return v.map((from, i) => {
    const to = v[(i + 1) % v.length]
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
    const dir = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
    return { i, from, to, length, dir, out: { x: dir.y, y: -dir.x } }
  })
}
const step = (p: Pt, d: Pt, n: number): Pt => ({ x: p.x + d.x * n, y: p.y + d.y * n })
export function boxOf(points: Pt[]): Box {
  const xs = points.map(p => p.x), ys = points.map(p => p.y)
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
export const bumpBox = (e: Edge, b: Piece['bumps'][number]) => boxOf([step(e.from, e.dir, b.at), step(step(e.from, e.dir, b.at + b.w), e.out, b.d)])

const curveOf = (w: number, d: number) => { const depth = Math.min(d, w / 2); const r = (w * w / 4 + depth * depth) / (2 * depth); return { r, depth, half: Math.asin(Math.min(1, w / 2 / r)) } }
/** Finished length a bump adds to its edge. */
export const bumpExtra = (b: { w: number; d: number; curve: boolean }) => { const c = curveOf(b.w, b.d); return b.curve ? 2 * c.r * c.half - b.w : 2 * b.d }

/** The real outline, with rounded corners and bumps, as short straight steps. Each step knows its edge. */
export function outline(p: Piece): { from: Pt; to: Pt; edge: number }[] {
  const edges = edgesOf(p)
  const cut = (i: number) => {
    const c = p.corners[i]
    if (!c || c.kind === 'square' || isInner(p, i)) return 0
    const near = Math.min(edges[i].length, edges[(i + edges.length - 1) % edges.length].length)
    return Math.min(c.r, near / 2)
  }
  const pts: { at: Pt; edge: number }[] = []
  edges.forEach((e, i) => {
    const r = cut(i), before = edges[(i + edges.length - 1) % edges.length]
    if (r) {
      const start = step(e.from, before.dir, -r), n = p.corners[i].kind === 'round' ? 8 : 1
      if (n === 1) pts.push({ at: start, edge: i }, { at: step(e.from, e.dir, r), edge: i })
      else {
        const centre = step(start, e.dir, r)
        for (let k = 0; k <= n; k++) { const t = (k / n) * (Math.PI / 2); pts.push({ at: step(step(centre, e.dir, -r * Math.cos(t)), before.dir, r * Math.sin(t)), edge: i }) }
      }
    } else pts.push({ at: e.from, edge: i })
    for (const b of p.bumps.filter(b => b.edge === i).sort((x, y) => x.at - y.at)) {
      const s = step(e.from, e.dir, b.at), t = step(e.from, e.dir, b.at + b.w)
      if (!b.curve) pts.push({ at: s, edge: i }, { at: step(s, e.out, b.d), edge: i }, { at: step(t, e.out, b.d), edge: i }, { at: t, edge: i })
      else {
        const c = curveOf(b.w, b.d), centre = step(step(s, e.dir, b.w / 2), e.out, c.depth - c.r)
        for (let k = 0; k <= 14; k++) { const a = -c.half + (2 * c.half * k) / 14; pts.push({ at: step(step(centre, e.out, c.r * Math.cos(a)), e.dir, c.r * Math.sin(a)), edge: i }) }
      }
    }
  })
  return pts.map((q, i) => ({ from: q.at, to: pts[(i + 1) % pts.length].at, edge: q.edge }))
}
const n1 = (n: number) => Math.round(n * 10) / 10
export const pathOf = (points: Pt[]) => `M${points.map(p => `${n1(p.x)} ${n1(p.y)}`).join('L')}Z`
export const outlinePath = (p: Piece) => pathOf(outline(p).map(s => s.from))

/** From the piece's own millimetres to the drawing: mirror, quarter turns, then its place. */
export function placeOf(p: Piece): Mat {
  const { w, h } = extent(p)
  const flip: Mat = p.flip ? [-1, 0, 0, 1, w, 0] : [1, 0, 0, 1, 0, 0]
  const turn = ([[1, 0, 0, 1, 0, 0], [0, 1, -1, 0, h, 0], [-1, 0, 0, -1, w, h], [0, -1, 1, 0, 0, w]] as Mat[])[p.turn]
  return mul([1, 0, 0, 1, p.x, p.y], mul(turn, flip))
}
export const onDrawing = (p: Piece) => { const m = placeOf(p), { w, h } = extent(p); return boxOf([apply(m, { x: 0, y: 0 }), apply(m, { x: w, y: h })]) }

/** Changes a piece's sizes while its back corner stays where it stands on the drawing. */
export function resize(p: Piece, change: Partial<Piece>): Piece {
  const next = { ...p, ...change }, was = apply(placeOf(p), { x: 0, y: 0 }), now = apply(placeOf(next), { x: 0, y: 0 })
  return { ...next, x: Math.round(next.x + was.x - now.x), y: Math.round(next.y + was.y - now.y) }
}

/** Which run an opening sits in, and the space it takes there. Openings turn with the leg they are on. */
export function cutBox(p: Piece, c: { x: number; y: number }, size: { w: number; h: number }) {
  const run = runsOf(p).findIndex(r => c.x >= r.x && c.x <= r.x + r.w && c.y >= r.y && c.y <= r.y + r.h)
  const sideways = run > 0
  const w = sideways ? size.h : size.w, h = sideways ? size.w : size.h
  return { run, sideways, x: c.x - w / 2, y: c.y - h / 2, w, h }
}

const square = { kind: 'square' as const, r: 50 }
export function newPiece(id: string, shape: Piece['shape'], at: Partial<Piece> = {}): Piece {
  const p = { id, name: '', shape, x: 0, y: 0, turn: 0, flip: false, a: shape === 'rect' ? 2400 : 3000, d: 620, b: 2100, e: 620, c: 2100, f: 620, corners: [], bumps: [], cuts: [], seams: [], ...at } as Omit<Piece, 'edges'>
  const wall: Record<Piece['shape'], number[]> = { rect: [0], L: [0, 5], U: [0, 1, 7] }
  const edges = Array.from({ length: SIDES_OF[shape] }, (_, i) => ({ kind: wall[shape].includes(i) ? 'splash' as const : 'edge' as const, h: 100, profile: '' }))
  return { ...p, corners: edges.map(() => square), edges, ...(at.edges && { edges: at.edges }), ...(at.corners && { corners: at.corners }) }
}
