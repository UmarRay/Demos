import type { Catalog, Kit, ProfileSystem } from './catalog'
import type { Leaf, Node, Open, UnitInput } from './input'

/** Millimetres from the top left corner of the whole opening, seen from inside. */
export interface Rect { x: number; y: number; w: number; h: number }
export interface Sash { rect: Rect; face: number; glass: Rect; hinge: 'left' | 'right' | 'bottom' | 'none'; move: -1 | 0 | 1; track: number; handle: boolean }
/** area: up to the mullion centres. day: the clear opening inside frame and mullions. glass: the cut size when there is no sash. */
export interface Field { path: string; leaf: Leaf; area: Rect; day: Rect; glass: Rect; sashes: Sash[] }
export interface Bar { path: string; index: number; dir: 'v' | 'h'; rect: Rect; len: number; from: number; to: number }
export interface Layout { box: number; frame: Rect; face: number; bottomFace: number; threshold: boolean; fields: Field[]; bars: Bar[] }

export const isDoor = (o: Open) => o.startsWith('door')
export const isSlide = (o: Open) => o.startsWith('slide')
export const kitOf = (o: Open): Kit | null => o === 'fixed' ? null : isSlide(o) ? 'slide' : o.startsWith('turn') ? 'turn' : o.startsWith('tt') ? 'tt' : o === 'doorDouble' ? 'doorDouble' : isDoor(o) ? 'door' : (o as 'tilt' | 'double')
export const leaves = (n: Node): Leaf[] => (n.k === 'leaf' ? [n] : n.kids.flatMap(leaves))

const pos = (n: number) => Math.max(1, Math.round(n))
const grow = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: pos(r.w + 2 * by), h: pos(r.h + 2 * by) })
const edge = (r: Rect, i: Record<'l' | 't' | 'r' | 'b', number>): Rect => ({ x: r.x + i.l, y: r.y + i.t, w: pos(r.w - i.l - i.r), h: pos(r.h - i.t - i.b) })
/** Gap between the two sashes of a pair, covered by the meeting profile. */
const GAP = 12

/** Which way each sliding panel is drawn to move, and the track it runs on. */
const SLIDES: Record<string, { move: (-1 | 0 | 1)[]; track: number[]; laps: number }> = {
  slide2: { move: [1, -1], track: [0, 1], laps: 1 }, slide3: { move: [1, 1, -1], track: [0, 1, 2], laps: 2 }, slide4: { move: [0, -1, 1, 0], track: [0, 1, 1, 0], laps: 2 },
}
function sashesOf(open: Open, day: Rect, s: ProfileSystem): Sash[] {
  if (open === 'fixed') return []
  const face = isDoor(open) ? (s.profiles.doorSash ?? s.profiles.sash).face : s.profiles.sash.face
  const all = grow(day, s.overlap)
  const make = (rect: Rect, hinge: Sash['hinge'], handle = true, move: Sash['move'] = 0, track = 0): Sash => ({ rect, face, glass: grow(rect, s.bite - face), hinge, move, track, handle })
  const slide = SLIDES[open]
  if (slide) {
    const n = slide.move.length
    const w = pos((all.w + slide.laps * face) / n)
    let x = all.x
    return slide.move.map((move, i) => {
      const at = make({ ...all, x: Math.round(x), w }, 'none', move !== 0, move, slide.track[i])
      x += slide.track[i] === slide.track[i + 1] ? w : w - face
      return at
    })
  }
  if (open === 'double' || open === 'doorDouble') {
    const w = pos((all.w - GAP) / 2)
    return [make({ ...all, w }, 'left', false), make({ ...all, x: all.x + all.w - w, w }, 'right')]
  }
  return [make(all, open === 'tilt' ? 'bottom' : open.endsWith('L') ? 'left' : 'right')]
}

export const boxOf = (cat: Pick<Catalog, 'extras'>, i: UnitInput) =>
  cat.extras.filter(e => e.systemIds.includes(i.systemId)).reduce((n, e) => n + (e.choices.find(c => c.id === i.options[e.id])?.box ?? 0), 0)

/** Every rectangle of the drawing. The price, the cut list, the picture and the 3D view all start here. */
export function layOut(s: ProfileSystem, i: Pick<UnitInput, 'width' | 'height' | 'root'>, box = 0): Layout {
  const frame: Rect = { x: 0, y: box, w: i.width, h: pos(i.height - box) }
  const face = s.profiles.frame.face, half = s.profiles.mullion.face / 2
  const threshold = !!s.profiles.threshold && leaves(i.root).some(l => isDoor(l.open))
  const bottomFace = threshold ? s.profiles.threshold!.face : face
  const out: Layout = { box, frame, face, bottomFace, threshold, fields: [], bars: [] }
  const walk = (n: Node, area: Rect, ins: Record<'l' | 't' | 'r' | 'b', number>, path: string) => {
    const day = edge(area, ins)
    if (n.k === 'leaf') { out.fields.push({ path, leaf: n, area, day, glass: grow(day, s.bite), sashes: sashesOf(n.open, day, s) }); return }
    const v = n.dir === 'v'
    const ends = [0, ...n.cuts, v ? area.w : area.h]
    n.cuts.forEach((c, index) => {
      const rect = v ? { x: area.x + c - half, y: day.y, w: half * 2, h: day.h } : { x: day.x, y: area.y + c - half, w: day.w, h: half * 2 }
      out.bars.push({ path, index, dir: n.dir, rect, len: (v ? day.h : day.w) + 2 * s.tenon, from: ends[index], to: ends[index + 2] })
    })
    n.kids.forEach((kid, k) => {
      const at = ends[k], size = pos(ends[k + 1] - at), first = k === 0, last = k === n.kids.length - 1
      walk(kid, v ? { ...area, x: area.x + at, w: size } : { ...area, y: area.y + at, h: size },
        v ? { ...ins, l: first ? ins.l : half, r: last ? ins.r : half } : { ...ins, t: first ? ins.t : half, b: last ? ins.b : half }, path ? `${path}.${k}` : String(k))
    })
  }
  walk(i.root, frame, { l: face, r: face, t: face, b: bottomFace }, '')
  return out
}

// ---------- changing a drawing ----------
const at = (path: string) => (path ? path.split('.').map(Number) : [])
export const nodeAt = (root: Node, path: string) => at(path).reduce<Node | undefined>((n, k) => (n?.k === 'split' ? n.kids[k] : undefined), root)
export function replaceAt(root: Node, path: string, node: Node): Node {
  const go = (n: Node, p: number[]): Node => !p.length || n.k === 'leaf' ? node : { ...n, kids: n.kids.map((x, k) => (k === p[0] ? go(x, p.slice(1)) : x)) }
  return go(root, at(path))
}
/** Keeps the proportions of a field when its size changes. */
export function scale(n: Node, dx: number, dy: number): Node {
  if (n.k === 'leaf') return n
  const f = n.dir === 'v' ? dx : dy
  return { ...n, cuts: n.cuts.map(c => Math.max(1, Math.round(c * f))), kids: n.kids.map(k => scale(k, dx, dy)) }
}
/** Moves one mullion. The fields on both sides of it stretch, the rest stays. */
export function moveCut(root: Node, path: string, index: number, to: number, size: number): Node {
  const n = nodeAt(root, path)
  if (n?.k !== 'split') return root
  const old = [0, ...n.cuts, size]
  const cut = Math.round(Math.min(Math.max(to, old[index] + 1), old[index + 2] - 1))
  const cuts = n.cuts.map((c, i) => (i === index ? cut : c)), now = [0, ...cuts, size]
  const kids = n.kids.map((kid, k) => { const f = (now[k + 1] - now[k]) / (old[k + 1] - old[k]); return n.dir === 'v' ? scale(kid, f, 1) : scale(kid, 1, f) })
  return replaceAt(root, path, { ...n, cuts, kids })
}
/** Splits a field in two, or adds one more equal part when its parent already splits that way. */
export function splitAt(root: Node, path: string, dir: 'v' | 'h', area: Rect): Node {
  const n = nodeAt(root, path)!
  return replaceAt(root, path, { k: 'split', dir, cuts: [Math.round((dir === 'v' ? area.w : area.h) / 2)], kids: [n, n.k === 'leaf' ? { ...n, open: isDoor(n.open) ? 'fixed' : n.open } : n] })
}
/** Removes a field by joining it with its neighbour, which keeps its own type. */
export function removeAt(root: Node, path: string, size: (path: string) => number): Node {
  const p = at(path), k = p.at(-1)
  const up = p.slice(0, -1).join('.')
  const n = nodeAt(root, up)
  if (k === undefined || n?.k !== 'split') return root
  const cut = k === 0 ? 0 : k - 1, keep = k === 0 ? 1 : k - 1
  const old = [0, ...n.cuts, size(up)]
  const cuts = n.cuts.filter((_, i) => i !== cut)
  const f = (old[cut + 2] - old[cut]) / (old[keep + 1] - old[keep])
  const kept = n.dir === 'v' ? scale(n.kids[keep], f, 1) : scale(n.kids[keep], 1, f)
  const kids = n.kids.flatMap((x, i) => (i === k ? [] : i === keep ? [kept] : [x]))
  return replaceAt(root, up, kids.length === 1 ? kids[0] : { ...n, cuts, kids })
}
/** The size of the area a path stands for, along the split of the node there. */
export function areaAt(root: Node, path: string, w: number, h: number): Rect {
  let r: Rect = { x: 0, y: 0, w, h }, n: Node = root
  for (const k of at(path)) {
    if (n.k !== 'split') break
    const ends = [0, ...n.cuts, n.dir === 'v' ? r.w : r.h]
    r = n.dir === 'v' ? { ...r, x: r.x + ends[k], w: ends[k + 1] - ends[k] } : { ...r, y: r.y + ends[k], h: ends[k + 1] - ends[k] }
    n = n.kids[k]
  }
  return r
}
/** The mullion to move so that a field gets a new width or height. */
export function resizeField(root: Node, path: string, dir: 'v' | 'h', size: number, w: number, h: number): Node {
  const p = at(path)
  for (let d = p.length - 1; d >= 0; d--) {
    const up = p.slice(0, d).join('.'), n = nodeAt(root, up)
    if (n?.k !== 'split' || n.dir !== dir) continue
    const a = areaAt(root, up, w, h), full = dir === 'v' ? a.w : a.h
    const ends = [0, ...n.cuts, full], k = p[d]
    return k < n.cuts.length ? moveCut(root, up, k, ends[k] + size, full) : moveCut(root, up, k - 1, full - size, full)
  }
  return root
}
export const canResize = (root: Node, path: string, dir: 'v' | 'h') => at(path).some((_, d, p) => { const n = nodeAt(root, p.slice(0, d).join('.')); return n?.k === 'split' && n.dir === dir })
