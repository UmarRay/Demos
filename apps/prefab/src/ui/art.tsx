import type { Catalog } from '../system/catalog'
import { finishOf } from '../system/engine'
import { bend, onWall, roofFaces, roofRise, wallOutline, type P3 } from '../system/geometry'
import type { Design } from '../system/input'
import { extrasOf } from './parts'

/** Lightens (t > 0) or darkens (t < 0) a #rrggbb colour. */
const shade = (hex: string, t: number) => `#${[1, 3, 5].map(i => { const n = parseInt(hex.slice(i, i + 2), 16); return Math.round(t > 0 ? n + (255 - n) * t : n * (1 + t)).toString(16).padStart(2, '0') }).join('')}`
const YAW = 0.62, TILT = 0.36
/** Seen from the front right corner, slightly from above. */
const flat = ([x, y, z]: P3): [number, number] => [x * Math.cos(YAW) - z * Math.sin(YAW), -(y * Math.cos(TILT) - (x * Math.sin(YAW) + z * Math.cos(YAW)) * Math.sin(TILT))]

/** A quick drawing of a design for lists and cards, where a live 3D view would be too heavy. */
export function HouseArt({ cat, d }: { cat: Catalog; d: Design }) {
  const model = cat.models.find(m => m.id === d.modelId), extras = extrasOf(cat, d)
  const hex = (part: 'wall' | 'roof' | 'trim', other: string) => finishOf(cat, d, part)?.colors.find(c => c.id === d.finishes[part].color)?.hex ?? other
  const wall = hex('wall', '#e8e8e4'), roof = hex('roof', '#7d858a'), trim = hex('trim', '#ffffff'), lift = model?.wheels ? 620 : 250
  const up = (p: P3): P3 => [p[0], p[1] + lift, p[2]], line = (ps: P3[]) => ps.map(p => flat(up(p)).map(n => n.toFixed(0)).join(',')).join(' ')
  const { length: L, width: W, height: H } = d, top = H + roofRise(d)
  const R = Math.max(L, W) * 0.62, porch: P3[] = extras.has('porch') || extras.has('awning') ? [[-90, -lift, W + 1900], [L, -lift, W + 1900]] : []
  const all = [...roofFaces(d).flat(), ...porch, [0, -lift, W] as P3, [L, -lift, W] as P3, [L, -lift, 0] as P3, [0, -lift, 0] as P3].map(p => flat(up(p)))
  const ground = flat([L / 2, 0, W / 2])
  all.push([ground[0], ground[1] + R * Math.sin(TILT) + W * 0.08])
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0
  // Every card has the same frame, so small models look small only by a little.
  const side = Math.max(w, h * 1.45, 5200) * 1.14, box = `${x0 - (side - w) / 2} ${y0 + h / 2 - side * 0.345} ${side} ${side * 0.69}`
  const normal = (f: P3[]) => { const a = f[1].map((n, i) => n - f[0][i]), b = f[2].map((n, i) => n - f[1][i]); const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], k = Math.hypot(...n) * (n[1] < 0 ? -1 : 1); return n.map(v => v / k) }
  const eye = [Math.sin(YAW) * Math.cos(TILT), Math.sin(TILT), Math.cos(YAW) * Math.cos(TILT)]
  const seen = roofFaces(d).map(f => ({ f, n: normal(f) })).filter(({ n }) => n[0] * eye[0] + n[1] * eye[1] + n[2] * eye[2] > 0.01)
  const deep = (f: P3[]) => f.reduce((s, p) => s + p[0] * eye[0] + p[1] * eye[1] + p[2] * eye[2], 0) / f.length
  const stroke = side / 420
  return <svg className="art" viewBox={box} aria-hidden="true" strokeLinejoin="round">
    <ellipse cx={ground[0]} cy={ground[1]} rx={Math.min(w * 0.53, R + W * 0.3)} ry={R * Math.sin(TILT) + W * 0.06} fill="var(--shade)" />
    {model?.wheels && (L >= 6000 ? [L * 0.56 - 400, L * 0.56 + 400] : [L * 0.56]).map(x => { const [cx, cy] = flat([x, 330, W]); return <g key={x}><circle cx={cx} cy={cy} r="330" fill="#2f3538" /><circle cx={cx} cy={cy} r="150" fill="#cfd4d5" /></g> })}
    {model?.wheels && <path d={`M${flat([0, 450, W * 0.8])}L${flat([-1200, 450, W / 2])}L${flat([0, 450, W * 0.25])}`} fill="none" stroke="#3a4246" strokeWidth="80" />}
    <polygon points={line(wallOutline(d, 'right').map(([u, v]) => onWall(d, 'right', u, v)))} fill={shade(wall, -0.2)} />
    <polygon points={line(wallOutline(d, 'front').map(([u, v]) => onWall(d, 'front', u, v)))} fill={wall} />
    {d.openings.filter(o => o.wall === 'front' || o.wall === 'right').map(o => {
      const t = cat.openings.find(x => x.id === o.openingId)
      if (!t) return null
      const quad = (e: number) => line(([[o.at + e, t.sill + e], [o.at + t.w - e, t.sill + e], [o.at + t.w - e, t.sill + t.h - e], [o.at + e, t.sill + t.h - e]] as const).map(([u, v]) => onWall(d, o.wall, u, v)))
      return <g key={o.id}><polygon points={quad(-20)} fill={trim} stroke={shade(trim, -0.35)} strokeWidth={stroke} /><polygon points={quad(70)} fill={t.look === 'door' || t.look === 'double' ? '#5f6b70' : t.look === 'shutter' ? '#c2c8ca' : o.wall === 'front' ? '#8fc0d2' : '#6f9fb2'} /></g>
    })}
    {seen.sort((a, b) => deep(a.f) - deep(b.f)).map(({ f, n }, i) => <polygon key={i} points={line(f)} fill={shade(roof, (n[0] * 0.25 + n[1] * 0.5 + n[2] * 0.55) * 0.55 - 0.32)} stroke={shade(roof, -0.4)} strokeWidth={bend(d) ? 0 : stroke} />)}
    {extras.has('porch') && <><polygon points={line([[0, 2100, W + 1800], [L, 2100, W + 1800], [L, Math.min(H, 2400), W], [0, Math.min(H, 2400), W]])} fill={shade(roof, 0.08)} stroke={shade(roof, -0.4)} strokeWidth={stroke} />{[0, L / 2, L].map(x => <polyline key={x} points={line([[x, -lift, W + 1800], [x, 2100, W + 1800]])} stroke={shade(trim, -0.2)} strokeWidth="90" />)}</>}
    {extras.has('awning') && <polygon points={line([[L * 0.22, H - 450, W + 1900], [L * 0.78, H - 450, W + 1900], [L * 0.78, H - 80, W], [L * 0.22, H - 80, W]])} fill="#f4c94a" stroke="#c99b1c" strokeWidth={stroke} />}
    {extras.has('solar') && d.roof !== 'mono' && <polygon points={line(([[0.3, 0.7], [0.7, 0.7], [0.7, 0.3], [0.3, 0.3]] as const).map(([a, b]): P3 => { const g = d.roof === 'gable' || d.roof === 'hip' ? 0.5 + b * 0.5 : b; return [L * a, d.roof === 'gable' || d.roof === 'hip' ? top - (g - 0.5) * W * 0.42 + 60 : H + 60, W * g] }))} fill="#1c3350" stroke="#8fa6bd" strokeWidth={stroke} />}
  </svg>
}
