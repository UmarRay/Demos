import { schemas as s } from '@sys/core'
import { z } from 'zod'
import { WALLS } from './catalog'

const mm = z.number().int().min(0).max(40_000)
const pick = z.object({ id: s.id.or(z.literal('')), color: s.id.or(z.literal('')) })
export const designInput = z.object({
  type: z.literal('design'), modelId: s.id, length: mm.min(1000), width: mm.min(1000), height: mm.min(1000), roof: z.enum(['gable', 'hip', 'mono', 'flat', 'round']),
  finishes: z.object({ wall: pick, roof: pick, floor: pick, trim: pick }),
  /** at: from the left end of the plan on front and back walls, from the back on left and right walls. */
  openings: z.array(z.object({ id: s.id, openingId: s.id, wall: z.enum(WALLS), at: mm })).max(60),
  /** across: runs from back to front at x = at. along: runs left to right at z = at. from and to are its ends. */
  walls: z.array(z.object({ id: s.id, dir: z.enum(['across', 'along']), at: mm, from: mm, to: mm, door: z.boolean() })).max(30),
  items: z.array(z.object({ id: s.id, itemId: s.id, x: mm, z: mm, turn: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]) })).max(60),
  options: z.record(s.id, s.id), regionId: s.id.or(z.literal('')),
})
export const customInput = z.object({ type: z.literal('custom'), title: s.need, price: s.money, cost: s.money })
export const lineInput = z.discriminatedUnion('type', [designInput, customInput])
export type Design = z.infer<typeof designInput>
export type LineInput = z.infer<typeof lineInput>
