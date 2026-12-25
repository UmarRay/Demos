import { useApi, useApp, useLoad } from '@sys/ui'
import { memo } from 'react'
import type { CounterMethods } from '../system'
import type { Catalog, Color, Fixture, Material } from '../system/catalog'
import { toSlab, type Plan } from '../system/engine'
import type { Piece } from '../system/input'
import { cutBox, inverse, outlinePath, pathOf, type Box, type Mat } from '../system/shape'

export const css = (m: Mat) => `matrix(${m.map(n => Number(n.toFixed(4))).join(' ')})`
/** Pictures on one screen share one request. */
const cache = new Map<string, { at: number; data: Promise<unknown> }>()
export const forgetCatalog = () => cache.clear()
export function shared<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < 30_000) return hit.data as Promise<T>
  const data = load()
  cache.set(key, { at: Date.now(), data })
  data.catch(() => cache.delete(key))
  return data
}
/** The staff catalog, or with a slug what the public site offers, or only what its pictures need. */
export function useCatalog(slug?: string, looks?: boolean) {
  const api = useApi<CounterMethods>()
  const { me } = useApp()
  const key = slug ? `${looks ? 'looks' : 'site'} ${slug}` : `user ${me.user?.id}`
  return useLoad<Catalog>(() => shared(key, () => slug ? api(looks ? 'site.looks' : 'site.catalog', { slug }) : api('catalog.get', {})), [key])
}
export function usePhoto(m: Material | undefined, c: Color | undefined, slug?: string) {
  const api = useApi<CounterMethods>()
  const ask = m && c?.photo ? { materialId: m.id, colorId: c.id } : null
  const key = ask ? `photo ${slug ?? ''} ${ask.materialId} ${ask.colorId}` : ''
  return useLoad<string | null>(() => ask ? shared(key, () => slug ? api('site.photo', { slug, ...ask }) : api('photos.get', ask)) : Promise.resolve(null), [key]).data ?? null
}

/** The same numbers every time for one stone, so its veins never move. */
function dice(seed: string) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296 }
}
const mix = (a: string, b: string, t: number) => `#${[1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')}`
/** Lightens (t > 0) or darkens (t < 0) a #rrggbb colour. */
export const shade = (hex: string, t: number) => mix(hex, t > 0 ? '#ffffff' : '#000000', Math.min(1, Math.abs(t)))

function vein(roll: () => number, w: number, h: number, wild: number) {
  let x = -100, y = h * (roll() * 1.5 - 0.35)
  const lean = 0.18 + roll() * 0.35
  let d = `M${Math.round(x)} ${Math.round(y)}`
  while (x < w + 100) {
    const dx = 130 + roll() * 260, dy = dx * lean + (roll() - 0.5) * wild
    d += `q${Math.round(dx * 0.5)} ${Math.round((roll() - 0.5) * wild)} ${Math.round(dx)} ${Math.round(dy)}`
    x += dx; y += dy
  }
  return d
}
/** A whole slab in millimetres: the real photo when there is one, or stone drawn from its two colours. */
export const Slab = memo(function Slab({ color, w, h, photo }: { color: Color; w: number; h: number; photo?: string | null }) {
  if (photo) return <image href={photo} width={w} height={h} preserveAspectRatio="none" />
  const { base, vein: v } = color
  const roll = dice(color.id + base)
  if (color.look === 'plain') return <rect width={w} height={h} fill={base} />
  if (color.look === 'speckled') {
    const tones = [v, mix(base, v, 0.5), shade(base, 0.3), shade(base, -0.25)], cell = 420, id = `sp${color.id}${base.slice(1)}${v.slice(1)}`
    const spots = Array.from({ length: 150 }, () => ({ x: roll() * cell, y: roll() * cell, r: 4 + roll() ** 3 * 26, tone: tones[Math.floor(roll() * 4)], o: 0.35 + roll() * 0.5, k: 0.5 + roll() * 0.8 }))
    return <><defs><pattern id={id} width={cell} height={cell} patternUnits="userSpaceOnUse"><rect width={cell} height={cell} fill={base} />
      {spots.map((s, i) => <ellipse key={i} cx={s.x} cy={s.y} rx={s.r} ry={s.r * s.k} fill={s.tone} opacity={s.o} />)}</pattern></defs><rect width={w} height={h} fill={`url(#${id})`} /></>
  }
  if (color.look === 'cloudy') return <svg width={w} height={h}><rect width={w} height={h} fill={base} />
    {Array.from({ length: 26 }, (_, i) => <ellipse key={i} cx={roll() * w} cy={roll() * h} rx={180 + roll() * 520} ry={50 + roll() * 150} fill={i % 3 ? v : shade(base, 0.35)} opacity={0.08 + roll() * 0.12} transform={`rotate(${-12 + roll() * 24} ${w / 2} ${h / 2})`} />)}</svg>
  return <svg width={w} height={h}><rect width={w} height={h} fill={base} /><g fill="none" stroke={v} strokeLinecap="round">
    {Array.from({ length: 5 }, (_, i) => <path key={`w${i}`} d={vein(roll, w, h, 240)} strokeWidth={60 + roll() * 110} opacity={0.1 + roll() * 0.08} />)}
    {Array.from({ length: 9 }, (_, i) => <path key={i} d={vein(roll, w, h, 200)} strokeWidth={5 + roll() ** 2 * 26} opacity={0.35 + roll() * 0.45} />)}
    {Array.from({ length: 12 }, (_, i) => <path key={`t${i}`} d={vein(roll, w, h, 320)} strokeWidth={2 + roll() * 4} opacity={0.3 + roll() * 0.3} />)}
  </g></svg>
})
/** A flat sample of a stone, for lists and choosers. */
export function Swatch({ m, c, slug }: { m: Material; c: Color; slug?: string }) {
  const photo = usePhoto(m, c, slug)
  return <svg className="swatch" viewBox="0 0 900 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><Slab color={c} w={photo ? 900 : 1800} h={photo ? 600 : 1200} photo={photo} /></svg>
}

export function Opening({ kind, box }: { kind: Fixture['kind']; box: Box & { sideways: boolean } }) {
  const { x, y, w, h } = box, cx = x + w / 2, cy = y + h / 2
  if (kind === 'tap') return <><circle cx={cx} cy={cy} r={Math.max(w, 30)} fill="#c9ced0" stroke="#5c6669" strokeWidth="6" /><circle cx={cx} cy={cy} r="12" fill="#4b5457" /></>
  if (kind === 'socket') return <rect x={x} y={y} width={w} height={h} rx="8" fill="#dfe3e4" stroke="#5c6669" strokeWidth="6" />
  if (kind === 'hob') {
    const r = Math.min(w, h) * 0.17
    return <><rect x={x} y={y} width={w} height={h} rx="14" fill="#17191b" stroke="#3b4043" strokeWidth="8" />
      {[[0.28, 0.3], [0.72, 0.3], [0.28, 0.72], [0.72, 0.72]].map(([u, v], i) => <circle key={i} cx={x + w * u} cy={y + h * v} r={r * (i % 3 ? 0.8 : 1)} fill="none" stroke="#6d767a" strokeWidth="7" />)}</>
  }
  const two = Math.max(w, h) > 700, half = (n: number) => n / 2 - 12
  const bowls = !two ? [[x, y, w, h]] : box.sideways ? [[x, y, w, half(h)], [x, cy + 12, w, half(h)]] : [[x, y, half(w), h], [cx + 12, y, half(w), h]]
  return <>{bowls.map(([bx, by, bw, bh], i) => <g key={i}><rect x={bx} y={by} width={bw} height={bh} rx="40" fill="#9aa4a7" stroke="#59646a" strokeWidth="8" />
    <rect x={bx + 28} y={by + 28} width={Math.max(0, bw - 56)} height={Math.max(0, bh - 56)} rx="30" fill="#b9c1c3" /><circle cx={bx + bw / 2} cy={by + bh / 2} r="26" fill="#59646a" /></g>)}</>
}

const rectPath = (b: Box) => pathOf([{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }])
/**
 * The top of a piece in its own millimetres, showing the stretch of slab each part is cut from,
 * its seams and its openings. uid is the id of a group in <defs> that holds the slab.
 */
export function PieceTop({ p, n, plan, uid, fixtures, fallback, run }: { p: Piece; n: number; plan: Plan; uid: string; fixtures: Fixture[]; fallback: string; run?: number }) {
  const parts = plan.parts.filter(x => x.piece === n && x.kind === 'top' && (run === undefined || x.run === run))
  const id = `${uid}-${p.id}-${run ?? 'all'}`, shape = outlinePath(p)
  return <>
    <defs><clipPath id={`${id}o`}><path d={shape} /></clipPath>{parts.map((x, k) => <clipPath key={k} id={`${id}p${k}`}><path d={x.shape!.map(rectPath).join('')} /></clipPath>)}</defs>
    <g clipPath={`url(#${id}o)`}>
      {parts.map((x, k) => {
        const m = toSlab(p, x, plan.placed.find(q => q.key === x.key))
        return <g key={k} clipPath={`url(#${id}p${k})`}>{m ? <use href={`#${uid}`} transform={css(inverse(m))} /> : <path d={shape} fill={fallback} />}</g>
      })}
      {parts.map((x, k) => { const b = x.shape![0]; return x.start === 0 && x.run === 0 ? null : <path key={k} className="seam" d={x.run === 0 ? `M${b.x} ${b.y}v${b.h}` : `M${b.x} ${b.y}h${b.w}`} /> })}
    </g>
    {p.cuts.map(c => {
      const f = fixtures.find(x => x.id === c.fixtureId), box = f && cutBox(p, c, f)
      return f && box && (run === undefined || Math.max(0, box.run) === run) ? <Opening key={c.id} kind={f.kind} box={box} /> : null
    })}
  </>
}
