import { schemas as s } from '@sys/core'
import { z } from 'zod'

const mm = z.number().int().min(1).max(30_000)
export const windowInput = z.object({
  type: z.literal('window'), productId: s.id, fabricId: s.id.or(z.literal('')), colorId: s.id.or(z.literal('')), width: mm, height: mm,
  mount: z.enum(['inside', 'outside', 'ceiling']), side: z.enum(['left', 'right', 'center']),
  headingId: s.id.or(z.literal('')), liningId: s.id.or(z.literal('')), options: z.record(s.id, s.id),
})
export const customInput = z.object({ type: z.literal('custom'), title: s.need, price: s.money, cost: s.money })
export const lineInput = z.discriminatedUnion('type', [windowInput, customInput])
export type WindowInput = z.infer<typeof windowInput>
export type LineInput = z.infer<typeof lineInput>
