import { schemas as s } from '@sys/core'
import { z } from 'zod'
import { LEVELS } from './survey'

const mm = z.number().int().min(-1_000_000).max(1_000_000)
const size = z.number().int().min(0).max(1_000_000)
const counts = z.record(s.id, z.number().int().min(0).max(99))

export const deviceLine = z.object({ type: z.literal('device'), productId: s.id, accessories: counts })
export const recorderLine = z.object({
  type: z.literal('recorder'), productId: s.id, accessories: counts, days: z.number().int().min(1).max(365), hours: z.number().min(1).max(24),
  cameras: z.number().int().min(0).max(1000), mbps: z.number().min(0).max(100_000),
  /** Empty: the cheapest set of disks that is large enough. */
  driveId: s.id.or(z.literal('')),
})
export const cableLine = z.object({ type: z.literal('cable'), cableId: s.id, length: size, runs: z.number().int().min(1).max(10_000) })
export const careLine = z.object({ type: z.literal('care'), careId: s.id, months: z.number().int().min(1).max(120) })
export const labourLine = z.object({ type: z.literal('labour'), title: s.need, hours: z.number().min(0).max(10_000) })
export const customLine = z.object({ type: z.literal('custom'), title: s.need, price: s.money, cost: s.money })
export const lineInput = z.discriminatedUnion('type', [deviceLine, recorderLine, cableLine, careLine, labourLine, customLine])
export type LineInput = z.infer<typeof lineInput>
export type DeviceLine = z.infer<typeof deviceLine>
export type RecorderLine = z.infer<typeof recorderLine>

const point = z.object({ x: mm, y: mm })
const wall = z.object({ id: s.id, kind: z.enum(['wall', 'door', 'window']), x1: mm, y1: mm, x2: mm, y2: mm })
const room = z.object({ id: s.id, name: s.short, x: mm, y: mm, w: size, h: size, outdoor: z.boolean() })
const device = point.extend({
  id: s.id, productId: s.id, label: z.string().trim().max(20), angle: z.number().min(0).max(360), fov: z.number().min(0).max(360), height: size, accessories: counts,
  goal: z.object({ level: z.enum(LEVELS), distance: size }).nullable(), existing: z.boolean(), optional: z.boolean(), note: z.string().trim().max(500),
})
const cable = z.object({ id: s.id, cableId: s.id, from: s.id.nullable(), to: s.id.nullable(), points: z.array(point).max(60), extra: size })
const unique = (list: { id: string }[]) => new Set(list.map(x => x.id)).size === list.length
export const floor = z.object({
  id: s.id, name: s.need, w: z.number().int().min(1000).max(1_000_000), h: z.number().int().min(1000).max(1_000_000), ceiling: z.number().int().min(1000).max(50_000), imageId: s.id.or(z.literal('')),
  walls: z.array(wall).max(600), rooms: z.array(room).max(100), devices: z.array(device).max(400), cables: z.array(cable).max(600),
})
export const design = z.object({ floors: z.array(floor).min(1).max(20), days: z.number().int().min(1).max(365), hours: z.number().min(1).max(24) })
  .refine(d => unique(d.floors) && unique(d.floors.flatMap(f => f.devices)) && unique(d.floors.flatMap(f => f.cables)), 'ids must be unique')
/** What a visitor may send: one small floor. */
export const publicDesign = design.refine(d => d.floors.length === 1 && d.floors[0].devices.length <= 40 && d.floors[0].cables.length <= 60 && !d.floors[0].imageId, 'too large')
