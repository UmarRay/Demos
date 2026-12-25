import { z } from 'zod'

// The server's content policy forbids generated code, which zod would otherwise try.
z.config({ jitless: true })

export const text = z.object({ ar: z.string().trim().max(4000), en: z.string().trim().max(4000) })
export const name2 = text.refine(t => t.ar || t.en, 'needs a name in one language')
export const id = z.string().regex(/^[0-9a-z]{1,40}$/)
export const short = z.string().trim().max(200)
export const need = short.min(1)
export const long = z.string().trim().max(4000)
export const day = z.string().regex(/^\d{4}-\d\d-\d\d$/)
export const stamp = z.string().regex(/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/)
export const email = z.union([z.literal(''), z.email().max(200)])
export const money = z.number().int().min(0).max(1e12)
export const percent = z.number().min(0).max(100)
export const none = z.object({})
export const settings = z.object({
  country: short, currency: z.string().regex(/^[A-Z]{3}$/), taxName: text, taxPct: percent, taxInclusive: z.boolean(),
  unit: z.enum(['cm', 'm', 'mm', 'in']), lang: z.enum(['ar', 'en']), phone: short, email, address: text, intro: text, terms: text,
  depositPct: percent, validDays: z.number().int().min(1).max(365), openHour: z.number().int().min(0).max(23),
  closeHour: z.number().int().min(1).max(24), visitMins: z.number().int().min(15).max(480),
  daysOff: z.array(z.number().int().min(0).max(6)).max(6), publicPrices: z.boolean(),
}).refine(s => s.closeHour > s.openHour, 'closing time must be after opening time')
