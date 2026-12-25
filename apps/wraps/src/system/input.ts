import { schemas as s } from '@sys/core'
import { z } from 'zod'
import { GLASS, PANELS, SERVICES } from './catalog'

const opt = s.id.or(z.literal(''))
export const hex = z.string().regex(/^#[0-9a-f]{6}$/i)
export const part = z.enum([...PANELS, ...GLASS])
export const carInput = z.object({
  type: z.literal('car'), service: z.enum(SERVICES), classId: s.id, modelId: opt, year: z.number().int().min(1950).max(2100).nullable(),
  /** The car's own colour today. */
  paint: hex, filmId: opt, colorId: opt,
  /** Empty when the parts are picked one by one. */
  packageId: opt, parts: z.array(part).max(15),
  designId: opt, accent: hex, oldFilm: z.boolean(), extras: z.array(s.id).max(30),
  /** A saved picture of the customer's car, if there is one. */
  photoId: opt,
})
export const customInput = z.object({ type: z.literal('custom'), title: s.need, price: s.money, cost: s.money })
export const lineInput = z.discriminatedUnion('type', [carInput, customInput])
export type CarInput = z.infer<typeof carInput>
export type LineInput = z.infer<typeof lineInput>
