import { schemas as s } from '@sys/core'
import { z } from 'zod'

export const SIZES = { small: 0.7, regular: 1, lush: 1.4 }
const adjust = z.number().min(-90).max(500)
export const recipe = z.array(z.object({ id: s.id, qty: z.number().min(0.1).max(10_000) })).max(40).refine(r => new Set(r.map(x => x.id)).size === r.length, 'each ingredient once')
export const lineInput = z.discriminatedUnion('type', [
  /** recipe: this line's own quantities, or null for the catalog recipe in the chosen size. */
  z.object({ type: z.literal('design'), designId: s.id, size: z.enum(['small', 'regular', 'lush']), recipe: recipe.nullable(), adjust }),
  z.object({ type: z.literal('rental'), rentalId: s.id, adjust }),
  z.object({ type: z.literal('delivery'), km: z.number().int().min(0).max(5000), trips: z.number().int().min(1).max(50) }),
  z.object({ type: z.literal('crew'), people: z.number().int().min(1).max(200), hours: z.number().min(0.5).max(100), task: s.short }),
  z.object({ type: z.literal('custom'), title: s.need, price: s.money, cost: s.money }),
])
export type LineInput = z.infer<typeof lineInput>
export type DesignInput = Extract<LineInput, { type: 'design' }>
export type RentalInput = Extract<LineInput, { type: 'rental' }>

/** Visitors choose pieces from the catalog. Own recipes and moved prices are for staff. */
export const visitorInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('design'), designId: s.id, size: z.enum(['small', 'regular', 'lush']) }).transform(i => ({ ...i, recipe: null, adjust: 0 })),
  z.object({ type: z.literal('rental'), rentalId: s.id }).transform(i => ({ ...i, adjust: 0 })),
])

/** Customers see which piece it is, not its stem counts or a price moved by hand. */
export function publicInput(i: LineInput): unknown {
  if (i.type === 'design') return { type: i.type, designId: i.designId, size: i.size }
  if (i.type === 'rental') return { type: i.type, rentalId: i.rentalId }
  return { type: i.type }
}
