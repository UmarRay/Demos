/** All amounts are integers in the currency's smallest unit (cents, fils...). */
export type Money = number

const digitCache = new Map<string, number>()
export function currencyDigits(currency: string) {
  let d = digitCache.get(currency)
  if (d === undefined) {
    d = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2
    digitCache.set(currency, d)
  }
  return d
}
export const toMinor = (amount: number, currency: string): Money => Math.round(amount * 10 ** currencyDigits(currency))
export const fromMinor = (amount: Money, currency: string) => amount / 10 ** currencyDigits(currency)

/**
 * One left-to-right form in both languages, wrapped in isolate marks so that right-to-left
 * text around it cannot move the currency sign or a minus.
 */
export function formatMoney(amount: Money, currency: string) {
  return `\u2066${new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(fromMinor(amount, currency))}\u2069`
}

/** Percentages are plain numbers (12.5 means 12.5%). */
export const pct = (amount: Money, percent: number): Money => Math.round((amount * percent) / 100)
