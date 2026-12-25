import type { Calc, Money, Rec, Text } from '@sys/core'

/**
 * The shop enters what material costs it. Selling prices come from the markups in Rules,
 * so one supplier increase is entered once and every price follows.
 */
export interface Profile { code: string; name: Text; /** Width seen from the front. */ face: number; /** Per metre. */ cost: Money; kg: number }
export const ROLES = ['frame', 'sash', 'mullion', 'bead', 'doorSash', 'meeting', 'threshold', 'steel'] as const
export type Part = (typeof ROLES)[number]
export type SystemKind = 'casement' | 'sliding'

export interface ProfileSystem extends Rec {
  name: Text; about: Text; material: 'pvc' | 'alu'; kind: SystemKind; supplierId: string; active: boolean; isPublic: boolean
  /** steel is the bar pushed inside PVC frames, sashes and mullions. */
  profiles: { frame: Profile; sash: Profile; mullion: Profile; bead: Profile; doorSash?: Profile; meeting?: Profile; threshold?: Profile; steel?: Profile }
  depth: number
  /** Thermal value of the frame, W/m²K, and the best sound value the system reaches, dB. */
  uf: number; rwMax: number
  /** How far a sash covers the frame on each side, and how deep glass sits in its groove. */
  overlap: number; bite: number
  /** Added to each welded end, and to each end of a mullion. */
  weld: number; tenon: number
  /** Stock bar and saw blade. */
  bar: number; saw: number
  gasket: Money
  glassMin: number; glassMax: number
  minW: number; maxW: number; minH: number; maxH: number
  minSashW: number; maxSashW: number; minSashH: number; maxSashH: number
}
/** Glass, or a solid panel that sits in the same groove. */
export interface Glass extends Rec {
  code: string; name: Text; kind: 'glass' | 'panel'; build: string; mm: number; kg: number; ug: number; psi: number; rw: number
  cost: Money; maxM2: number; safety: boolean; hex: string; supplierId: string; active: boolean; isPublic: boolean
}
export interface Color extends Rec { code: string; name: Text; hex: string; /** Percent on profiles when one or both sides have it. */ one: number; both: number; systemIds: string[]; active: boolean }
export const KITS = ['turn', 'tilt', 'tt', 'double', 'door', 'doorDouble', 'slide'] as const
export type Kit = (typeof KITS)[number]
export interface HardwareSet extends Rec {
  name: Text; supplierId: string; systemIds: string[]; active: boolean; isPublic: boolean
  kits: { kit: Kit; code: string; cost: Money; maxKg: number; maxW: number; maxH: number }[]
}
export type Per = 'item' | 'mWidth' | 'm2' | 'mPerim'
export interface Extra extends Rec {
  name: Text; supplierId: string; systemIds: string[]; required: boolean
  /** box: height the part takes from the opening, such as a shutter box. */
  choices: { id: string; code: string; name: Text; cost: Money; per: Per; min: number; maxW: number; box: number }[]
}
export const MARKUPS = ['profiles', 'glass', 'hardware', 'extras', 'labour'] as const
export type Markup = (typeof MARKUPS)[number]
export interface Rules extends Rec {
  markup: Record<Markup, number>
  /** Offcuts, as percent on profile length. */
  waste: number
  labourUnit: Money; labourSash: Money; labourM2: Money
  /** Smallest billed area of one pane. */
  minGlass: number
  safetyInDoors: boolean
}
export const DEFAULT_RULES: Omit<Rules, 'id' | 'companyId'> = {
  markup: { profiles: 60, glass: 50, hardware: 50, extras: 40, labour: 60 }, waste: 8, labourUnit: 0, labourSash: 0, labourM2: 0, minGlass: 0.3, safetyInDoors: true,
}
export interface Catalog { systems: ProfileSystem[]; glass: Glass[]; colors: Color[]; hardware: HardwareSet[]; extras: Extra[]; rules: Rules }

/** What the workshop needs for one unit. Holds no money, so every role may see it. */
export interface Piece { code: string; name: Text; part: Part; color: string; colorName: Text; len: number; ends: '45' | '90' | '45/90'; bar: number; saw: number }
export interface Pane { code: string; name: Text; w: number; h: number; kg: number; field: number }
export interface KitUse { code: string; name: Text; qty: number }
export interface Make { pieces: Piece[]; panes: Pane[]; kits: KitUse[]; kg: number; uw: number; rw: number }
export interface WindowCalc extends Calc { make?: Make }

export interface Partner extends Rec { name: string; contact: string; phone: string; token: string; discountPct: number; customerId: string; active: boolean; createdAt: string }
export interface StockItem extends Rec { code: string; /** Colour code, or empty. */ color: string; name: Text; unit: 'bar' | 'pc'; qty: number; min: number }
export interface StockMove extends Rec { itemId: string; delta: number; reason: 'receive' | 'count' | 'issue'; orderId?: string; at: string; by: string }
export const STATIONS = ['cut', 'joined', 'glazed', 'checked'] as const
export type Station = (typeof STATIONS)[number]
/** One per order: which stations each unit has passed. Keys are lineId.number. */
export interface Progress extends Rec { done: Record<string, Station[]>; issued: boolean }
export interface PriceChange extends Rec { at: string; by: string; what: string; name: Text; undone: boolean; before: { coll: string; rec: Rec }[] }

/** Changes every material cost in one record. Used to raise prices and to hide them. */
export function mapCosts<T extends Rec>(coll: string, rec: T, f: (cost: number, code: string) => number): T {
  if (coll === 'systems') {
    const x = rec as unknown as ProfileSystem
    const profiles = Object.fromEntries(Object.entries(x.profiles).filter(([, p]) => p).map(([k, p]) => [k, { ...(p as Profile), cost: f((p as Profile).cost, (p as Profile).code) }]))
    return { ...x, profiles, gasket: f(x.gasket, '') } as unknown as T
  }
  if (coll === 'glass') { const x = rec as unknown as Glass; return { ...x, cost: f(x.cost, x.code) } as unknown as T }
  if (coll === 'hardware') { const x = rec as unknown as HardwareSet; return { ...x, kits: x.kits.map(k => ({ ...k, cost: f(k.cost, k.code) })) } as unknown as T }
  if (coll === 'extras') { const x = rec as unknown as Extra; return { ...x, choices: x.choices.map(c => ({ ...c, cost: f(c.cost, c.code) })) } as unknown as T }
  return rec
}
