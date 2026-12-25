import type { Money, Rec, Text } from '@sys/core'

export type Kind = 'house' | 'office' | 'caravan' | 'store'
export type RoofShape = 'gable' | 'hip' | 'mono' | 'flat' | 'round'
export const WALLS = ['front', 'back', 'left', 'right'] as const
export type Wall = (typeof WALLS)[number]

/** Base prices by size. prices[row][col] is for widths[row] × lengths[col]; null means "not made in this size". */
export interface SizeTable { lengths: number[]; widths: number[]; prices: (Money | null)[][] }
export interface Model extends Rec {
  name: Text; about: Text; kind: Kind; supplierId: string; active: boolean
  /** Offered in the public designer. */
  isPublic: boolean
  /** Stands on a road chassis: drawn with wheels and a tow bar. */
  wheels: boolean
  table: SizeTable; costPct: number
  /** perM is charged for each metre of outside wall. */
  heights: { mm: number; perM: Money; costPerM: Money }[]
  /** perM2 is charged on the floor area. */
  roofs: { shape: RoofShape; perM2: Money; costPerM2: Money }[]
  /** Doors and windows that are part of the base price. */
  included: { openingId: string; qty: number }[]
  innerWall: { perM: Money; costPerM: Money; door: Money; doorCost: Money }
}

export type FinishPart = 'wall' | 'roof' | 'floor' | 'trim'
export type Pattern = 'ribs' | 'boards' | 'smooth' | 'tiles' | 'planks'
/** A material with its colours. Walls, roofs and floors are charged per m², trim per metre. */
export interface Finish extends Rec {
  name: Text; part: FinishPart; pattern: Pattern; modelIds: string[]; supplierId: string; active: boolean
  rate: Money; cost: Money; colors: { id: string; name: Text; hex: string }[]
}
export type OpeningLook = 'door' | 'glassdoor' | 'double' | 'slider' | 'shutter' | 'window' | 'round'
export interface Opening extends Rec {
  name: Text; look: OpeningLook; w: number; h: number; sill: number
  modelIds: string[]; supplierId: string; active: boolean; price: Money; cost: Money
}
export type ItemLook = 'bed' | 'bunk' | 'sofa' | 'table' | 'desk' | 'kitchen' | 'bath' | 'closet'
/** Things placed on the floor plan: kitchens, bathrooms, beds. */
export interface Item extends Rec {
  name: Text; look: ItemLook; w: number; d: number; h: number
  modelIds: string[]; supplierId: string; active: boolean; price: Money; cost: Money
}
export const PERS = ['item', 'm2', 'mLength', 'pct'] as const
export type Per = (typeof PERS)[number]
export const SHOWS = ['', 'porch', 'awning', 'solar', 'slab', 'steps', 'ac'] as const
export interface OptionGroup extends Rec {
  name: Text; modelIds: string[]; required: boolean; supplierId: string
  /** shows: what the 3D view adds when it is chosen. */
  choices: { id: string; name: Text; price: number; cost: number; per: Per; shows: (typeof SHOWS)[number] }[]
}
/** min: true from that many millimetres up. */
export type Cond =
  | { on: 'roof'; id: RoofShape } | { on: 'choice'; group: string; id: string } | { on: 'opening'; id: string } | { on: 'item'; id: string }
  | { on: 'length' | 'width' | 'height'; min: number }
/** "When this is chosen, that is required" or "is not possible". */
export interface Rule extends Rec { modelIds: string[]; when: Cond; effect: 'need' | 'ban'; then: Cond; message: Text; active: boolean }
export interface Region extends Rec { name: Text; codes: string[]; markupPct: number; delivery: Money; deliveryCost: Money; active: boolean }
/** One per company; its id is the company's id. */
export interface Pricing extends Rec {
  markupPct: number; surcharge: { name: Text; pct: number }
  /** What visitors see when the shop shows prices at all. */
  show: 'exact' | 'range'; rangePct: number
  rent: { on: boolean; months: number[]; yearlyPct: number }
}
export interface Catalog {
  models: Model[]; finishes: Finish[]; openings: Opening[]; items: Item[]; options: OptionGroup[]; rules: Rule[]; regions: Region[]; pricing: Pricing
}
export const defaultPricing = (companyId: string): Pricing => ({
  id: companyId, companyId, markupPct: 0, surcharge: { name: { ar: '', en: '' }, pct: 0 }, show: 'exact', rangePct: 10, rent: { on: false, months: [24, 36, 48], yearlyPct: 12 },
})

export interface Dealer extends Rec {
  name: Text; code: string; phone: string; address: Text; userId: string; regionIds: string[]; commissionPct: number; active: boolean
}
