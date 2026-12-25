import { memo, useId, type ReactNode } from 'react'
import type { Bloom, DesignLook, RentalLook } from '../system/catalog'

/** Lightens (t > 0) or darkens (t < 0) a #rrggbb colour. */
export function shade(hex: string, t: number) {
  return `#${[1, 3, 5].map(i => { const n = parseInt(hex.slice(i, i + 2), 16); return Math.round(t > 0 ? n + (255 - n) * t : n * (1 + t)).toString(16).padStart(2, '0') }).join('')}`
}
export interface Stem { look: Bloom; hex: string; qty: number }
const FLOWERS: Bloom[] = ['rose', 'peony', 'daisy', 'tulip', 'orchid', 'spray']
const isFlower = (s: Stem) => FLOWERS.includes(s.look)
const turn = (n: number, of: number) => (n * 360) / of
/** The same picture every time: a fixed sequence in place of chance. */
const wobble = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }

/** One bloom or leaf drawn around 0,0 with a radius of about 10. */
function Head({ look, hex }: { look: Bloom; hex: string }) {
  const dark = shade(hex, -0.16), deep = shade(hex, -0.32), light = shade(hex, 0.35)
  if (look === 'rose') return <>
    {[0, 1, 2, 3, 4].map(i => <circle key={i} r="6" cx="0" cy="-4.5" fill={i % 2 ? dark : hex} transform={`rotate(${turn(i, 5)})`} />)}
    <circle r="6.2" fill={light} /><path d="M-4.5 1a4.7 4.7 0 0 1 8-4.2M4.6-.5a4.7 4.7 0 0 1-7.4 4M-2.2.4a2.3 2.3 0 0 1 4.3-1.2a2.3 2.3 0 0 1-2 3.3" fill="none" stroke={deep} strokeWidth="1.3" strokeLinecap="round" /></>
  if (look === 'peony') return <>
    {[0, 1, 2, 3, 4, 5, 6, 7].map(i => <ellipse key={i} rx="4.6" ry="5.6" cy="-6" fill={i % 2 ? hex : dark} transform={`rotate(${turn(i, 8)})`} />)}
    {[0, 1, 2, 3, 4].map(i => <circle key={i} r="3.6" cy="-3" fill={i % 2 ? light : hex} transform={`rotate(${turn(i, 5) + 20})`} />)}<circle r="2.4" fill={dark} /></>
  if (look === 'daisy') return <>{[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => <ellipse key={i} rx="1.9" ry="4.4" cy="-5" fill={hex} stroke={dark} strokeWidth=".4" transform={`rotate(${turn(i, 9)})`} />)}<circle r="3" fill="#f2b632" /></>
  if (look === 'tulip') return <><path d="M-6-4c0-4 2-6 2-6l4 4 4-4s2 2 2 6c0 8-3 11-6 11s-6-3-6-11z" fill={hex} /><path d="M-3-8c-1 6 0 12 3 15c3-3 4-9 3-15l-3 3z" fill={dark} /></>
  if (look === 'orchid') return <>{[0, 1, 2, 3, 4].map(i => <ellipse key={i} rx={i === 1 || i === 4 ? 5 : 3.2} ry="6" cy="-5" fill={hex} stroke={dark} strokeWidth=".6" transform={`rotate(${turn(i, 5)})`} />)}<path d="M-3 0c0-3 6-3 6 0c0 3-2 5-3 5s-3-2-3-5z" fill="#c2417c" /><circle r="1.2" cy="0" fill="#ffd36b" /></>
  if (look === 'spray') return <>{Array.from({ length: 11 }, (_, i) => { const a = i * 2.4, r = 2.6 * Math.sqrt(i); return <circle key={i} cx={Math.cos(a) * r} cy={Math.sin(a) * r} r="1.9" fill={hex} stroke={dark} strokeWidth=".5" /> })}</>
  if (look === 'round') return <><path d="M0 12V-10" stroke={deep} strokeWidth="1" />{[-8, -3, 2, 7].map((y, i) => <g key={y}><ellipse cx="-4" cy={y} rx="4" ry="3" fill={i % 2 ? hex : dark} /><ellipse cx="4" cy={y - 1.5} rx="4" ry="3" fill={i % 2 ? light : hex} /></g>)}</>
  if (look === 'frond') return <><path d="M0 12V-11" stroke={deep} strokeWidth="1" />{[-9, -5, -1, 3, 7].map((y, i) => <g key={y} fill={i % 2 ? hex : dark}><path d={`M0 ${y + 3}q3-6 9-6q-2 6-9 6z`} /><path d={`M0 ${y + 4}q-3-6-9-6q2 6 9 6z`} /></g>)}</>
  if (look === 'candle') return <><rect x="-4" y="-3" width="8" height="13" rx="1" fill={hex} stroke={dark} strokeWidth=".6" /><path d="M0-10c3 4 2 6 0 7c-2-1-3-3 0-7z" fill="#ffb03a" /></>
  if (look === 'vase') return <path d="M-6-8h12l-1 3c4 4 4 13-2 15h-6c-6-2-6-11-2-15z" fill={hex} stroke={deep} strokeWidth=".8" />
  if (look === 'ribbon') return <><path d="M0 0c-9-8-12 0-9 3s7 0 9-3c2 3 6 6 9 3s0-11-9-3z" fill={hex} stroke={dark} strokeWidth=".6" /><path d="M-1 1l-5 10 4-1 2-8zM1 1l5 10-4-1-2-8z" fill={dark} /></>
  return <rect x="-8" y="-5" width="16" height="11" rx="1.5" fill={hex} stroke={deep} strokeWidth=".6" />
}
export const StemArt = memo(function StemArt({ look, hex }: { look: Bloom; hex: string }) {
  return <svg className="stemart" viewBox="-14 -14 28 28" aria-hidden="true"><Head look={look} hex={hex} /></svg>
})

interface Spot { x: number; y: number; size: number; angle?: number }
/** Places flowers on the spots in proportion to the recipe, so a picture has the recipe's colours. */
function deal(stems: Stem[], spots: Spot[], from = 0): ReactNode {
  const total = stems.reduce((n, s) => n + s.qty, 0)
  if (!total) return null
  const debt = stems.map(() => 0)
  return spots.map((p, n) => {
    stems.forEach((s, i) => { debt[i] += s.qty / total })
    const i = debt.indexOf(Math.max(...debt))
    debt[i]--
    const s = stems[i]
    const k = (p.size / 10) * (s.look === 'peony' ? 1.2 : s.look === 'daisy' ? 0.85 : 1)
    return <g key={n} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${((p.angle ?? wobble(n + from) * 360)).toFixed(0)}) scale(${k.toFixed(2)})`}><Head look={s.look} hex={s.hex} /></g>
  })
}
/** An even, natural-looking spread inside an ellipse; the outer ones come first, so that the middle sits on top. */
const dome = (cx: number, cy: number, rx: number, ry: number, n: number, size: number): Spot[] => Array.from({ length: n }, (_, k) => {
  const i = n - 1 - k, a = i * 2.39996, r = Math.sqrt((i + 0.5) / n)
  return { x: cx + Math.cos(a) * r * rx, y: cy + Math.sin(a) * r * ry, size: size * (0.85 + wobble(i) * 0.35) }
})
const halo = (cx: number, cy: number, rx: number, ry: number, n: number, size: number, from = 0, sweep = Math.PI * 2): Spot[] => Array.from({ length: n }, (_, i) => {
  const a = from + (sweep * i) / Math.max(1, sweep > 6 ? n : n - 1)
  return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, size: size * (0.85 + wobble(i + 40) * 0.4), angle: (a * 180) / Math.PI + 90 + (wobble(i) - 0.5) * 40 }
})
const split = (stems: Stem[]) => {
  const flowers = stems.filter(isFlower), greens = stems.filter(s => s.look === 'round' || s.look === 'frond')
  return { flowers: flowers.length ? flowers : greens, greens: greens.length ? greens : [{ look: 'frond' as Bloom, hex: '#7f9468', qty: 1 }] }
}
const GOLD = '#c9a24b', WHITE = '#fffdf8'

/** Flowers on an arch from one foot to the other. */
function ArchFlowers({ flowers, greens, cx, foot, w, h, n, size, band }: { flowers: Stem[]; greens: Stem[]; cx: number; foot: number; w: number; h: number; n: number; size: number; band: number }) {
  const legs = h - w / 2
  const along = (t: number) => { // t: 0 to 1 along the outline
    const arc = (Math.PI * w) / 2, all = legs * 2 + arc, d = t * all
    if (d < legs) return { x: cx - w / 2, y: foot - d, a: 180 }
    if (d < legs + arc) { const a = Math.PI + ((d - legs) / arc) * Math.PI; return { x: cx + (Math.cos(a) * w) / 2, y: foot - legs + (Math.sin(a) * w) / 2, a: (a * 180) / Math.PI } }
    return { x: cx + w / 2, y: foot - (all - d), a: 0 }
  }
  const spots = (count: number, wide: number, s: number, seed: number, leaf?: boolean): Spot[] => Array.from({ length: count }, (_, i) => {
    const p = along((i + 0.5) / count), off = (wobble(i + seed) - 0.5) * wide
    return { x: p.x + Math.cos((p.a * Math.PI) / 180) * off, y: p.y + Math.sin((p.a * Math.PI) / 180) * off, size: s * (0.8 + wobble(i * 3 + seed) * 0.5), ...(leaf && { angle: p.a + 90 + (wobble(i + seed) - 0.5) * 150 }) }
  })
  return <>{deal(greens, spots(Math.round(n * 0.8), band * 1.9, size * 1.35, 7, true))}{deal(flowers, spots(n, band, size, 21), 9)}</>
}

/** The floral piece a recipe makes, in the recipe's own colours. */
export const DesignArt = memo(function DesignArt({ look, stems, photo }: { look: DesignLook; stems: Stem[]; photo?: string }) {
  const id = useId()
  if (photo) return <img className="art photo" src={photo} alt="" />
  const { flowers, greens } = split(stems)
  const ribbon = stems.find(s => s.look === 'ribbon')?.hex ?? '#e9c9bf'
  const back = shade(flowers[0].hex, 0.1)
  let body: ReactNode
  if (look === 'bouquet') body = <>
    <g stroke="#55704c" strokeWidth="3.5" strokeLinecap="round"><path d="M84 116l-10 62M94 118l-3 66M106 118l3 66M116 116l10 62" /></g><path d="M80 126q20 8 40 0l-3 20q-17 6-34 0z" fill={ribbon} /><path d="M100 142l-16 44 9-3 9-38zM102 142l14 42 6-6-12-38z" fill={shade(ribbon, -0.14)} />
    {deal(greens, halo(100, 82, 58, 48, 15, 19))}{deal(flowers, dome(100, 80, 48, 42, 24, 13))}</>
  else if (look === 'boutonniere') body = <>
    <path d="M0 0h200v200H0z" fill="#2f3a44" /><path d="M0 0h70l60 200H0z" fill="#38454f" /><path d="M70 0l26 74-20 12 54 114" fill="none" stroke="#27313a" strokeWidth="4" />
    <path d="M118 112l-8 46" stroke="#6b8a5a" strokeWidth="5" /><path d="M108 130h16l-1 9h-16z" fill={ribbon} />{deal(greens, halo(116, 92, 26, 26, 6, 20, Math.PI * 0.95, Math.PI * 1.1))}{deal(flowers, [{ x: 132, y: 108, size: 11 }, { x: 100, y: 106, size: 11 }, { x: 116, y: 90, size: 23 }])}</>
  else if (look === 'low') body = <>
    <Cloth /><path d="M66 118h68c10 14 6 38-14 42h-40c-20-4-24-28-14-42z" fill="#d9e8e4" stroke="#a9c2bb" strokeWidth="2" /><path d="M66 134q34 9 68 0c1 12-4 22-14 24h-40c-10-2-15-12-14-24z" fill="#b9d3cb" />
    {deal(greens, halo(100, 104, 66, 34, 14, 18, Math.PI * 0.94, Math.PI * 1.12))}{deal(flowers, dome(100, 92, 56, 32, 24, 13))}</>
  else if (look === 'tall') body = <>
    <Cloth /><path d="M96 84h8l3 74h-14z" fill={GOLD} /><ellipse cx="100" cy="160" rx="22" ry="5" fill={shade(GOLD, -0.15)} />{[[62, 150], [138, 150], [150, 158]].map(([x, y]) => <g key={x} transform={`translate(${x} ${y}) scale(1.1)`}><Head look="candle" hex="#fff3d6" /></g>)}
    {deal(greens, halo(100, 62, 52, 42, 15, 19))}{deal(greens, halo(100, 88, 40, 26, 7, 19, 0.3, 2.5))}{deal(flowers, dome(100, 58, 44, 38, 24, 12.5))}</>
  else if (look === 'arch') body = <>
    <Floor /><path d="M46 176V88a54 54 0 0 1 108 0v88" fill="none" stroke={WHITE} strokeWidth="6" /><ArchFlowers flowers={flowers} greens={greens} cx={100} foot={174} w={108} h={142} n={44} size={10.5} band={20} /></>
  else if (look === 'aisle') body = <>
    <Floor /><g fill="none" stroke={GOLD} strokeWidth="5" strokeLinecap="round"><path d="M56 178V60q34-16 68 0v118M56 128h68M70 62v64M90 57v69M110 59v67" /></g><rect x="50" y="122" width="82" height="14" rx="5" fill={WHITE} /><path d="M58 104l-14 60 8-2 12-48z" fill={ribbon} />{deal(greens, halo(60, 84, 26, 28, 9, 17))}{deal(flowers, dome(60, 82, 22, 24, 11, 11.5))}</>
  else if (look === 'garland') body = <>
    <path d="M0 112h200v88H0z" fill="#f6eee0" /><path d="M0 112h200v10H0z" fill="#e9e0d2" />{[34, 100, 166].map(x => <g key={x} transform={`translate(${x} 82) scale(1.9)`}><Head look="candle" hex="#fff3d6" /></g>)}
    {deal(greens, Array.from({ length: 30 }, (_, i) => ({ x: 4 + i * 6.6, y: 110 + Math.sin(i) * 7, size: 17, angle: 90 + (wobble(i) - 0.5) * 100 })))}{deal(flowers, Array.from({ length: 13 }, (_, i) => ({ x: 12 + i * 14.6, y: 108 + (wobble(i) - 0.5) * 18, size: 11 })))}</>
  else if (look === 'cake') body = <>
    <Cloth /><g stroke="#eadfce" strokeWidth="1.5"><rect x="48" y="120" width="104" height="40" rx="4" fill={WHITE} /><rect x="64" y="80" width="72" height="42" rx="4" fill="#fffaf0" /><rect x="79" y="44" width="42" height="38" rx="4" fill={WHITE} /></g><path d="M48 152h104v8H48zM64 114h72v7H64z" fill={shade(flowers[0].hex, 0.4)} />
    {deal(greens, [{ x: 92, y: 34, size: 14, angle: -40 }, { x: 116, y: 36, size: 14, angle: 40 }, { x: 136, y: 92, size: 14, angle: 100 }, { x: 58, y: 130, size: 14, angle: -80 }, { x: 146, y: 132, size: 14, angle: 100 }])}{deal(flowers, [[94, 38], [110, 34], [104, 44], [118, 62], [126, 78], [134, 90], [122, 92], [66, 122], [56, 134], [70, 138], [142, 126], [150, 142], [138, 144]].map(([x, y]) => ({ x, y, size: 10.5 })))}</>
  else body = <>
    <Floor /><path d="M22 176V84a26 26 0 0 1 52 0v92zM126 176V84a26 26 0 0 1 52 0v92z" fill={shade(back, -0.12)} /><path d="M58 176V66a42 42 0 0 1 84 0v110z" fill={shade(back, 0.35)} /><path d="M66 146h68v24H66z" fill={WHITE} /><path d="M62 128q38-16 76 0v22H62z" fill="#f6efe2" /><path d="M58 138h12v32H58zM130 138h12v32h-12z" fill="#efe4d2" />
    <ArchFlowers flowers={flowers} greens={greens} cx={100} foot={92} w={92} h={70} n={26} size={9} band={15} />{deal(greens, [...halo(32, 158, 20, 22, 6, 15), ...halo(168, 158, 20, 22, 6, 15)])}{deal(flowers, [...dome(32, 158, 20, 20, 11, 10), ...dome(168, 158, 20, 20, 11, 10)])}</>
  return <svg className="art" viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop stopColor={shade(flowers[0].hex, 0.55)} /><stop offset="1" stopColor="#e4e7d8" /></linearGradient></defs><rect width="200" height="200" fill={`url(#${id}b)`} />{body}</svg>
})
const Cloth = () => <><path d="M0 156h200v44H0z" fill="#f6eee0" /><path d="M0 156h200v5H0z" fill="#ebe2d4" /></>
const Floor = () => <><path d="M0 172h200v28H0z" fill="#c9c4a5" /><path d="M78 172h44l22 28H56z" fill="#f6eee0" /></>

export const RentalArt = memo(function RentalArt({ look, photo }: { look: RentalLook; photo?: string }) {
  if (photo) return <img className="art photo" src={photo} alt="" />
  const line = { fill: 'none', stroke: GOLD, strokeWidth: 6, strokeLinecap: 'round' as const }
  return <svg className="art" viewBox="0 0 200 200" aria-hidden="true"><rect width="200" height="200" fill="#f1dcd3" /><path d="M0 168h200v32H0z" fill="#dfc0b4" />
    {look === 'chair' && <><path {...line} d="M66 180V44q34-20 68 0v136M66 118h68M82 46v70M100 41v75M118 46v70M74 150h52" /><path d="M58 112h84v16H58z" fill={WHITE} /></>}
    {look === 'frame' && <path d="M44 182V96a56 56 0 0 1 112 0v86M60 182V98a40 40 0 0 1 80 0v84M44 140h16M140 140h16M44 104h16M140 104h16M58 60l12 12M142 60l-12 12M100 40v18" fill="none" stroke={WHITE} strokeWidth="5" />}
    {look === 'stand' && <><path d="M94 44h12l4 132H90z" fill={GOLD} /><ellipse cx="100" cy="42" rx="40" ry="8" fill={shade(GOLD, 0.2)} /><ellipse cx="100" cy="178" rx="34" ry="8" fill={shade(GOLD, -0.2)} /></>}
    {look === 'lantern' && <><path d="M88 40a12 12 0 0 1 24 0" {...line} strokeWidth="4" /><path d="M66 66l34-24 34 24z" fill={GOLD} /><path d="M70 66h60v104H70z" fill="#fff4d2" stroke={GOLD} strokeWidth="6" /><path d="M100 66v104" stroke={GOLD} strokeWidth="3" opacity=".5" /><g transform="translate(100 144) scale(2.1)"><Head look="candle" hex="#fffaf0" /></g><path d="M62 170h76v10H62z" fill={shade(GOLD, -0.15)} /></>}
    {look === 'table' && <><path d="M36 82h128l10 98H26z" fill={WHITE} /><path d="M58 90l-8 90M84 92l-3 88M116 92l3 88M142 90l8 90" stroke="#e6dac8" strokeWidth="3" /><ellipse cx="100" cy="82" rx="66" ry="14" fill="#fff" stroke="#e6dac8" strokeWidth="2" /></>}
    {look === 'backdrop' && <><path d="M18 180V92a30 30 0 0 1 60 0v88z" fill="#c98d86" /><path d="M122 180V92a30 30 0 0 1 60 0v88z" fill="#c98d86" /><path d="M54 180V72a46 46 0 0 1 92 0v108z" fill="#a9615f" /></>}
  </svg>
})

/** The public site's opening picture: a garden ceremony at dusk, with the arch in the colours the visitor picks. */
export const Scene = memo(function Scene({ palette }: { palette: string[] }) {
  const id = useId()
  const looks: Bloom[] = ['rose', 'peony', 'rose', 'daisy', 'rose']
  const flowers = (palette.length ? palette : ['#f3bfb8']).map((hex, i): Stem => ({ look: looks[i % looks.length], hex, qty: i ? 2 : 3 }))
  const greens: Stem[] = [{ look: 'round', hex: '#6f967f', qty: 1 }, { look: 'frond', hex: '#5a7a4c', qty: 1 }]
  const row = (x: number, y: number, k: number) => <g key={`${x}${y}`} transform={`translate(${x} ${y}) scale(${k})`}><path d="M-9 0v-34q9-6 18 0V0M-9-15h18" fill="none" stroke="#f7efe0" strokeWidth="3" /><path d="M-11-18h22v5h-22z" fill="#fff" /></g>
  return <svg className="scene" viewBox="0 0 900 700" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#f0866a" /><stop offset=".55" stopColor="#f9c79a" /><stop offset="1" stopColor="#fbe8c8" /></linearGradient>
      <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#4c7a57" /><stop offset="1" stopColor="#1f4a3a" /></linearGradient></defs>
    <rect width="900" height="700" fill={`url(#${id}s)`} /><circle cx="450" cy="372" r="86" fill="#fff3d2" />
    <path d="M0 400q120-70 250-26t260-22t390 10v340H0z" fill="#a8a878" opacity=".75" /><path d="M0 446q160-60 330-20t330-14t240-8v300H0z" fill="#6f8f66" />
    {[[40, 1.2], [118, 0.9], [196, 0.7], [716, 0.75], [790, 1], [866, 1.25]].map(([x, k]) => <path key={x} transform={`translate(${x} 480) scale(${k})`} d="M0 0c-26-20-22-150 0-206c22 56 26 186 0 206z" fill="#2f5c45" />)}
    <path d="M0 482q240-34 450-16t450 6v230H0z" fill={`url(#${id}g)`} /><path d="M408 486h84l130 214H278z" fill="#fbf0dd" /><path d="M408 486h20l-70 214h-80zM492 486h-20l70 214h80z" fill="#efdcc0" />
    {[-1, 1].flatMap(s => [row(450 + s * 128, 552, 0.9), row(450 + s * 172, 556, 0.9), row(450 + s * 216, 560, 0.9), row(450 + s * 166, 612, 1.35), row(450 + s * 230, 618, 1.35), row(450 + s * 294, 624, 1.35), row(450 + s * 228, 696, 1.9), row(450 + s * 318, 702, 1.9)])}
    <path d="M330 500V290a120 120 0 0 1 240 0v210" fill="none" stroke="#fffaf0" strokeWidth="9" /><ArchFlowers flowers={flowers} greens={greens} cx={450} foot={500} w={240} h={330} n={84} size={18} band={40} />
    {[-1, 1].map(s => <g key={s}>{deal(greens, halo(450 + s * 122, 494, 46, 26, 9, 27))}{deal(flowers, dome(450 + s * 122, 490, 44, 26, 16, 18))}{deal(greens, halo(450 + s * 104, 566, 18, 14, 5, 15))}{deal(flowers, dome(450 + s * 104, 564, 15, 12, 6, 11))}{deal(greens, halo(450 + s * 146, 640, 26, 20, 6, 22))}{deal(flowers, dome(450 + s * 146, 638, 23, 17, 8, 16))}</g>)}
    <g fill="none" stroke="#5a4632" strokeWidth="2"><path d="M0 60q230 120 450 40t450-50" /></g>{Array.from({ length: 17 }, (_, i) => { const t = i / 16, x = 900 * t; const y = t < 0.5 ? 60 + 160 * t * 2 * (1 - t * 2) * 0.95 + 40 * t * 2 : 100 - 50 * (t - 0.5) * 2 - 110 * (t - 0.5) * 2 * (1 - (t - 0.5) * 2) * 0.4; return <g key={i}><circle cx={x} cy={y + 12} r="15" fill="#ffe9a8" opacity=".35" /><circle cx={x} cy={y + 12} r="6" fill="#fff6d6" /></g> })}
  </svg>
})
