import { schemas as s } from '@sys/core'
import { z } from 'zod'

export const SIDES = ['row', 'corner', 'peninsula', 'island'] as const
export type Sides = (typeof SIDES)[number]
export const LOOKS = ['arch', 'portal', 'slat', 'curve', 'block'] as const
export type Look = (typeof LOOKS)[number]
export const MAX_PIECES = 60

const hex = z.string().regex(/^#[0-9a-f]{6}$/i)
/** Small pictures only: a design is copied into every idea and quote made from it. */
const logo = z.string().max(60_000).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/).or(z.literal(''))
/** Everything needed to draw, check and price a stand. Lengths in millimetres. */
export const design = z.object({
  width: z.number().int().min(1000).max(40_000), depth: z.number().int().min(1000).max(40_000), height: z.number().int().min(2000).max(8000),
  /** Which edges are open to the aisles. */
  sides: z.enum(SIDES),
  /** Mirrors the plan: a corner stand open on the other side, or the meeting room at the other end. */
  flip: z.boolean(),
  /** Which arrangement of the furniture to use. */
  plan: z.number().int().min(0).max(3),
  look: z.enum(LOOKS), buildId: s.id.or(z.literal('')),
  brand: z.string().trim().max(40), logo, main: hex, accent: hex,
  items: z.array(z.object({ id: s.id, qty: z.number().int().min(1).max(MAX_PIECES) })).max(40)
    .refine(l => l.reduce((n, x) => n + x.qty, 0) <= MAX_PIECES, 'too many pieces').refine(l => new Set(l.map(x => x.id)).size === l.length, 'each item once'),
  options: z.record(s.id, s.id),
})
export type Design = z.infer<typeof design>
export const standInput = z.object({ type: z.literal('stand'), design, event: s.short, handover: s.day.or(z.literal('')) })
export const customInput = z.object({ type: z.literal('custom'), title: s.need, price: s.money, cost: s.money })
export const lineInput = z.discriminatedUnion('type', [standInput, customInput])
export type StandInput = z.infer<typeof standInput>
export type LineInput = z.infer<typeof lineInput>

/** What the exhibitor wants, in their own terms. The generator turns it into designs. */
export const GOALS = ['leads', 'launch', 'awareness', 'sales', 'meetings'] as const
export const NEEDS = ['reception', 'meeting', 'screens', 'products', 'hospitality', 'lounge', 'storage'] as const
export const DELIVERABLES = ['views', 'walk', 'plan', 'spec', 'cad'] as const
export const brief = z.object({
  event: s.short, venue: s.short, from: s.day.or(z.literal('')), to: s.day.or(z.literal('')), handover: s.day.or(z.literal('')), due: s.day.or(z.literal('')),
  width: design.shape.width, depth: design.shape.depth, height: design.shape.height, sides: design.shape.sides, buildId: design.shape.buildId,
  brand: design.shape.brand, logo, main: hex, accent: hex,
  goals: z.array(z.enum(GOALS)).max(5), needs: z.array(z.enum(NEEDS)).max(7), deliverables: z.array(z.enum(DELIVERABLES)).max(5),
  audience: s.short, staff: z.number().int().min(0).max(200), budget: s.money, notes: s.long,
})
export type Brief = z.infer<typeof brief>
