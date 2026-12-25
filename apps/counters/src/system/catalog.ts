import type { Money, Rec, Text } from '@sys/core'
import type { Piece } from './input'

/** How the stone is drawn when there is no photo of the slab. */
export type Look = 'veined' | 'speckled' | 'cloudy' | 'plain'
export interface Color { id: string; name: Text; groupId: string; base: string; vein: string; look: Look; /** A photo is stored under this colour's id. */ photo: boolean; active: boolean }
export interface Material extends Rec {
  name: Text; about: Text; supplierId: string; active: boolean
  /** Offered in the instant estimate on the public site. */
  isPublic: boolean
  /** Slab size as bought. */
  slabW: number; slabH: number
  /** Pieces may be turned a quarter on the slab. Off for stone whose veins must run one way. */
  rotate: boolean
  /** area: billed by the stone the pieces need. slab: billed by whole slabs. */
  billing: 'area' | 'slab'
  wastePct: number
  thicknesses: { mm: number; pct: number }[]
  groups: { id: string; name: Text; perM2: Money; costPerM2: Money }[]
  fabPerM2: Money; fabCostPerM2: Money
  colors: Color[]
}
export type Profile = 'eased' | 'bevel' | 'bullnose' | 'ogee' | 'mitre'
export interface EdgeProfile extends Rec { name: Text; look: Profile; perM: Money; costPerM: Money; active: boolean; isPublic: boolean }
export type FixtureKind = 'sink' | 'hob' | 'tap' | 'socket'
/** Anything that needs an opening. cut is our work; price is the item itself, when we supply it. */
export interface Fixture extends Rec {
  kind: FixtureKind; name: Text; w: number; h: number; active: boolean; isPublic: boolean; supplierId: string
  cut: Money; cutCost: Money; price: Money; cost: Money
}
export interface Extra extends Rec { name: Text; per: 'job' | 'm2' | 'm'; price: Money; cost: Money; active: boolean; isPublic: boolean; /** Ticked on a new drawing. */ auto: boolean }

export const RATE_KEYS = ['install', 'splash', 'fall', 'seam', 'round', 'clip', 'bump', 'curve'] as const
export type RateKey = (typeof RATE_KEYS)[number]
/** One record per company, under the company's id. */
export interface Rates extends Rec {
  items: Record<RateKey, { price: Money; cost: Money }>
  /** Smallest billed area, and the step areas are rounded up to, both in m². */
  minM2: number; stepM2: number
  /** Saw gap between pieces, and the unusable rim of a slab, in mm. */
  gap: number; trim: number
}
/** Prices for a kind of customer, as a difference from the base prices. */
export interface PriceList extends Rec {
  name: Text; active: boolean; stonePct: number; workPct: number; itemsPct: number
  /** Fixed price per m² for some price groups. These ignore stonePct. */
  groupPrices: Record<string, Money>
  customerIds: string[]
}
export interface Template extends Rec { name: Text; pieces: Piece[]; isPublic: boolean }
export interface PriceChange extends Rec { at: string; by: string; materialId: string; what: string; before: Material; undone: boolean }
export interface Photo extends Rec { data: string }

export interface Catalog {
  materials: Material[]; edges: EdgeProfile[]; fixtures: Fixture[]; extras: Extra[]; lists: PriceList[]; templates: Template[]; rates: Rates
}
