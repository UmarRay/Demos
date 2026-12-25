import type { Box } from './shape'
import type { Spot } from './input'

export interface Blank { key: string; w: number; h: number }
export interface Placed extends Blank { slab: number; x: number; y: number; turned: boolean; byHand: boolean }
export interface SlabRules { w: number; h: number; gap: number; trim: number; rotate: boolean }

const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const holds = (a: Box, b: Box) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h
/** Free space left after a box is taken out, as overlapping rectangles. */
function carve(free: Box[], used: Box): Box[] {
  const out = free.flatMap(f => {
    if (!hits(f, used)) return [f]
    const right = f.x + f.w, bottom = f.y + f.h
    return [
      { x: f.x, y: f.y, w: used.x - f.x, h: f.h }, { x: used.x + used.w, y: f.y, w: right - used.x - used.w, h: f.h },
      { x: f.x, y: f.y, w: f.w, h: used.y - f.y }, { x: f.x, y: used.y + used.h, w: f.w, h: bottom - used.y - used.h },
    ].filter(b => b.w > 0 && b.h > 0)
  })
  return out.filter((b, i) => !out.some((o, k) => k !== i && holds(o, b) && (k < i || !holds(b, o))))
}

type Order = (a: Blank, b: Blank) => number
const ORDERS: Order[] = [
  (a, b) => b.w * b.h - a.w * a.h || b.w - a.w,
  (a, b) => b.w - a.w || b.h - a.h,
  (a, b) => b.h - a.h || b.w - a.w,
]
/** How bad a corner is for a piece: tightest side first, or nearest the slab's corner. */
type Score = (free: Box, w: number, h: number) => number
const SCORES: Score[] = [(f, w, h) => Math.min(f.w - w, f.h - h), f => f.x * 100_000 + f.y, f => f.y * 100_000 + f.x]

export interface Nested { placed: Placed[]; slabs: number; tooBig: string[] }
/**
 * Places pieces on as few slabs as it can: several simple ways are tried and the best is kept.
 * Pieces placed by hand keep their spot while it is possible.
 */
export function nest(blanks: Blank[], slab: SlabRules, byHand: Record<string, Spot> = {}): Nested {
  let best: Nested | undefined
  let last = Infinity
  for (const order of ORDERS) for (const score of SCORES) {
    const got = attempt(blanks, slab, byHand, order, score)
    // With the same number of slabs, the emptiest last slab leaves the most useful piece over.
    const onLast = got.placed.filter(p => p.slab === got.slabs - 1).reduce((n, p) => n + p.w * p.h, 0)
    if (!best || got.slabs < best.slabs || (got.slabs === best.slabs && onLast < last)) { best = got; last = onLast }
  }
  return best!
}
function attempt(blanks: Blank[], slab: SlabRules, byHand: Record<string, Spot>, order: Order, score: Score): Nested {
  const { gap, trim } = slab
  const whole: Box = { x: trim, y: trim, w: slab.w - 2 * trim + gap, h: slab.h - 2 * trim + gap }
  const free: Box[][] = []
  const placed: Placed[] = []
  const tooBig: string[] = []
  const put = (b: Blank, s: number, x: number, y: number, turned: boolean, hand: boolean) => {
    while (free.length <= s) free.push([whole])
    const w = turned ? b.h : b.w, h = turned ? b.w : b.h
    free[s] = carve(free[s], { x, y, w: w + gap, h: h + gap })
    placed.push({ key: b.key, w, h, slab: s, x, y, turned, byHand: hand })
  }
  const rest: Blank[] = []
  for (const b of blanks) {
    const at = Object.hasOwn(byHand, b.key) ? byHand[b.key] : undefined
    const box = at && { x: at.x, y: at.y, w: (at.turned ? b.h : b.w) + gap, h: (at.turned ? b.w : b.h) + gap }
    const ok = at && box && (!at.turned || slab.rotate) && at.slab < blanks.length && holds(whole, box) &&
      !placed.some(p => p.slab === at.slab && hits(box, { x: p.x, y: p.y, w: p.w + gap, h: p.h + gap }))
    if (ok) put(b, at.slab, at.x, at.y, at.turned, true)
    else rest.push(b)
  }
  for (const b of rest.sort(order)) {
    const best = { waste: Infinity, slab: -1, x: 0, y: 0, turned: false }
    const look = (s: number) => {
      for (const f of free[s] ?? [whole]) for (const turned of slab.rotate ? [false, true] : [false]) {
        const w = (turned ? b.h : b.w) + gap, h = (turned ? b.w : b.h) + gap
        const waste = score(f, w, h)
        if (w <= f.w && h <= f.h && waste < best.waste) Object.assign(best, { waste, slab: s, x: f.x, y: f.y, turned })
      }
    }
    for (let s = 0; s < free.length && best.slab < 0; s++) look(s)
    if (best.slab < 0) look(free.length)
    if (best.slab < 0) tooBig.push(b.key)
    else put(b, best.slab, best.x, best.y, best.turned, false)
  }
  // A slab emptied by hand does not count.
  const used = [...new Set(placed.map(p => p.slab))].sort((a, b) => a - b)
  return { placed: placed.map(p => ({ ...p, slab: used.indexOf(p.slab) })), slabs: used.length, tooBig }
}
