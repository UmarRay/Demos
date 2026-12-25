import type { Money, Rec, Text } from '@sys/core'

/** How the structure is built. Priced per square metre of floor, with a minimum billed area. */
export interface Build extends Rec {
  name: Text; about: Text; supplierId: string; active: boolean
  /** Offered to visitors of the public site. */
  isPublic: boolean
  perM2: Money; costPerM2: Money; minM2: number
  /** The price covers this height. Each half metre above it adds stepPct. */
  stdH: number; maxH: number; stepPct: number
}
export const SHAPES = ['meeting', 'storage', 'reception', 'bar', 'screen', 'shelf', 'lightbox', 'podium', 'vitrine', 'table', 'lounge', 'plant'] as const
export type Shape = (typeof SHAPES)[number]
/** Furniture, screens and rooms that stand on the floor and take up space. */
export interface Item extends Rec {
  name: Text; shape: Shape; supplierId: string; active: boolean; isPublic: boolean
  w: number; d: number; h: number; price: Money; cost: Money
  /** Electricity it needs, for the venue's power order. */
  watts: number
}
export type Per = 'stand' | 'm2' | 'wallM2' | 'pct'
/** Which part of the drawing a group changes. */
export const ROLES = ['floor', 'finish', 'light', 'service'] as const
export type GroupRole = (typeof ROLES)[number]
export const TAGS = {
  floor: ['carpet', 'wood', 'gloss'], finish: ['paint', 'timber', 'fabric', 'metal'], light: ['soft', 'bright', 'drama'], service: [''],
} as const satisfies Record<GroupRole, readonly string[]>
export interface Choice { id: string; name: Text; price: number; cost: number; per: Per; tag: string }
export interface OptionGroup extends Rec { name: Text; role: GroupRole; supplierId: string; required: boolean; choices: Choice[] }
export interface Catalog { builds: Build[]; items: Item[]; options: OptionGroup[] }
