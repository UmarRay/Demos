import type { Text } from '@sys/core'
import { useApp } from '@sys/ui'
import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

/** Arabic counts: one and two are a word of their own, 3 to 10 take the plural, above that the singular again. */
const counted = (n: number, one: string, two: string, few: string) => n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${one}`
export const yearsAr = (n: number) => counted(n, 'سنة', 'سنتين', 'سنين')
export const monthsAr = (n: number) => counted(n, 'شهر', 'شهرين', 'شهور')

export interface Part { key: string; label: Text; /** 1 to 6: the --part colours in style.css. */ color: number }
export interface StackRow { id: string; label: ReactNode; name: string; values: Record<string, number>; total: number; extra?: ReactNode }

export const Legend = ({ items }: { items: { key: string; label: string; className: string }[] }) =>
  <ul className="legend">{items.map(i => <li key={i.key}><i className={i.className} />{i.label}</li>)}</ul>

/** One bar per loan option, split into what the money goes to. All bars share one scale. */
export function Stack({ rows, parts, money, label }: { rows: StackRow[]; parts: Part[]; money(n: number): string; label: string }) {
  const { tx } = useApp()
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const top = Math.max(1, ...rows.map(r => r.total))
  const used = parts.filter(p => rows.some(r => r.values[p.key] > 0))
  const show = (e: PointerEvent, text: string) => { const b = box.current!.getBoundingClientRect(); setTip({ x: Math.min(Math.max(e.clientX - b.left, 90), b.width - 90), y: e.clientY - b.top, text }) }
  return <div className="stackchart" ref={box} role="group" aria-label={label}>
    <Legend items={used.map(p => ({ key: p.key, label: tx(p.label), className: `part${p.color}` }))} />
    {rows.map(r => <div key={r.id} className="stackrow"><div className="stackhead"><span>{r.label}</span><strong>{money(r.total)}</strong></div>
      <div className="stackbar" onPointerLeave={() => setTip(null)} role="img" aria-label={`${r.name}: ${used.filter(p => r.values[p.key] > 0).map(p => `${tx(p.label)} ${money(r.values[p.key])}`).join(', ')}`}>
        {used.filter(p => r.values[p.key] > 0).map(p => <i key={p.key} className={`part${p.color}`} style={{ width: `${(r.values[p.key] / top) * 100}%` }} onPointerMove={e => show(e, `${tx(p.label)}: ${money(r.values[p.key])}`)} />)}
      </div>{r.extra && <small>{r.extra}</small>}</div>)}
    {tip && <span className="tip" style={{ left: tip.x, top: tip.y }}>{tip.text}</span>}
  </div>
}

export interface Series { id: string; name: string; className: string; dashed?: boolean; /** One value per year, starting with year 0. */ values: number[] }
const H = 260, PAD = { top: 12, bottom: 28, axis: 58, end: 14 }
const niceStep = (max: number) => { const raw = max / 4, p = 10 ** Math.floor(Math.log10(raw || 1)); return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw)! }

/** Lines over the years. In Arabic time runs from right to left, like the text around it. */
export function Lines({ series, year, onYear, money, short, label }: { series: Series[]; year: number; onYear?(y: number): void; money(n: number): string; short(n: number): string; label: string }) {
  const { t, lang } = useApp()
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(600)
  const [hover, setHover] = useState<number | null>(null)
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width))); o.observe(box.current!); return () => o.disconnect() }, [])
  const rtl = lang === 'ar'
  const last = Math.max(1, ...series.map(s => s.values.length - 1))
  const all = series.flatMap(s => s.values), high = Math.max(1, ...all), low = Math.min(0, ...all), step = niceStep(high - low)
  const topTick = Math.ceil(high / step) * step, lowTick = Math.floor(low / step) * step
  const x = (y: number) => { const p = PAD.axis + (y / last) * (w - PAD.axis - PAD.end); return rtl ? w - p : p }
  const y = (v: number) => PAD.top + ((topTick - v) / (topTick - lowTick)) * (H - PAD.top - PAD.bottom)
  const ticks = Array.from({ length: Math.round((topTick - lowTick) / step) + 1 }, (_, i) => lowTick + i * step)
  const every = last <= 10 ? 2 : last <= 20 ? 5 : 10
  const at = Math.min(hover ?? year, last)
  const find = (e: PointerEvent) => { const b = box.current!.getBoundingClientRect(), p = rtl ? b.right - e.clientX : e.clientX - b.left; return Math.min(last, Math.max(0, Math.round(((p - PAD.axis) / (w - PAD.axis - PAD.end)) * last))) }
  return <div className="lines">
    <p className="readout"><b>{at === 0 ? t('أول يوم', 'Day one') : t(`بعد ${yearsAr(at)}`, `After ${at} ${at === 1 ? 'year' : 'years'}`)}</b>{series.map(s => <span key={s.id}><i className={`key ${s.className} ${s.dashed ? 'dashed' : ''}`} />{s.name} <strong>{money(s.values[Math.min(at, s.values.length - 1)])}</strong></span>)}</p>
    <div ref={box}><svg width={w} height={H} role="img" aria-label={label} onPointerMove={e => setHover(find(e))} onPointerLeave={() => setHover(null)} onClick={e => { const v = find(e as unknown as PointerEvent); if (v > 0) onYear?.(v) }}>
      {ticks.map(v => <g key={v}><line className={v === 0 ? 'zero' : 'gridline'} x1={x(0)} x2={x(last)} y1={y(v)} y2={y(v)} />
        <text x={rtl ? w - PAD.axis + 14 : PAD.axis - 14} y={y(v) + 4} direction="ltr" textAnchor={rtl ? 'start' : 'end'}>{short(v)}</text></g>)}
      {Array.from({ length: Math.floor(last / every) + 1 }, (_, i) => i * every).map(v => <text key={v} x={x(v)} y={H - 8} direction="ltr" textAnchor="middle">{v}</text>)}
      <line className="cross" x1={x(at)} x2={x(at)} y1={PAD.top} y2={H - PAD.bottom} />
      {series.map(s => <polyline key={s.id} className={`${s.className} ${s.dashed ? 'dashed' : ''}`} points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />)}
      {series.map(s => <circle key={s.id} className={s.className} r="5" cx={x(Math.min(at, s.values.length - 1))} cy={y(s.values[Math.min(at, s.values.length - 1)])} />)}
    </svg></div>
  </div>
}
