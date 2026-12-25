import type { Item, Opening, RoofShape, Wall } from './catalog'
import type { Design } from './input'

/*
 * All in millimetres. x runs along the length (0 = left on the plan), z along the width (0 = back wall,
 * the top of the plan), y up from the floor. Wall positions are measured on the outside faces.
 */
export const THICK = 100
const OVER: Record<RoofShape, number> = { gable: 250, hip: 300, mono: 200, flat: 60, round: 0 }
const PITCH: Record<RoofShape, number> = { gable: 0.42, hip: 0.42, mono: 0.14, flat: 0, round: 0 }
export type P2 = [number, number]
export type P3 = [number, number, number]
type Body = Pick<Design, 'length' | 'width' | 'height' | 'roof'>

export const wallLength = (d: Body, wall: Wall) => (wall === 'front' || wall === 'back' ? d.length : d.width)
export const roofRise = (d: Body) => Math.round(d.roof === 'mono' ? d.width * PITCH.mono : (d.width / 2) * PITCH[d.roof])
/** Corner radius of the rounded caravan body. */
export const bend = (d: Body) => (d.roof === 'round' ? Math.min(500, Math.round(d.height * 0.22)) : 0)
/** Highest point of the side walls at a corner. */
export const wallTop = (d: Body, wall: Wall) => (wall === 'front' && d.roof === 'mono' ? d.height + roofRise(d) : wall === 'left' || wall === 'right' ? d.height - bend(d) : d.height)

const arc = (d: Body): P2[] => {
  const r = bend(d), n = 8
  const corner = (cx: number, from: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = from - (i / n) * (Math.PI / 2); return [cx + r * Math.cos(a), d.height - r + r * Math.sin(a)] })
  return [...corner(r, Math.PI), ...corner(d.length - r, Math.PI / 2)]
}
/** The wall as a flat shape: u along the wall, v up. Starts at the bottom left and goes over the top. */
export function wallOutline(d: Body, wall: Wall): P2[] {
  const len = wallLength(d, wall), h = d.height, rise = roofRise(d)
  if (wall === 'front' || wall === 'back') {
    if (d.roof === 'round') return [[0, 0], ...arc(d), [len, 0]]
    const top = wallTop(d, wall)
    return [[0, 0], [0, top], [len, top], [len, 0]]
  }
  if (d.roof === 'gable') return [[0, 0], [0, h], [len / 2, h + rise], [len, h], [len, 0]]
  if (d.roof === 'mono') return [[0, 0], [0, h], [len, h + rise], [len, 0]]
  return [[0, 0], [0, h - bend(d)], [len, h - bend(d)], [len, 0]]
}
export const onWall = (d: Body, wall: Wall, u: number, v: number): P3 =>
  wall === 'front' ? [u, v, d.width] : wall === 'back' ? [u, v, 0] : wall === 'left' ? [0, v, u] : [d.length, v, u]

/** Flat faces of the roof, eaves included. */
export function roofFaces(d: Body): P3[][] {
  const { length: L, width: W, height: H } = d, o = OVER[d.roof], rise = roofRise(d), k = PITCH[d.roof]
  if (d.roof === 'round') {
    const line = arc(d)
    return line.slice(1).map(([x2, y2], i) => { const [x1, y1] = line[i]; return [[x1, y1, 0], [x2, y2, 0], [x2, y2, W], [x1, y1, W]] })
  }
  if (d.roof === 'flat') return [[[-o, H, -o], [L + o, H, -o], [L + o, H, W + o], [-o, H, W + o]]]
  if (d.roof === 'mono') return [[[-o, H - o * k, -o], [L + o, H - o * k, -o], [L + o, H + rise + o * k, W + o], [-o, H + rise + o * k, W + o]]]
  const eave = H - o * k, top = H + rise, m = W / 2
  if (d.roof === 'gable') return [
    [[-o, eave, W + o], [L + o, eave, W + o], [L + o, top, m], [-o, top, m]],
    [[L + o, eave, -o], [-o, eave, -o], [-o, top, m], [L + o, top, m]],
  ]
  // A hip roof on a plan that is wider than long still gets a ridge, only a very short one.
  const a = Math.min(m, L / 2), b = L - a
  return [
    [[-o, eave, W + o], [L + o, eave, W + o], [b, top, m], [a, top, m]], [[L + o, eave, -o], [-o, eave, -o], [a, top, m], [b, top, m]],
    [[-o, eave, -o], [-o, eave, W + o], [a, top, m]], [[L + o, eave, W + o], [L + o, eave, -o], [b, top, m]],
  ]
}
const area2 = (p: P2[]) => Math.abs(p.reduce((n, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return n + x * b - a * y }, 0)) / 2
function area3(p: P3[]) {
  let x = 0, y = 0, z = 0
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; x += a[1] * b[2] - a[2] * b[1]; y += a[2] * b[0] - a[0] * b[2]; z += a[0] * b[1] - a[1] * b[0] })
  return Math.hypot(x, y, z) / 2
}
const m2 = (mm2: number) => Math.round(mm2 / 1e4) / 100
export const measures = (d: Body) => ({
  floor: m2(d.length * d.width),
  walls: m2((['front', 'back', 'left', 'right'] as const).reduce((n, w) => n + area2(wallOutline(d, w)), 0)),
  roof: m2(roofFaces(d).reduce((n, f) => n + area3(f), 0)),
  around: Math.round((d.length + d.width) * 2) / 1000,
})

export interface Box { x: number; z: number; w: number; d: number }
export const itemBox = (i: Pick<Item, 'w' | 'd'>, at: { x: number; z: number; turn: number }): Box =>
  at.turn % 180 ? { x: at.x, z: at.z, w: i.d, d: i.w } : { x: at.x, z: at.z, w: i.w, d: i.d }
export const innerWallBox = (w: Design['walls'][number]): Box =>
  w.dir === 'across' ? { x: w.at - THICK / 2, z: w.from, w: THICK, d: w.to - w.from } : { x: w.from, z: w.at - THICK / 2, w: w.to - w.from, d: THICK }
/** slack: how far two boxes may overlap before it counts. */
export const hit = (a: Box, b: Box, slack = 5) => a.x < b.x + b.w - slack && b.x < a.x + a.w - slack && a.z < b.z + b.d - slack && b.z < a.z + a.d - slack
/** Floor that must stay free inside a door. */
export function doorway(d: Body, o: Pick<Opening, 'w'>, at: { wall: Wall; at: number }, depth = 600): Box {
  if (at.wall === 'front') return { x: at.at, z: d.width - THICK - depth, w: o.w, d: depth }
  if (at.wall === 'back') return { x: at.at, z: THICK, w: o.w, d: depth }
  return { x: at.wall === 'left' ? THICK : d.length - THICK - depth, z: at.at, w: depth, d: o.w }
}
export const INNER_DOOR = 800
/** Where the door of an inside wall starts, measured from the wall's own start. */
export const innerDoorAt = (w: Pick<Design['walls'][number], 'from' | 'to'>) => Math.round((w.to - w.from - INNER_DOOR) / 2)

export const isDoor = (o: Pick<Opening, 'look'>) => o.look !== 'window' && o.look !== 'round'
export const snap = (n: number, step = 50) => Math.round(n / step) * step
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, Math.max(lo, hi)))
/** Nearest a door or window may come to a corner. */
export const cornerGap = (d: Body, wall: Wall) => (d.roof === 'round' && (wall === 'front' || wall === 'back') ? 400 : 200)

/** Changes the size and carries doors, inside walls and furniture along. */
export function resize(d: Design, size: Partial<Pick<Design, 'length' | 'width'>>, cat: { openings: Opening[]; items: Item[] }): Design {
  const next = { ...d, ...size }
  const kx = next.length / d.length, kz = next.width / d.width
  return {
    ...next,
    openings: d.openings.map(o => {
      const w = cat.openings.find(x => x.id === o.openingId)?.w ?? 0, len = wallLength(next, o.wall), k = len / wallLength(d, o.wall), gap = cornerGap(next, o.wall)
      return { ...o, at: clamp(snap((o.at + w / 2) * k - w / 2), gap, len - w - gap) }
    }),
    walls: d.walls.map(w => {
      const [ka, kl, len] = w.dir === 'across' ? [kx, kz, next.width] : [kz, kx, next.length]
      const end = (n: number, old: number) => (n >= old - THICK ? len - THICK : n <= THICK ? THICK : snap(n * kl))
      const old = w.dir === 'across' ? d.width : d.length
      return { ...w, at: snap(w.at * ka), from: end(w.from, old), to: end(w.to, old) }
    }),
    items: d.items.map(i => {
      const item = cat.items.find(x => x.id === i.itemId)
      if (!item) return i
      const b = itemBox(item, i)
      const slide = (at: number, size: number, old: number, now: number) => {
        // What stands against a wall stays against it.
        if (at <= THICK + 20) return THICK
        if (at + size >= old - THICK - 20) return clamp(now - THICK - size, THICK, now)
        return clamp(snap((at + size / 2) * (now / old) - size / 2), THICK, now - THICK - size)
      }
      return { ...i, x: slide(b.x, b.w, d.length, next.length), z: slide(b.z, b.d, d.width, next.width) }
    }),
  }
}
