import { useId } from 'react'
import { GLASS, PANELS, type Body, type Finish, type Part, type Pattern } from '../system/catalog'
import { sideShape, topShape } from './shape'

/** Lightens (t > 0) or darkens (t < 0) a #rrggbb colour. */
export function shade(hex: string, t: number) {
  return `#${[1, 3, 5].map(i => { const n = parseInt(hex.slice(i, i + 2), 16); return Math.round(t > 0 ? n + (255 - n) * t : n * (1 + t)).toString(16).padStart(2, '0') }).join('')}`
}
export interface Coat { color: string; finish: Finish; clear: boolean; parts: Part[]; pattern?: Pattern; accent?: string }
export interface Tint { vlt: number; parts: Part[] }
export interface CarLook { body: Body; paint: string; coats: Coat[]; tints: Tint[] }
/** How dark a tint looks from outside. */
export const tintDark = (vlt: number) => Math.min(0.95, Math.max(0, 1.02 - vlt / 82))

/** Light on the bodywork. Glossy films mirror the horizon; matte ones only turn from light to dark. */
function Light({ id, finish, h }: { id: string; finish: Finish; h: number }) {
  const s = (o: number, c: string, a: number) => <stop offset={o} stopColor={c} stopOpacity={a} />
  const g = {
    gloss: <>{s(0, '#fff', 0.55)}{s(0.3, '#fff', 0.18)}{s(0.42, '#fff', 0.42)}{s(0.47, '#fff', 0.03)}{s(0.5, '#000', 0.2)}{s(0.68, '#000', 0.05)}{s(1, '#000', 0.5)}</>,
    metallic: <>{s(0, '#fff', 0.7)}{s(0.34, '#fff', 0.16)}{s(0.45, '#fff', 0.5)}{s(0.53, '#fff', 0)}{s(0.6, '#000', 0.24)}{s(0.76, '#fff', 0.1)}{s(1, '#000', 0.55)}</>,
    satin: <>{s(0, '#fff', 0.42)}{s(0.45, '#fff', 0.16)}{s(0.62, '#000', 0.08)}{s(1, '#000', 0.42)}</>,
    matte: <>{s(0, '#fff', 0.2)}{s(0.5, '#fff', 0.02)}{s(1, '#000', 0.34)}</>,
    carbon: <>{s(0, '#fff', 0.4)}{s(0.36, '#fff', 0.05)}{s(0.45, '#fff', 0.22)}{s(0.5, '#000', 0.15)}{s(1, '#000', 0.5)}</>,
    chrome: <>{s(0, '#fff', 0.95)}{s(0.22, '#fff', 0.2)}{s(0.38, '#fff', 0.9)}{s(0.47, '#0b1a20', 0.75)}{s(0.55, '#0b1a20', 0.3)}{s(0.66, '#fff', 0.75)}{s(0.82, '#0b1a20', 0.35)}{s(1, '#0b1a20', 0.75)}</>,
  }[finish]
  return <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1={h} x2="0" y2={330}>{g}</linearGradient>
}

function Design({ pattern, color, view, mid, y, belt }: { pattern: Pattern; color: string; view: 'side' | 'top'; mid: number; y: number; belt: number }) {
  if (view === 'top') {
    if (pattern === 'stripes') return <path d={`M0 ${mid - 40}H1000V${mid - 12}H0ZM0 ${mid + 12}H1000V${mid + 40}H0Z`} fill={color} />
    if (pattern === 'twotone') return <path d={`M0 0H1000V${mid - 98}H0ZM0 ${mid + 98}H1000V${2 * mid}H0Z`} fill={color} />
    if (pattern === 'geo') return <path d={`M620 0L1000 0V${2 * mid}L760 ${2 * mid}L840 ${mid + 40}L700 ${mid}L800 ${mid - 60}ZM560 ${2 * mid}L640 ${mid + 70}L700 ${2 * mid}Z`} fill={color} />
    if (pattern === 'wave') return <path d={`M1000 0V${2 * mid}H640C760 ${mid + 90} 620 ${mid + 30} 740 ${mid - 20}S700 60 780 0Z`} fill={color} />
    return <path d={`M200 0H900V${mid - 118}H200ZM200 ${mid + 118}H900V${2 * mid}H200Z`} fill={color} />
  }
  const s = y - belt
  if (pattern === 'side') return <path d={`M60 ${belt + s * 0.72}L960 ${belt + s * 0.5}L960 ${belt + s * 0.62}L200 ${belt + s * 0.8}ZM330 ${belt + s * 0.83}L960 ${belt + s * 0.68}V${belt + s * 0.72}L380 ${belt + s * 0.86}Z`} fill={color} />
  if (pattern === 'twotone') return <path d={`M0 ${belt + s * 0.56}C260 ${belt + s * 0.4} 620 ${belt + s * 0.5} 1000 ${belt + s * 0.3}V400H0Z`} fill={color} />
  if (pattern === 'geo') return <><path d={`M1000 0L700 0L760 ${belt + 20}L560 ${belt + s * 0.4}L700 ${belt + s * 0.62}L600 400H1000Z`} fill={color} /><path d={`M520 ${belt + s * 0.5}L640 ${belt + s * 0.7}L470 ${belt + s * 0.9}ZM430 ${belt + s * 0.62}L500 ${belt + s * 0.76}L400 ${belt + s * 0.84}Z`} fill={color} opacity=".85" /></>
  if (pattern === 'wave') return <path d={`M80 400C260 ${belt + s * 0.9} 380 ${belt + s * 0.25} 560 ${belt + s * 0.55}S800 ${belt + s * 0.1} 1000 ${belt - 60}V400Z`} fill={color} />
  return null
}

export interface ArtProps {
  look: CarLook; view?: 'side' | 'top'; scene?: boolean
  /** Outlines the covered parts, which clear film needs to be seen at all. */
  mark?: boolean
  onPick?(p: Part): void; picked?: Part[]; label?: (p: Part) => string
}
/** The car with its films on, drawn part by part. */
export function CarArt({ look, view = 'side', scene, mark, onPick, picked, label }: ArtProps) {
  const id = useId().replace(/[^\w-]/g, '')
  const side = sideShape(look.body), top = topShape(look.body)
  const isSide = view === 'side'
  const { outline, parts, mirror } = isSide ? side : top
  const { belt, sill, roofA } = side.lines
  const d = (list: Part[]) => list.filter(p => p !== 'mirrors').map(p => parts[p] ?? '').join('')
  const finishes = [...new Set([...look.coats.map(c => c.finish), 'gloss' as Finish])]
  const own = PANELS.filter(p => !look.coats.some(c => c.parts.includes(p)))
  const lightTop = isSide ? roofA[1] - 20 : -120
  const mirrorCoat = look.coats.findLast(c => c.parts.includes('mirrors') && !(c.clear && c.finish === 'gloss')) ?? look.coats.find(c => c.parts.includes('mirrors'))
  // Clear film shows whatever is under it: the colour wrap if there is one, else the paint.
  const colour = (p: Part) => look.coats.find(c => !c.clear && c.parts.includes(p))
  const layers = look.coats.flatMap((c, i) => {
    if (!c.clear) return [{ ...c, key: `c${i}` }]
    const under = [...new Set(c.parts.map(colour))].filter(u => !u || c.finish !== 'gloss')
    return under.map((u, n) => ({ ...c, key: `c${i}-${n}`, color: u?.color ?? look.paint, pattern: u?.pattern, accent: u?.accent, parts: c.parts.filter(p => colour(p) === u) }))
  })
  const layer = (key: string, color: string, finish: Finish, list: Part[], more?: { pattern?: Pattern; accent?: string }) => {
    const path = d(list)
    return path && <g key={key} clipPath={`url(#${id}-${key})`}><rect width="1000" height="420" y="-10" fill={color} />
      {more?.pattern && <Design pattern={more.pattern} color={more.accent ?? '#fff'} view={view} mid={top.mid} y={sill} belt={belt} />}
      {finish === 'carbon' && <rect width="1000" height="420" y="-10" fill={`url(#${id}weave)`} />}{finish === 'metallic' && <rect width="1000" height="420" y="-10" fill={`url(#${id}flake)`} />}
      <rect width="1000" height="420" y="-10" fill={`url(#${id}${finish})`} /></g>
  }
  const stripeTop = isSide && look.coats.map((c, i) => c.pattern === 'stripes' && <g key={i} clipPath={`url(#${id}-c${i})`}><g clipPath={`url(#${id}ridge)`}><path d={outline} fill="none" stroke={c.accent} strokeWidth="13" /></g></g>)
  const lit = (p: Part) => picked?.includes(p)
  const all: Part[] = [...PANELS, ...GLASS]
  return <svg className="art" viewBox={isSide ? (scene ? '-40 -20 1080 460' : '30 20 940 380') : (scene ? '-40 -80 1080 500' : '20 0 960 340')} role={onPick ? 'group' : 'img'} aria-hidden={onPick ? undefined : true}>
    <defs>
      {finishes.map(f => <Light key={f} id={id + f} finish={f} h={lightTop} />)}
      <pattern id={`${id}weave`} width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 0h6v6H0zM6 6h6v6H6z" fill="#fff" opacity=".13" /><path d="M6 0h6v6H6zM0 6h6v6H0z" fill="#000" opacity=".3" /></pattern>
      <pattern id={`${id}flake`} width="23" height="19" patternUnits="userSpaceOnUse"><path d="M2 3h1.500v1.500H2zM9 11h1.200v1.200H9zM16 5h1.600v1.600H16zM20 15h1.200v1.200H20zM5 16h1.200v1.200H5zM13 17h1v1h-1z" fill="#fff" opacity=".4" /></pattern>
      <linearGradient id={`${id}glass`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#e4f1f4" /><stop offset="1" stopColor="#9fbcc4" /></linearGradient>
      <clipPath id={`${id}body`}><path d={outline} /></clipPath>
      <clipPath id={`${id}ridge`}><path d={`M0 -20H1000V${belt + 30}H0Z`} /></clipPath>
      <clipPath id={`${id}-own`}><path d={d(own)} /></clipPath>
      {layers.map(c => <clipPath key={c.key} id={`${id}-${c.key}`}><path d={d(c.parts)} /></clipPath>)}
    </defs>
    {scene && isSide && <g><path d="M-40 344H1040V440H-40Z" fill="#0b4a53" /><path d="M-40 344H1040V347H-40Z" fill="#fff" opacity=".25" /><path d="M120 -20H330L250 344H-40V240ZM480 -20H560L500 344H400ZM720 -20H1040V200L960 344H620Z" fill="#fff" opacity=".07" /></g>}
    {isSide ? <ellipse cx="500" cy={side.axle + side.r - 4} rx="465" ry="15" fill="#00171b" opacity={scene ? 0.55 : 0.22} /> : <rect x={top.lines.nose - 4} y={top.mid - top.w + 14} width={top.lines.tail - top.lines.nose + 14} height={top.w * 2 + 6} rx="60" fill="#00171b" opacity={scene ? 0.4 : 0.16} />}
    {!isSide && top.lines.wheels.flatMap(x => [-1, 1].map(s => <rect key={`${x}${s}`} x={x - 50} y={top.mid + s * (top.w - 4) - 9} width="100" height="18" rx="6" fill="#14181a" />))}
    <g clipPath={`url(#${id}body)`}>
      <path d={outline} fill={look.paint} /><path d={outline} fill={`url(#${id}gloss)`} />
      {layer('own', look.paint, 'gloss', own)}
      {layers.map(c => layer(c.key, c.color, c.finish, c.parts, c))}
      {stripeTop}
      {isSide && <><path d={side.crease} fill="none" stroke="#fff" strokeWidth="2.5" opacity=".35" /><path d={side.crease} fill="none" stroke="#000" strokeWidth="5" opacity=".13" transform="translate(0 5)" />
        <path d={`M0 ${sill - 1}H1000V420H0Z`} fill="#14181a" opacity=".55" />
        {side.wheels.map(x => <circle key={x} cx={x} cy={side.axle} r={side.r + 9} fill="#0b0e0f" />)}</>}
      {isSide && <path d={side.seams} fill="none" stroke="#000" strokeWidth="2" opacity=".45" strokeLinejoin="round" />}
      {!isSide && <path d={PANELS.map(p => parts[p] ?? '').join('')} fill="none" stroke="#000" strokeWidth="2" opacity=".35" />}
      {!isSide && top.bed && <path d={top.bed} fill="#1b2022" />}
      {isSide && <path d={side.frame} fill="#101516" />}
      {GLASS.map(g => { const tint = look.tints.find(t => t.parts.includes(g)); return <g key={g}><path d={parts[g]} fill={`url(#${id}glass)`} /><path d={parts[g]} fill="#1d2a2e" opacity=".28" />{tint && <path d={parts[g]} fill="#070a0b" opacity={tintDark(tint.vlt)} />}</g> })}
      {isSide && <path d={`M${side.lines.roofA[0] - 60} 0l70 0l-90 ${belt}l-70 0ZM${side.lines.doors[1] + 70} 0l34 0l-90 ${belt}l-34 0Z`} fill="#fff" opacity=".12" clipPath={`url(#${id}panes)`} />}
      {isSide && <><path d={side.head} fill="#eef7f8" stroke="#0b0e0f" strokeWidth="2.5" /><path d={side.head} fill="#7fa8b1" opacity=".35" transform="translate(6 5) scale(.99)" /><path d={side.tail} fill="#c3202c" stroke="#5e0b12" strokeWidth="2" /></>}
      {isSide && side.bed && <path d={side.bed} stroke="#14181a" strokeWidth="7" />}
    </g>
    {isSide && <clipPath id={`${id}panes`}><path d={(parts.glassFront ?? '') + (parts.glassRear ?? '')} /></clipPath>}
    <path d={outline} fill="none" stroke="#071315" strokeWidth="2.5" opacity=".5" />
    <g><path d={mirror} fill={colour('mirrors')?.color ?? look.paint} /><path d={mirror} fill={`url(#${id}${mirrorCoat?.finish ?? 'gloss'})`} stroke="#071315" strokeWidth="2" strokeOpacity=".5" /></g>
    {isSide && side.handles.map(([x, y]) => <rect key={x} x={x} y={y} width="34" height="7" rx="3.5" fill="#0b0e0f" opacity=".55" />)}
    {isSide && side.wheels.map(x => <g key={x} transform={`translate(${x} ${side.axle})`}><circle r={side.r} fill="#17191b" /><circle r={side.r * 0.74} fill="#5f6a6e" /><circle r={side.r * 0.69} fill="#24292b" />
      {Array.from({ length: 5 }, (_, i) => <path key={i} transform={`rotate(${i * 72 - 90})`} d={`M${side.r * 0.1} ${-side.r * 0.13}L${side.r * 0.69} ${-side.r * 0.2}Q${side.r * 0.72} 0 ${side.r * 0.69} ${side.r * 0.2}L${side.r * 0.1} ${side.r * 0.13}Z`} fill="#c9d2d4" stroke="#7d898c" strokeWidth="1.5" />)}
      <circle r={side.r * 0.17} fill="#8d999c" /><circle r={side.r * 0.09} fill="#30373a" /></g>)}
    {mark && look.coats.map((c, i) => <g key={i} clipPath={`url(#${id}body)`}><path d={d(c.parts)} fill="none" stroke="var(--accent, #ff6a3d)" strokeWidth="5" strokeDasharray="12 8" /></g>)}
    {onPick && <g clipPath={`url(#${id}hit)`} className="hit"><clipPath id={`${id}hit`}><path d={outline + mirror} /></clipPath>
      {all.filter(p => p === 'mirrors' ? mirror : parts[p]).map(p => <path key={p} d={p === 'mirrors' ? mirror : parts[p]} className={lit(p) ? 'on' : ''} role="button" tabIndex={0} aria-pressed={!!lit(p)} aria-label={label?.(p)} onClick={() => onPick(p)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(p) } }}><title>{label?.(p)}</title></path>)}</g>}
  </svg>
}
