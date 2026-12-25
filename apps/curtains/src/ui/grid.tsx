import { currencyDigits, fromMinor, fromMm, toMinor, toMm } from '@sys/core'
import { Button, NumberBox, UNIT_NAMES, useApp } from '@sys/ui'
import type { Grid } from '../system/catalog'

/** An editable price table: widths across, heights down. */
export function GridEditor({ value: g, onChange }: { value: Grid; onChange(g: Grid): void }) {
  const { t, tx, settings } = useApp()
  const { unit, currency } = settings!
  const show = (n: number | null) => (n === null ? null : Number(fromMinor(n, currency).toFixed(currencyDigits(currency))))
  const size = (key: 'widths' | 'heights', i: number, n: number | null) => onChange({ ...g, [key]: g[key].map((x, k) => (k === i ? toMm(n ?? 0, unit) : x)) })
  const next = (a: number[]) => (a.at(-1) ?? 0) + (a.length > 1 ? a.at(-1)! - a.at(-2)! : 300)
  return <><div className="sheet"><table><thead><tr><th className="corner">{t('ارتفاع \\ عرض', 'Height \\ width')} ({tx(UNIT_NAMES[unit])})</th>{g.widths.map((w, i) => <th key={i}><NumberBox aria-label={`${t('عرض', 'Width')} ${i + 1}`} value={fromMm(w, unit)} onChange={n => size('widths', i, n)} /></th>)}</tr></thead>
    <tbody>{g.heights.map((h, r) => <tr key={r}><th><NumberBox aria-label={`${t('ارتفاع', 'Height')} ${r + 1}`} value={fromMm(h, unit)} onChange={n => size('heights', r, n)} /></th>
      {g.widths.map((w, c) => <td key={c}><NumberBox aria-label={`${fromMm(w, unit)} × ${fromMm(h, unit)}`} value={show(g.prices[r][c])} onChange={n => onChange({ ...g, prices: g.prices.map((row, i) => (i === r ? row.map((x, k) => (k === c ? (n === null ? null : toMinor(n, currency)) : x)) : row)) })} /></td>)}</tr>)}</tbody></table></div>
    <div className="row"><Button small onClick={() => onChange({ ...g, widths: [...g.widths, next(g.widths)], prices: g.prices.map(r => [...r, null]) })}>{t('زيد عرض', 'Add width')}</Button><Button small onClick={() => onChange({ ...g, heights: [...g.heights, next(g.heights)], prices: [...g.prices, g.widths.map(() => null)] })}>{t('زيد ارتفاع', 'Add height')}</Button>
      <Button small kind="quiet" disabled={g.widths.length < 2} onClick={() => onChange({ ...g, widths: g.widths.slice(0, -1), prices: g.prices.map(r => r.slice(0, -1)) })}>{t('شيل آخر عرض', 'Remove last width')}</Button><Button small kind="quiet" disabled={g.heights.length < 2} onClick={() => onChange({ ...g, heights: g.heights.slice(0, -1), prices: g.prices.slice(0, -1) })}>{t('شيل آخر ارتفاع', 'Remove last height')}</Button></div></>
}
export const blankGrid = (group: string): Grid => ({ group, widths: [600, 900, 1200], heights: [900, 1200, 1500], prices: [[null, null, null], [null, null, null], [null, null, null]] })
