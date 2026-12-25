import { schemas as s } from '@sys/core'
import { z } from 'zod'

export const mm = z.number().int().min(1).max(20_000)
const at = z.number().int().min(-100_000).max(100_000)
const maybe = s.id.or(z.literal(''))
/** raw: against a wall or an appliance. fall: the stone turns down to the floor. */
export const EDGE_KINDS = ['raw', 'edge', 'splash', 'fall'] as const
export const SIDES_OF = { rect: 4, L: 6, U: 8 } as const

export const pieceInput = z.object({
  id: s.id, name: z.string().trim().max(60), shape: z.enum(['rect', 'L', 'U']),
  /** Where the piece stands on the drawing, its quarter turns, and whether it is mirrored. */
  x: at, y: at, turn: z.number().int().min(0).max(3), flip: z.boolean(),
  /** a: length along the back. d: its depth. b, e: length and depth of the first leg. c, f: of the second. */
  a: mm, d: mm, b: mm, e: mm, c: mm, f: mm,
  /** Clockwise from the back edge. h: height of a splash or waterfall. profile: '' uses the drawing's profile. */
  edges: z.array(z.object({ kind: z.enum(EDGE_KINDS), h: mm, profile: maybe })),
  /** Corner i is where edge i starts. */
  corners: z.array(z.object({ kind: z.enum(['square', 'round', 'clip']), r: mm })),
  bumps: z.array(z.object({ id: s.id, edge: z.number().int().min(0).max(7), at: z.number().int().min(0).max(20_000), w: mm, d: mm, curve: z.boolean() })).max(8),
  /** x, y: centre of the opening on the unturned piece. own: the customer brings the item. */
  cuts: z.array(z.object({ id: s.id, fixtureId: s.id, x: at, y: at, own: z.boolean() })).max(20),
  /** Seams the seller placed, as a distance along a run. Longer runs get more on their own. */
  seams: z.array(z.object({ id: s.id, run: z.number().int().min(0).max(2), at: mm })).max(12),
}).refine(p => p.edges.length === SIDES_OF[p.shape] && p.corners.length === SIDES_OF[p.shape], 'edges do not match the shape')

export const spot = z.object({ slab: z.number().int().min(0).max(60), x: z.number().int().min(0).max(20_000), y: z.number().int().min(0).max(20_000), turned: z.boolean() })
export const counterInput = z.object({
  type: z.literal('counter'), listId: maybe, materialId: s.id, colorId: s.id, thickness: mm, profile: maybe,
  pieces: z.array(pieceInput).min(1).max(20).refine(l => new Set(l.map(p => p.id)).size === l.length, 'piece ids repeat'),
  extras: z.array(s.id).max(40),
  /** Other stones priced on the same drawing for the customer to compare. */
  alts: z.array(z.object({ materialId: s.id, colorId: s.id })).max(4),
  /** Pieces the seller placed on a slab by hand, by part key. The rest are placed automatically. */
  layout: z.record(z.string().regex(/^[0-9a-z.]{1,60}$/), spot),
})
export const customInput = z.object({ type: z.literal('custom'), title: s.need, price: s.money, cost: s.money })
export const lineInput = z.discriminatedUnion('type', [counterInput, customInput])
export type Piece = z.infer<typeof pieceInput>
export type Spot = z.infer<typeof spot>
export type CounterInput = z.infer<typeof counterInput>
export type LineInput = z.infer<typeof lineInput>

/** Visitors get the base prices and an automatic layout, on a drawing of a normal size. */
export const visitorCounter = counterInput.refine(i => i.pieces.length <= 8, 'too many pieces').transform((i): CounterInput => ({ ...i, listId: '', alts: [], layout: {} }))
export const visitorInput: z.ZodType<LineInput> = visitorCounter
