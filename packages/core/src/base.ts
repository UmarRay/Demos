/** Text in both interface languages. */
export type Lang = 'ar' | 'en'
export interface Text { ar: string; en: string }
export const tx = (t: Text | undefined, lang: Lang) => (t ? t[lang] || t.ar || t.en : '')

const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'
/** Random id made of letters and digits only, so it is safe inside a #hash link. */
export function randomId(length = 12) {
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return Array.from(bytes, b => ALPHABET[b & 31]).join('')
}

export class AppError extends Error {
  constructor(public code: string, public status = 400, public detail?: string) {
    super(code)
  }
}

export const pad = (n: number) => String(n).padStart(2, '0')
/** Local calendar day as YYYY-MM-DD (never through UTC). */
export const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes())
