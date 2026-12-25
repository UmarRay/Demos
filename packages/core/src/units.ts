/** All lengths are stored in whole millimetres. */
export type Unit = 'cm' | 'm' | 'mm' | 'in'
export const MM: Record<Unit, number> = { mm: 1, cm: 10, m: 1000, in: 25.4 }
export const toMm = (value: number, unit: Unit) => Math.round(value * MM[unit])
export const fromMm = (mm: number, unit: Unit) => {
  const digits = { mm: 0, cm: 1, m: 3, in: 3 }[unit]
  return Number((mm / MM[unit]).toFixed(digits))
}
