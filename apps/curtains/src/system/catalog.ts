import type { Money, Rec, Text } from '@sys/core'

/** Prices by size. prices[row][col] is for heights[row] × widths[col]; null means "not made in this size". */
export interface Grid { group: string; widths: number[]; heights: number[]; prices: (Money | null)[][] }
export type Look = 'curtain' | 'sheer' | 'roller' | 'roman' | 'zebra' | 'venetian'

interface ProductBase extends Rec {
  name: Text; about: Text; look: Look; supplierId: string; active: boolean
  /** Offered in the instant estimate on the public site. */
  isPublic: boolean
  minW: number; maxW: number; minH: number; maxH: number
}
/** Blinds bought from a supplier's width × height sheet. */
export interface GridProduct extends ProductBase { kind: 'grid'; grids: Grid[]; costPct: number }
/** Priced per square metre with a minimum billed area. */
export interface AreaProduct extends ProductBase { kind: 'area'; perM2: Money; minM2: number; costPct: number }
/** Curtains sewn in the workshop from fabric by the metre. */
export interface SewnProduct extends ProductBase {
  kind: 'sewn'
  headings: { id: string; name: Text; fullness: number; making: Money; makingCost: Money }[]
  linings: { id: string; name: Text; perM: Money; costPerM: Money }[]
  /** Added to the cut drop: top turning plus bottom hem. */
  hems: number
  /** Added to the flat width: both side hems. */
  sides: number
  trackPerM: Money; trackCostPerM: Money
}
export type Product = GridProduct | AreaProduct | SewnProduct

export interface Fabric extends Rec {
  name: Text; supplierId: string; productIds: string[]; active: boolean
  /** Which price grid a blind in this fabric uses. */
  group: string
  colors: { id: string; name: Text; hex: string }[]
  perM: Money; costPerM: Money; width: number; repeat: number
  /** Wide fabric that can be turned sideways, so curtains need no joins. */
  railroad: boolean
}
export type Per = 'item' | 'mWidth' | 'm2' | 'pct'
export interface OptionGroup extends Rec {
  name: Text; productIds: string[]; required: boolean
  choices: { id: string; name: Text; price: number; cost: number; per: Per; maxW: number }[]
}
export interface PriceChange extends Rec { at: string; by: string; productId: string; what: string; before: Product; undone: boolean }
export interface Catalog { products: Product[]; fabrics: Fabric[]; options: OptionGroup[] }
