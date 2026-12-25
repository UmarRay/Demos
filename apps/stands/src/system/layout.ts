import type { Catalog, Item, Shape } from './catalog'
import type { Design } from './input'

/** A piece on the plan. x runs left to right, z from the back edge to the front aisle, in millimetres. */
export interface Piece { itemId: string; shape: Shape; x: number; z: number; w: number; d: number; h: number }
export interface Layout { pieces: Piece[]; missing: { itemId: string; count: number }[]; freePct: number; walls: { back: boolean; left: boolean; right: boolean } }

export const WALL = 100
/** Kept free along open edges, where posts and beams stand. */
export const EDGE = 250
export function wallsOf(d: Pick<Design, 'sides' | 'flip'>) {
  return { back: d.sides !== 'island', left: d.sides === 'row' || (d.sides === 'corner' && !d.flip), right: d.sides === 'row' || (d.sides === 'corner' && d.flip) }
}
export const wallLength = (d: Design) => { const w = wallsOf(d); return (w.back ? d.width : 0) + (w.left ? d.depth : 0) + (w.right ? d.depth : 0) }

/** Largest pieces first, so that small ones fill what is left. */
const ORDER: Shape[] = ['meeting', 'storage', 'bar', 'screen', 'shelf', 'lightbox', 'reception', 'lounge', 'vitrine', 'podium', 'table', 'plant']
/** Free space people need in front of and around a piece. */
const GAP: Record<Shape, number> = { meeting: 700, storage: 0, reception: 800, bar: 700, screen: 200, shelf: 200, lightbox: 100, podium: 700, vitrine: 700, table: 800, lounge: 600, plant: 100 }
/** Pieces that may stand along a side wall, turned a quarter. */
export const TURNS: Shape[] = ['bar', 'shelf', 'reception', 'lounge', 'storage', 'meeting', 'screen', 'lightbox']
const AGAINST_WALL: Shape[] = ['meeting', 'storage', 'screen', 'shelf', 'lightbox', 'bar']

/** Where the nth of count pieces would like its centre to be, as shares of width and depth. */
function wish(shape: Shape, n: number, count: number, plan: number): [number, number] {
  const spread = (n + 1) / (count + 1)
  switch (shape) {
    case 'meeting': return [n % 2 ? 1 : 0, 0]
    case 'storage': return [plan % 2 ? 0 : 1, 0]
    case 'bar': return [1, plan > 1 ? 0.3 : 0.55]
    case 'screen': return [count === 1 ? 0.55 : 0.3 + 0.5 * spread, 0]
    case 'shelf': return [plan % 2 ? 1 : 0.2 + 0.6 * spread, plan % 2 ? spread : 0]
    case 'lightbox': return [spread, 0]
    case 'reception': return [plan % 2 ? 0.5 : 0.22, 0.95]
    case 'lounge': return [plan % 2 ? 0.25 : 0.75, 0.5]
    case 'vitrine': return [spread, 0.8]
    case 'podium': return plan > 1 ? [0.35 + 0.3 * (n % 2), spread] : [spread, 0.75]
    case 'table': return [0.25 + 0.5 * spread, plan % 2 ? 0.7 : 0.55]
    case 'plant': return [n % 2 ? 1 : 0, n % 4 < 2 ? 1 : 0.5]
  }
}

/**
 * Places every piece on the floor, or reports it as missing when it does not fit.
 * Pieces never overlap, stay inside the stand and keep walking space between them.
 * The same design always gives the same plan.
 */
export function layout(cat: Pick<Catalog, 'items'>, d: Design): Layout {
  const walls = wallsOf({ ...d, flip: false })
  const inside = { x0: walls.left ? WALL : EDGE, x1: d.width - (walls.right ? WALL : EDGE), z0: walls.back ? WALL : EDGE, z1: d.depth - EDGE }
  const wanted = d.items.flatMap(({ id, qty }) => { const item = cat.items.find(i => i.id === id); return item ? [{ item, qty }] : [] })
    .sort((a, b) => ORDER.indexOf(a.item.shape) - ORDER.indexOf(b.item.shape))
  const counts = new Map<Shape, number>(), seen = new Map<Shape, number>()
  for (const { item, qty } of wanted) counts.set(item.shape, (counts.get(item.shape) ?? 0) + qty)
  const pieces: Piece[] = []
  const missing: Layout['missing'] = []
  for (const { item, qty } of wanted) for (let k = 0; k < qty; k++) {
    const n = seen.get(item.shape) ?? 0
    seen.set(item.shape, n + 1)
    const spot = place(item, wish(item.shape, n, counts.get(item.shape)!, d.plan), inside, walls, pieces)
    if (spot) pieces.push(spot)
    else {
      const m = missing.find(x => x.itemId === item.id)
      if (m) m.count++; else missing.push({ itemId: item.id, count: 1 })
    }
  }
  const used = pieces.reduce((n, p) => n + p.w * p.d, 0)
  return {
    missing, walls: wallsOf(d), freePct: Math.round((1 - used / (d.width * d.depth)) * 100),
    pieces: d.flip ? pieces.map(p => ({ ...p, x: d.width - p.x - p.w })) : pieces,
  }
}

type Inside = { x0: number; x1: number; z0: number; z1: number }
function place(item: Item, [fx, fz]: [number, number], b: Inside, walls: Layout['walls'], others: Piece[]): Piece | null {
  const onWall = AGAINST_WALL.includes(item.shape)
  const gap = GAP[item.shape]
  // Away from a wall, a wide one of these would cut the stand in two.
  const wallOnly = (walls.back || walls.left || walls.right) && item.w >= 1800 && ['screen', 'shelf', 'lightbox'].includes(item.shape)
  let best: Piece | null = null, score = Infinity
  for (const [w, d] of item.w === item.d || !TURNS.includes(item.shape) ? [[item.w, item.d]] : [[item.w, item.d], [item.d, item.w]]) {
    const spanX = b.x1 - b.x0 - w, spanZ = b.z1 - b.z0 - d
    if (spanX < 0 || spanZ < 0) continue
    const cols = Math.min(60, Math.ceil(spanX / 100)), rows = Math.min(60, Math.ceil(spanZ / 100))
    for (let c = 0; c <= cols; c++) for (let r = 0; r <= rows; r++) {
      const x = Math.round(b.x0 + (cols ? (spanX * c) / cols : 0)), z = Math.round(b.z0 + (rows ? (spanZ * r) / rows : 0))
      const back = r === 0 && walls.back, side = (c === 0 && walls.left) || (c === cols && walls.right)
      const flat = w >= d ? back : side
      if (wallOnly && !flat) continue
      // Distance from the wish, plus a push towards a wall for pieces that need one and a small cost for turning.
      const s = Math.hypot(x + w / 2 - (b.x0 + fx * (b.x1 - b.x0)), z + d / 2 - (b.z0 + fz * (b.z1 - b.z0))) + (onWall && !flat ? 4000 : 0) + (w !== item.w ? 600 : 0)
      if (s >= score) continue
      const clash = others.some(o => {
        const g = onWall && AGAINST_WALL.includes(o.shape) ? 0 : item.shape === 'plant' || o.shape === 'plant' ? GAP.plant : Math.max(gap, GAP[o.shape])
        return x < o.x + o.w + g && o.x < x + w + g && z < o.z + o.d + g && o.z < z + d + g
      })
      if (!clash) { score = s; best = { itemId: item.id, shape: item.shape, x, z, w, d, h: item.h } }
    }
  }
  return best
}
