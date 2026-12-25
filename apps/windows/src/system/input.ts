import { schemas as s } from '@sys/core'
import { z } from 'zod'

/** Sides are as seen from inside the room. The hinge is on the named side. */
export const OPENS = ['fixed', 'turnL', 'turnR', 'ttL', 'ttR', 'tilt', 'double', 'doorL', 'doorR', 'doorDouble', 'slide2', 'slide3', 'slide4'] as const
export type Open = (typeof OPENS)[number]
export interface Leaf { k: 'leaf'; open: Open; glassId: string }
/** cuts: where each mullion's centre sits, in mm from the start of the split field. One more kid than cuts. */
export interface Split { k: 'split'; dir: 'v' | 'h'; cuts: number[]; kids: Node[] }
export type Node = Leaf | Split

const leaf = z.object({ k: z.literal('leaf'), open: z.enum(OPENS), glassId: s.id })
const split = (kid: z.ZodType<Node>): z.ZodType<Node> => z.union([leaf, z.object({
  k: z.literal('split'), dir: z.enum(['v', 'h']), cuts: z.array(z.number().int().min(1).max(20_000)).min(1).max(5), kids: z.array(kid).min(2).max(6),
}).refine(n => n.kids.length === n.cuts.length + 1, 'one more field than mullions')])
export const DEPTH = 3
let node: z.ZodType<Node> = leaf
for (let i = 0; i < DEPTH; i++) node = split(node)

const mm = z.number().int().min(100).max(20_000)
export const unitInput = z.object({
  type: z.literal('unit'), systemId: s.id, width: mm, height: mm, root: node, colorOut: s.id, colorIn: s.id, hardwareId: s.id.or(z.literal('')),
  swing: z.enum(['in', 'out']), options: z.record(s.id, s.id),
})
export const customInput = z.object({ type: z.literal('custom'), title: s.need, price: s.money, cost: s.money })
export const lineInput = z.discriminatedUnion('type', [unitInput, customInput])
export type UnitInput = z.infer<typeof unitInput>
export type LineInput = z.infer<typeof lineInput>
