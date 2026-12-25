import type { Body, Part } from '../system/catalog'

/** One car outline is described by a few points, seen from the side with the front on the left. */
interface Lines {
  nose: number; tail: number; wheels: [number, number]; r: number
  /** Top of the bonnet at the nose, foot of the windshield, both ends of the roof, foot of the rear window. */
  hood: number; cowl: [number, number]; roofA: [number, number]; roofB: [number, number]; back: [number, number]
  belt: number; sill: number
  /** Seams: front of the front door, between the doors, end of the rear door. No rear door when the last two match. */
  doors: [number, number, number]
  /** How square the corners are, from 0 to 1. */
  box: number
}
const L: Record<Body, Lines> = {
  sedan: { nose: 62, tail: 938, wheels: [232, 748], r: 57, hood: 236, cowl: [350, 188], roofA: [500, 110], roofB: [664, 112], back: [838, 188], belt: 190, sill: 318, doors: [372, 550, 712], box: 0.25 },
  hatch: { nose: 104, tail: 880, wheels: [262, 736], r: 56, hood: 232, cowl: [350, 186], roofA: [488, 104], roofB: [726, 108], back: [866, 194], belt: 188, sill: 318, doors: [370, 556, 712], box: 0.45 },
  coupe: { nose: 60, tail: 934, wheels: [226, 752], r: 60, hood: 240, cowl: [382, 198], roofA: [520, 126], roofB: [628, 126], back: [856, 194], belt: 200, sill: 320, doors: [396, 612, 612], box: 0.1 },
  suv: { nose: 72, tail: 926, wheels: [232, 754], r: 64, hood: 206, cowl: [330, 168], roofA: [450, 78], roofB: [812, 82], back: [908, 176], belt: 172, sill: 306, doors: [352, 536, 716], box: 0.7 },
  pickup: { nose: 48, tail: 952, wheels: [212, 770], r: 64, hood: 204, cowl: [312, 170], roofA: [420, 84], roofB: [566, 86], back: [618, 178], belt: 176, sill: 304, doors: [334, 478, 608], box: 0.8 },
  van: { nose: 66, tail: 940, wheels: [212, 768], r: 58, hood: 198, cowl: [218, 158], roofA: [372, 48], roofB: [896, 50], back: [932, 160], belt: 162, sill: 312, doors: [296, 474, 690], box: 0.9 },
}
export type Point = [number, number]
const poly = (...p: Point[]) => `M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`

export interface CarShape { outline: string; frame: string; parts: Partial<Record<Part, string>>; seams: string; crease: string; mirror: string; head: string; tail: string; handles: Point[]; wheels: [number, number]; r: number; axle: number; lines: Lines; bed: string }
/** y of a cubic curve that passes a given x, for joining a line to the outline. */
function curveAt(a: Point, b: Point, c: Point, d: Point, x: number) {
  let lo = 0, hi = 1
  const at = (t: number, i: 0 | 1) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i]
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (at(m, 0) < x) lo = m; else hi = m }
  return at(lo, 1)
}

export function sideShape(body: Body): CarShape {
  const s = L[body]
  const { nose: n, tail: e, hood: h, cowl: c, roofA: a, roofB: b, back: k, belt, sill, doors: [d1, d2, d3], box } = s
  const notch = body === 'sedan' || body === 'coupe' || body === 'pickup'
  const deck = body === 'pickup' ? k[1] : k[1] + 6 // height of the trunk edge
  const soft = (1 - box) * 26
  const wind: [Point, Point, Point, Point] = [c, [c[0] + (a[0] - c[0]) * 0.42, c[1] - (c[1] - a[1]) * 0.56], [a[0] - (a[0] - c[0]) * 0.3, a[1] + 6], a]
  const rear: [Point, Point, Point, Point] = notch && body !== 'pickup' ? [b, [b[0] + (k[0] - b[0]) * 0.34, b[1] + 6], [b[0] + (k[0] - b[0]) * 0.7, k[1] - (k[1] - b[1]) * 0.42], k] : [b, [b[0] + (k[0] - b[0]) * 0.55, b[1] + 2], [k[0] - 10, b[1] + (k[1] - b[1]) * 0.45], k]
  const cub = (p: Point[]) => `C${p.slice(1).map(q => q.join(' ')).join(' ')}`
  const outline = [
    `M${n + 20} ${sill + 8}C${n + 4} ${sill} ${n - 2} ${h + 58} ${n + 4} ${h + 26}C${n + 6} ${h + 8} ${n + 14 + soft * 0.4} ${h - 2} ${n + 34 + soft} ${h - 8}`,
    `C${n + 90} ${h - 24 - soft * 0.2} ${c[0] - 70} ${c[1] + 7} ${c[0]} ${c[1]}`, cub(wind),
    `C${a[0] + (b[0] - a[0]) * 0.3} ${a[1] - 9} ${a[0] + (b[0] - a[0]) * 0.7} ${b[1] - 9} ${b[0]} ${b[1]}`, cub(rear),
    notch ? `C${k[0] + (e - k[0]) * 0.4} ${k[1]} ${e - 26} ${deck - 2} ${e - 10} ${deck + 6}` : `C${k[0] + 4} ${k[1] + 14} ${e - 6} ${k[1] + 24} ${e - 4} ${k[1] + 40}`,
    `C${e + 2} ${belt + 50} ${e + 4} ${sill - 44} ${e} ${sill - 26}C${e - 2} ${sill - 4} ${e - 10} ${sill + 6} ${e - 26} ${sill + 8}Z`,
  ].join('')

  const top = Math.max(a[1], b[1]) + 15
  const slope = (x: number) => curveAt(...wind, x)
  const frontFoot = c[0] + 34, frontTop = a[0] + 6
  const glassEnd = body === 'pickup' ? k[0] - 26 : notch ? k[0] - 62 : body === 'van' ? b[0] - 40 : k[0] - 58
  const endTop = notch ? b[0] + 14 : b[0] - 4
  const hasRear = d3 > d2
  const win = (x1t: number, x1b: number, x2t: number, x2b: number, curveFront: boolean, curveBack: boolean) =>
    `M${x1b} ${belt - 5}${curveFront ? `Q${x1b + (x1t - x1b) * 0.52} ${belt - (belt - top) * 0.68} ${x1t} ${top}` : `L${x1t} ${top}`}L${x2t} ${top}${curveBack ? `Q${x2t + (x2b - x2t) * 0.62} ${top + (belt - top) * 0.24} ${x2b} ${belt - 5}` : `L${x2b} ${belt - 5}`}Z`
  const glassFront = win(frontTop, frontFoot + 8, d2 - 9, d2 - 5, true, false)
  const glassRear = hasRear ? win(d2 + 7, d2 + 7, endTop, glassEnd, false, true) : win(d2 + 7, d2 + 7, endTop, glassEnd, false, true)
  const windshield = `M${c[0] + 5} ${c[1] - 2}C${wind[1].join(' ')} ${wind[2].join(' ')} ${a[0] - 2} ${a[1] + 3}L${a[0] - 6} ${a[1] + 12}Q${c[0] + (a[0] - c[0]) * 0.5} ${slope(c[0] + (a[0] - c[0]) * 0.4) + 16} ${c[0] + 24} ${c[1] - 2}Z`
  const glassBack = `M${b[0] + 6} ${b[1] + 4}${cub(rear)}L${k[0] - 18} ${k[1]}Q${b[0] + (k[0] - b[0]) * 0.55} ${b[1] + (k[1] - b[1]) * 0.42} ${b[0] + 8} ${b[1] + 13}Z`
  const frame = `M${frontFoot - 14} ${belt}Q${frontFoot + (frontTop - frontFoot) * 0.46} ${belt - (belt - top) * 0.74} ${frontTop - 8} ${top - 7}L${endTop + 4} ${top - 7}Q${endTop + (glassEnd - endTop) * 0.7} ${top + (belt - top) * 0.2} ${glassEnd + 14} ${belt}Z`

  const [wf, wr] = s.wheels
  const hoodLine: Point[] = [[d1 - 12, c[1] + 14], [n + 110, h + 2], [n - 10, h + 14]]
  const bumpF = h + 16, bumpR = belt + (sill - belt) * 0.42
  const arch: Point[] = [[wr - s.r - 14, sill - 14], [wr - s.r - 4, belt + (sill - belt) * 0.42], [d3 + 6, belt + 18]]
  const tailX = notch ? k[0] + (e - k[0]) * 0.42 : e - 34
  const parts: Partial<Record<Part, string>> = {
    hood: poly([n - 20, 20], [c[0] + 6, 20], [c[0] + 6, c[1] + 2], ...hoodLine),
    roof: poly([a[0] - 26, 0], [b[0] + (notch ? 26 : 34), 0], [b[0] + (notch ? 26 : 34), b[1] + 26], [a[0] - 26, a[1] + 30]),
    bumperFront: poly([n - 20, h + 14], [n + 110, bumpF - 14], [wf - s.r - 6, bumpF + 40], [wf - s.r - 6, 360], [n - 20, 360]),
    fenders: poly([n + 110, h + 2], [d1 - 12, c[1] + 14], [c[0], c[1]], [d1 + 4, belt - 2], [d1 + 6, sill - 14], [d1 + 6, 360], [wf - s.r - 6, 360], [wf - s.r - 6, bumpF + 40]),
    doorsFront: poly([d1 + 4, belt - 2], [d2, belt - 8], [d2, sill - 14], [d1 + 6, sill - 14]),
    ...(hasRear && { doorsRear: poly([d2, belt - 8], [d3 + 10, belt - 8], ...[...arch].reverse(), [d2, sill - 14]) }),
    quarters: poly([hasRear ? d3 + 10 : d2, belt - 8], [b[0] + 26, b[1] - 10], [notch ? k[0] - 16 : k[0] - 30, k[1] - 4], [tailX, belt + 22], [tailX, bumpR], [wr + s.r + 8, bumpR + 24], [wr + s.r + 8, 360], [wr - s.r - 14, 360], ...(hasRear ? arch : [[d2, sill - 14] as Point])),
    trunk: notch ? poly([k[0] - 16, k[1] - 14], [e + 20, k[1] - 20], [e + 20, bumpR], [tailX, bumpR], [tailX, belt + 22]) : poly([b[0] + 34, b[1] - 40], [e + 20, b[1] - 40], [e + 20, bumpR], [tailX, bumpR], [tailX, belt + 22], [k[0] - 30, k[1] - 4], [b[0] + 34, b[1] + 20]),
    bumperRear: poly([tailX, bumpR], [e + 20, bumpR], [e + 20, 360], [wr + s.r + 8, 360], [wr + s.r + 8, bumpR + 24]),
    sills: poly([wf + s.r, sill - 14], [wr - s.r, sill - 14], [wr - s.r, 360], [wf + s.r, 360]),
    windshield, glassFront, glassRear, glassBack,
  }
  const mid = belt + (sill - belt) * 0.3
  const seams = `M${hoodLine.map(p => p.join(' ')).join('L')}M${d1 + 4} ${belt}L${d1 + 6} ${sill - 14}H${wr - s.r - 14}M${d2} ${belt - 6}V${sill - 14}${hasRear ? `M${d3 + 10} ${belt}L${arch[2].join(' ')}Q${arch[1].join(' ')} ${arch[0].join(' ')}` : ''}M${tailX} ${belt + 22}V${bumpR}L${wr + s.r + 8} ${bumpR + 24}M${tailX} ${bumpR}H${e + 4}M${n + 8} ${h + 14}L${n + 110} ${bumpF - 14}L${wf - s.r - 6} ${bumpF + 40}`
  const crease = `M${n + 60} ${mid + 6}C${wf} ${mid - 16} ${d2} ${mid - 6} ${e - 20} ${mid - 10}`
  const mx = d1 + 26, my = belt - 8
  return {
    outline, frame, parts, seams, crease, lines: s, r: s.r, axle: sill + 4, wheels: s.wheels,
    mirror: `M${mx + 24} ${my}C${mx + 22} ${my - 18} ${mx - 8} ${my - 22} ${mx - 14} ${my - 8}C${mx - 16} ${my + 2} ${mx + 4} ${my + 4} ${mx + 24} ${my + 4}Z`,
    head: `M${n + 10} ${h + 10}C${n + 40} ${h - 2} ${n + 74} ${h - 6} ${n + 104} ${h - 4}C${n + 92} ${h + 16} ${n + 54} ${h + 28} ${n + 8} ${h + 30}Z`,
    tail: notch && body !== 'pickup' ? `M${e - 4} ${deck + 18}L${e - 72} ${deck + 20}Q${e - 60} ${deck + 40} ${e - 1} ${deck + 42}Z` : `M${e - 2} ${belt + 14}L${e - 24} ${belt + 14}Q${e - 26} ${belt + 40} ${e - 22} ${bumpR - 4}L${e + 1} ${bumpR - 4}Z`,
    handles: hasRear ? [[d2 - 46, belt + 20], [d3 - 34, belt + 20]] : [[d2 - 52, belt + 20]],
    bed: body === 'pickup' ? `M${k[0] + 8} ${k[1] + 4}H${e - 12}` : '',
  }
}

/** The same car from above, front on the left. */
export function topShape(body: Body) {
  const { nose: n, tail: e, cowl: c, roofA: a, roofB: b, back: k, doors: [d1, d2, d3], box } = L[body]
  const m = 170, w = body === 'van' || body === 'pickup' || body === 'suv' ? 136 : 126, r = 70 - box * 34
  const y1 = m - w, y2 = m + w, inn = 30
  const outline = `M${n + r} ${y1 + 10}Q${n + 160} ${y1} ${n + 240} ${y1}H${e - r - 40}Q${e - 10} ${y1 + 2} ${e - 2} ${y1 + r}Q${e + 3} ${m} ${e - 2} ${y2 - r}Q${e - 10} ${y2 - 2} ${e - r - 40} ${y2}H${n + 240}Q${n + 160} ${y2} ${n + r} ${y2 - 10}Q${n + 6} ${y2 - 18} ${n + 2} ${m + 40}Q${n - 4} ${m} ${n + 2} ${m - 40}Q${n + 6} ${y1 + 18} ${n + r} ${y1 + 10}Z`
  const both = (f: (side: 1 | -1) => string) => f(1) + f(-1)
  const Y = (side: number, d: number) => m + side * (w - d)
  const strip = (x1: number, x2: number) => both(s => poly([x1, Y(s, -14)], [x2, Y(s, -14)], [x2, Y(s, inn)], [x1, Y(s, inn)]))
  const cabin = body === 'pickup' ? b[0] : b[0]
  const parts: Partial<Record<Part, string>> = {
    bumperFront: poly([n - 12, 0], [n + 40, 0], [n + 34, m], [n + 40, 2 * m], [n - 12, 2 * m]),
    hood: poly([n + 40, Y(-1, inn)], [c[0] + 8, Y(-1, inn)], [c[0] - 10, m], [c[0] + 8, Y(1, inn)], [n + 40, Y(1, inn)], [n + 34, m]),
    fenders: strip(n + 40, d1 + 4), doorsFront: strip(d1 + 4, d2), ...(d3 > d2 && { doorsRear: strip(d2, d3 + 10) }), quarters: strip(d3 > d2 ? d3 + 10 : d2, e - 30),
    roof: poly([a[0] - 6, Y(-1, inn + 14)], [cabin, Y(-1, inn + 14)], [cabin, Y(1, inn + 14)], [a[0] - 6, Y(1, inn + 14)]),
    trunk: poly([Math.min(k[0], e - 40), Y(-1, inn)], [e - 24, Y(-1, inn)], [e - 24, Y(1, inn)], [Math.min(k[0], e - 40), Y(1, inn)]),
    bumperRear: poly([e - 24, 0], [e + 12, 0], [e + 12, 2 * m], [e - 24, 2 * m]),
    windshield: `M${c[0] + 14} ${Y(-1, inn + 4)}L${a[0] - 12} ${Y(-1, inn + 20)}Q${a[0] - 22} ${m} ${a[0] - 12} ${Y(1, inn + 20)}L${c[0] + 14} ${Y(1, inn + 4)}Q${c[0] - 6} ${m} ${c[0] + 14} ${Y(-1, inn + 4)}Z`,
    glassBack: `M${cabin + 8} ${Y(-1, inn + 20)}L${Math.min(k[0], e - 44) - 6} ${Y(-1, inn + 6)}V${Y(1, inn + 6)}L${cabin + 8} ${Y(1, inn + 20)}Z`,
    glassFront: both(s => poly([c[0] + 40, Y(s, inn)], [d2 - 4, Y(s, inn)], [d2 - 4, Y(s, inn + 12)], [a[0], Y(s, inn + 12)])),
    glassRear: both(s => poly([d2 + 4, Y(s, inn)], [Math.max(cabin + 26, d2 + 60), Y(s, inn)], [cabin, Y(s, inn + 12)], [d2 + 4, Y(s, inn + 12)])),
  }
  const mirror = both(s => `M${d1 + 44} ${Y(s, 4)}L${d1 + 30} ${Y(s, -26)}Q${d1 + 12} ${Y(s, -30)} ${d1 + 14} ${Y(s, -8)}L${d1 + 22} ${Y(s, 4)}Z`)
  const bed = body === 'pickup' ? poly([k[0] + 6, Y(-1, 24)], [e - 34, Y(-1, 24)], [e - 34, Y(1, 24)], [k[0] + 6, Y(1, 24)]) : ''
  return { outline, parts, mirror, bed, mid: m, w, lines: L[body] }
}
