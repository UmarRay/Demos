import { LEVELS, type Cable, type Design, type Device, type Floor, type Level, type Point, type Wall } from './survey'
import type { Catalog, Product } from './catalog'

const rad = (deg: number) => (deg * Math.PI) / 180
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const nearSegment = (p: Point, w: Wall, gap: number) => {
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1, len = dx * dx + dy * dy
  const k = len ? Math.min(1, Math.max(0, ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / len)) : 0
  return Math.hypot(p.x - w.x1 - k * dx, p.y - w.y1 - k * dy) <= gap
}

/**
 * Pixels per metre across the picture at a distance. A normal lens spreads its pixels over a flat
 * width of 2·d·tan(angle/2); from 120° up that breaks down, so they are spread along the arc instead.
 */
export function density(px: number, fov: number, distance: number) {
  if (!px || !fov || !distance) return 0
  const d = distance / 1000
  return px / (fov < 120 ? 2 * d * Math.tan(rad(fov / 2)) : d * rad(fov))
}
/** How far away a camera still reaches a level, in mm. */
export const reach = (px: number, fov: number, perMetre: number) => density(px, fov, 1000) / perMetre * 1000

/** How far one ray gets before a wall. Doors and windows let it through. */
function cast(from: Point, angle: number, range: number, walls: Wall[], openings: Wall[]) {
  const dx = Math.cos(angle), dy = Math.sin(angle)
  let best = range
  for (const w of walls) {
    const ex = w.x2 - w.x1, ey = w.y2 - w.y1
    const det = dx * ey - dy * ex
    if (Math.abs(det) < 1e-9) continue
    const t = ((w.x1 - from.x) * ey - (w.y1 - from.y) * ex) / det
    const u = ((w.x1 - from.x) * dy - (w.y1 - from.y) * dx) / det
    // A device mounted on a wall must not be blinded by that wall.
    if (t < 120 || t >= best || u < 0 || u > 1) continue
    const hit = { x: from.x + dx * t, y: from.y + dy * t }
    if (!openings.some(o => nearSegment(hit, o, 60))) best = t
  }
  return best
}
/** The outline of what a device sees, cut by the walls of its floor. */
export function sight(floor: Pick<Floor, 'walls'>, d: Pick<Device, 'x' | 'y' | 'angle' | 'fov'>, range: number): Point[] {
  const walls = floor.walls.filter(w => w.kind === 'wall'), openings = floor.walls.filter(w => w.kind !== 'wall')
  const full = d.fov >= 360
  const from = rad(d.angle - d.fov / 2), span = rad(Math.min(d.fov, 360))
  const angles = Array.from({ length: Math.max(8, Math.ceil(d.fov / 2)) + 1 }, (_, i, a = Math.max(8, Math.ceil(d.fov / 2))) => (span * i) / a)
  // Extra rays just beside every corner keep the shadows sharp.
  for (const w of floor.walls) for (const [x, y] of [[w.x1, w.y1], [w.x2, w.y2]]) {
    if (Math.hypot(x - d.x, y - d.y) > range * 1.5) continue
    const a = (((Math.atan2(y - d.y, x - d.x) - from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
    for (const e of [a - 0.002, a + 0.002]) if (e > 0 && e < span) angles.push(e)
  }
  angles.sort((a, b) => a - b)
  const out = angles.map(a => { const t = cast(d, from + a, range, walls, openings); return { x: Math.round(d.x + Math.cos(from + a) * t), y: Math.round(d.y + Math.sin(from + a) * t) } })
  return full ? out : [{ x: d.x, y: d.y }, ...out]
}
export function inside(p: Point, poly: Point[]) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}
/** The step between test points that keeps a floor to a few thousand of them. */
export const sampleStep = (f: Pick<Floor, 'w' | 'h'>) => Math.max(400, Math.ceil(Math.sqrt((f.w * f.h) / 5000)))
/** Points of the named areas that no camera sees. A floor without areas is tested as a whole. */
export function blindSpots(floor: Floor, cat: Catalog) {
  const seen = floor.devices.flatMap(d => { const p = cat.products.find(x => x.id === d.productId); return p?.cover?.px ? [sight(floor, d, p.cover.range)] : [] })
  const areas = floor.rooms.length ? floor.rooms : [{ x: 0, y: 0, w: floor.w, h: floor.h }]
  const step = sampleStep(floor)
  const blind: Point[] = []
  let total = 0
  for (let x = step / 2; x < floor.w; x += step) for (let y = step / 2; y < floor.h; y += step) {
    const p = { x, y }
    if (!areas.some(a => x > a.x && x < a.x + a.w && y > a.y && y < a.y + a.h)) continue
    total++
    if (!seen.some(s => inside(p, s))) blind.push(p)
  }
  return { blind, step, seenPct: total ? Math.round(((total - blind.length) / total) * 100) : 0 }
}

/** The corners of a cable including the devices at its ends. */
export function cablePath(floor: Floor, c: Cable): Point[] {
  const at = (id: string | null) => { const d = floor.devices.find(x => x.id === id); return d ? [{ x: d.x, y: d.y }] : [] }
  return [...at(c.from), ...c.points, ...at(c.to)]
}
/** Length to order, in mm: the run along the ceiling, the drops to both devices, extra metres and slack. */
export function cableLength(floor: Floor, c: Cable, slackPct: number) {
  const path = cablePath(floor, c)
  const run = path.slice(1).reduce((n, p, i) => n + dist(path[i], p), 0)
  const drops = [c.from, c.to].reduce((n, id) => { const d = floor.devices.find(x => x.id === id); return n + (d ? Math.max(0, floor.ceiling - d.height) : 0) }, 0)
  return Math.round((run + drops + c.extra) * (1 + slackPct / 100))
}
export const isNode = (p?: Product) => p?.kind === 'node'
/** Connects every new device that has no cable to the closest node on its floor, turning once at a right angle. */
export function autoCable(floor: Floor, cat: Catalog, newId: () => string): Cable[] {
  const product = (d: Device) => cat.products.find(p => p.id === d.productId)
  const nodes = floor.devices.filter(d => isNode(product(d)))
  return floor.devices.flatMap((d): Cable[] => {
    const p = product(d)
    if (!p || isNode(p) || floor.cables.some(c => c.from === d.id || c.to === d.id)) return []
    const node = nodes.toSorted((a, b) => dist(a, d) - dist(b, d))[0]
    const type = cat.cables.find(t => t.active && t.systems.includes(p.system))
    if (!node || !type) return []
    const straight = Math.abs(node.x - d.x) < 200 || Math.abs(node.y - d.y) < 200
    return [{ id: newId(), cableId: type.id, from: d.id, to: node.id, points: straight ? [] : [{ x: node.x, y: d.y }], extra: 0 }]
  })
}

const PREFIX = { video: 'C', access: 'D', intrusion: 'S', fire: 'F', network: 'N', audio: 'A' }
export function nextLabel(design: Pick<Design, 'floors'>, p: Product) {
  const letter = PREFIX[p.system]
  const used = design.floors.flatMap(f => f.devices).map(d => new RegExp(`^${letter}(\\d+)$`).exec(d.label)?.[1]).filter(Boolean).map(Number)
  return `${letter}${Math.max(0, ...used) + 1}`
}
export function newDevice(design: Pick<Design, 'floors'>, p: Product, at: Point, id: string): Device {
  return {
    id, productId: p.id, label: nextLabel(design, p), x: Math.round(at.x), y: Math.round(at.y), angle: 90, fov: p.cover?.fovMax ?? 0,
    height: p.kind === 'node' ? 1500 : p.system === 'access' ? 1200 : 2800, accessories: Object.fromEntries(p.accessories.filter(a => a.standard).map(a => [a.productId, 1])),
    goal: null, existing: false, optional: false, note: '',
  }
}

/** Keeps one kind of level name per camera: the best it still reaches at a distance. */
export const levelAt = (perMetre: number, levels: Record<Level, number>) => LEVELS.findLast(l => perMetre >= levels[l]) ?? null
