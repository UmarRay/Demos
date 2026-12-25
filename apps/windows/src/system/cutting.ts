import type { Line, Text } from '@sys/core'
import type { Make, Piece, WindowCalc } from './catalog'

export interface Job { lineId: string; label: string; qty: number; make: Make }
export interface CutPiece extends Piece { unit: string }
export interface StockBar { pieces: CutPiece[]; left: number }
export interface BarPlan { code: string; name: Text; color: string; colorName: Text; bar: number; saw: number; bars: StockBar[]; used: number; waste: number }

/** Every piece of an order, once per unit made. */
export const piecesOf = (jobs: Job[]): CutPiece[] => jobs.flatMap(j => Array.from({ length: j.qty }, (_, n) => j.make.pieces.map(p => ({ ...p, unit: j.qty > 1 ? `${j.label}-${n + 1}` : j.label }))).flat())

/**
 * Places pieces on stock bars, longest first, each on the bar where it leaves the least.
 * Every cut loses one saw width. A piece longer than a bar gets its own bar and is
 * reported by a negative rest, because it has to be joined or ordered to length.
 */
export function planBars(pieces: CutPiece[]): BarPlan[] {
  const groups = Map.groupBy(pieces, p => `${p.code}|${p.color}`)
  return [...groups.values()].map(list => {
    const { code, name, color, colorName, bar, saw } = list[0]
    const bars: StockBar[] = []
    for (const p of [...list].sort((a, b) => b.len - a.len)) {
      const need = p.len + saw
      let best: StockBar | undefined
      for (const b of bars) if (b.left >= need && (!best || b.left < best.left)) best = b
      if (!best) bars.push((best = { pieces: [], left: bar }))
      best.pieces.push(p); best.left -= p.len === bar ? p.len : need
    }
    const used = list.reduce((n, p) => n + p.len, 0)
    return { code, name, color, colorName, bar, saw, bars, used, waste: Math.round((1 - used / (bars.length * bar)) * 1000) / 10 }
  }).sort((a, b) => a.code.localeCompare(b.code))
}

export interface Need { code: string; color: string; name: Text; unit: 'bar' | 'pc'; need: number }
/** What an order takes from the store: whole bars and hardware kits. Glass is ordered to size. */
export function needs(jobs: Job[]): Need[] {
  const kits = new Map<string, Need>()
  for (const j of jobs) for (const k of j.make.kits) {
    const n = kits.get(k.code) ?? { code: k.code, color: '', name: k.name, unit: 'pc' as const, need: 0 }
    n.need += k.qty * j.qty; kits.set(k.code, n)
  }
  const named = (p: BarPlan): Text => ({ ar: [p.name.ar, p.colorName.ar].filter(Boolean).join('، '), en: [p.name.en, p.colorName.en].filter(Boolean).join(', ') })
  return [...planBars(piecesOf(jobs)).map(p => ({ code: p.code, color: p.color, name: named(p), unit: 'bar' as const, need: p.bars.length })), ...kits.values()]
}
/** Units that can be made, from the lines of an order. Numbered like the workshop sheet. */
export const jobsOf = (lines: Line[]): Job[] => lines.flatMap((l, n) => {
  const { make } = l.calc as WindowCalc
  return make ? [{ lineId: l.id, label: String(n + 1), qty: l.qty, make }] : []
})
