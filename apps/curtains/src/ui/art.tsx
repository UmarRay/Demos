import { useId } from 'react'
import type { Look } from '../system/catalog'

/** Lightens (t > 0) or darkens (t < 0) a #rrggbb colour. */
function shade(hex: string, t: number) {
  return `#${[1, 3, 5].map(i => { const n = parseInt(hex.slice(i, i + 2), 16); return Math.round(t > 0 ? n + (255 - n) * t : n * (1 + t)).toString(16).padStart(2, '0') }).join('')}`
}
/** A window with the chosen covering, in the proportions that were typed. open: 0 closed, 1 open. */
export function WindowArt({ look, color, width, height, open = 0.35, room }: { look: Look; color: string; width: number; height: number; open?: number; room?: boolean }) {
  const id = useId()
  const W = room ? 640 : 200, H = room ? 480 : 200
  const maxW = W * (room ? 0.62 : 0.78), maxH = H * (room ? 0.72 : 0.78)
  const k = Math.min(maxW / Math.max(width, 1), maxH / Math.max(height, 1))
  const w = Math.max(width * k, 24), h = Math.max(height * k, 24)
  const x = (W - w) / 2, y = room ? H * 0.8 - h : (H - h) / 2
  const dark = shade(color, -0.35), light = shade(color, 0.25)
  const hung = look === 'curtain' || look === 'sheer'
  const drop = h * (1 - open * 0.75)
  const pane = room ? 5 : 3
  const rows = (step: number) => Array.from({ length: Math.ceil(drop / step) }, (_, i) => i)
  const side = (flip: boolean) => {
    const full = w / 2 + 8, now = full * (1 - open * 0.62), folds = 9
    return <g transform={flip ? `translate(${2 * x + w},0) scale(-1,1)` : undefined} opacity={look === 'sheer' ? 0.72 : 1}>
      <path fill={`url(#${id}f)`} d={`M${x - 8} ${y - 8}h${now}q${-now * 0.05} ${h * 0.5} 0 ${h + (room ? 34 : 14)}${Array.from({ length: folds }, () => `q${-now / folds / 2} 5 ${-now / folds} 0`).join('')}z`} />
      {Array.from({ length: folds - 1 }, (_, i) => <path key={i} d={`M${x - 8 + ((i + 1) * now) / folds} ${y - 6}v${h + (room ? 30 : 12)}`} stroke={i % 2 ? light : dark} strokeWidth={room ? 3 : 1.5} opacity=".5" />)}
    </g>
  }
  return <svg className="art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={room ? 'xMidYMax meet' : undefined} role="img" aria-hidden="true">
    <defs><linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#8cc3e6" /><stop offset="1" stopColor="#f8e3c4" /></linearGradient>
      <linearGradient id={`${id}f`} x1="0" x2="1"><stop stopColor={dark} /><stop offset=".25" stopColor={color} /><stop offset=".5" stopColor={light} /><stop offset=".75" stopColor={color} /><stop offset="1" stopColor={dark} /></linearGradient>
      <clipPath id={`${id}c`}><rect x={x} y={y} width={w} height={h} /></clipPath></defs>
    <rect width={W} height={H} fill="#e9d3d6" />
    {room && <><rect y={H * 0.86} width={W} height={H * 0.14} fill="#a8725a" /><rect y={H * 0.84} width={W} height={H * 0.025} fill="#fbf3f2" /></>}
    <rect x={x - pane * 2} y={y - pane * 2} width={w + pane * 4} height={h + pane * 4} fill="#cfb4b8" transform={`translate(${pane} ${pane})`} />
    <rect x={x - pane * 2} y={y - pane * 2} width={w + pane * 4} height={h + pane * 4} fill="#fff" />
    <g clipPath={`url(#${id}c)`}><rect x={x} y={y} width={w} height={h} fill={`url(#${id}s)`} />
      <ellipse cx={x + w * 0.2} cy={y + h} rx={w * 0.55} ry={h * 0.26} fill="#7fa06a" /><ellipse cx={x + w * 0.85} cy={y + h * 1.03} rx={w * 0.5} ry={h * 0.2} fill="#58794b" />
      <path d={`M${x + w / 2} ${y}v${h}M${x} ${y + h * 0.42}h${w}`} stroke="#fff" strokeWidth={pane * 1.6} />
      {look === 'roller' && <><rect x={x} y={y} width={w} height={drop} fill={color} /><rect x={x} y={y + drop - pane * 2} width={w} height={pane * 2} fill={dark} /></>}
      {look === 'zebra' && rows(h / 9).map(i => <rect key={i} x={x} y={y + (i * h) / 9} width={w} height={h / 18} fill={color} />)}{look === 'zebra' && <><rect x={x} y={y} width={w} height={drop} fill={color} opacity=".35" /><rect x={x} y={y + drop - pane} width={w} height={pane * 2} fill={dark} /></>}
      {look === 'roman' && rows(h / 6).map(i => <g key={i}><rect x={x} y={y + (i * h) / 6} width={w} height={h / 6} fill={color} /><rect x={x} y={y + ((i + 1) * h) / 6 - pane * 2} width={w} height={pane * 2} fill={dark} opacity=".55" /><rect x={x} y={y + (i * h) / 6} width={w} height={pane} fill={light} opacity=".6" /></g>)}
      {look === 'venetian' && Array.from({ length: 16 }, (_, i) => <rect key={i} x={x} y={y + (i * h) / 16} width={w} height={(h / 16) * (1 - open * 0.75)} fill={i % 2 ? color : light} />)}{look === 'venetian' && <path d={`M${x + w * 0.2} ${y}v${h}M${x + w * 0.8} ${y}v${h}`} stroke={dark} strokeWidth={pane / 2} />}
    </g>
    {hung ? <>{side(false)}{side(true)}<rect x={x - 22} y={y - 14} width={w + 44} height={room ? 9 : 6} rx="3" fill="#7d5a3c" /></> : <rect x={x - 3} y={y - pane * 2} width={w + 6} height={pane * 3} rx="2" fill={dark} />}
    {room && <g><path d={`M${W * 0.875} ${H * 0.9}l-8-52h48l-8 52z`} fill="#c98b2b" /><path d={`M${W * 0.9} ${H * 0.79}c-46-34-34-78-22-96 12 26 20 52 22 96c4-60 24-92 46-104c4 44-12 82-46 104z`} fill="#4d7048" /></g>}
  </svg>
}
