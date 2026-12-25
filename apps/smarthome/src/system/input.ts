import { schemas as s } from '@sys/core'
import { z } from 'zod'
import { PHASES } from './catalog'

const h = z.number().min(0).max(999)
export const hours = z.object({ design: h, install: h, program: h, manage: h })
export const itemInput = z.object({
  type: z.literal('item'), itemId: s.id,
  /** The customer already owns the equipment: only the work is charged. */
  owned: z.boolean(),
  /** null uses the hours in the catalog. */
  hours: hours.nullable(),
})
export const bundleInput = z.object({ type: z.literal('bundle'), bundleId: s.id })
export const workInput = z.object({ type: z.literal('work'), title: s.need, phase: z.enum(PHASES), hours: h.min(0.25), tradeId: s.id.or(z.literal('')) })
export const planInput = z.object({ type: z.literal('plan'), planId: s.id, months: z.number().int().min(1).max(60) })
export const customInput = z.object({ type: z.literal('custom'), title: s.need, price: s.money, cost: s.money, tradeId: s.id.or(z.literal('')) })
export const lineInput = z.discriminatedUnion('type', [itemInput, bundleInput, workInput, planInput, customInput])
export type LineInput = z.infer<typeof lineInput>
