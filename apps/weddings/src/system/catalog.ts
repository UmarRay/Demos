import type { Money, Rec, Text } from '@sys/core'

export type Kind = 'flower' | 'green' | 'supply'
export type Bloom = 'rose' | 'peony' | 'daisy' | 'tulip' | 'orchid' | 'spray' | 'round' | 'frond' | 'candle' | 'vase' | 'ribbon' | 'foam'
/** Anything a recipe uses: stems, greenery, vases, ribbon. */
export interface Ingredient extends Rec {
  name: Text; kind: Kind; look: Bloom; hex: string; supplierId: string
  /** What the shop pays for one unit. */
  cost: Money
  unit: 'stem' | 'pc' | 'm'
  /** Suppliers sell whole bunches or boxes of this many. */
  pack: number
  /** Share that breaks or wilts before use, in percent. */
  waste: number
  /** Months it can be bought, 1 to 12. Empty means all year. */
  months: number[]
  active: boolean
}
export interface RecipeItem { id: string; qty: number }
export type DesignLook = 'bouquet' | 'boutonniere' | 'low' | 'tall' | 'arch' | 'aisle' | 'garland' | 'cake' | 'stage'
export type Section = 'personal' | 'ceremony' | 'reception'
/** A floral piece made from a recipe. */
export interface Design extends Rec {
  name: Text; about: Text; section: Section; look: DesignLook; photo: string
  recipe: RecipeItem[]
  /** Minutes of work for one piece. */
  mins: number
  /** Multiplies the recipe cost. 0 uses the multiplier of each ingredient kind. */
  times: number
  /** A set selling price in place of a calculated one. 0 for none. */
  fixed: Money
  active: boolean; isPublic: boolean
  /** Can be bought directly on the public site, without a consultation. */
  shop: boolean
}
export type RentalLook = 'chair' | 'frame' | 'stand' | 'lantern' | 'table' | 'backdrop'
export interface Rental extends Rec {
  name: Text; about: Text; look: RentalLook; photo: string; stock: number
  price: Money; cost: Money; active: boolean; isPublic: boolean
}
export interface PackageItem { kind: 'design' | 'rental'; itemId: string; qty: number; per: 'event' | 'table' | 'guest' }
export interface Package extends Rec { name: Text; about: Text; items: PackageItem[]; active: boolean; isPublic: boolean }

/** How the company prices, buys and plans. One record, with the company's id. */
export interface Rules extends Rec {
  times: Record<Kind, number>
  /** Added to the price of the material for design work, in percent. */
  labourPct: number
  hourPrice: Money; hourCost: Money
  tripPrice: Money; tripCost: Money; kmPrice: Money; kmCost: Money
  /** Selling prices go up to the next multiple. 0 leaves them as they are. */
  roundTo: Money
  /** How far a line's price may be moved by hand, in percent. */
  maxAdjust: number
  /** Rentals leave this many days before the event and return this many days after. */
  outDays: number; backDays: number
  eventsPerDay: number; blocked: string[]; seats: number
  /** Payments after the deposit: a share of what is left, some days before the event. */
  later: Instalment[]
  tasks: { text: string; days: number }[]
  /** Days needed to prepare an order from the online shop. */
  shopDays: number
}
export interface Instalment { name: Text; pct: number; days: number }
export interface Catalog { ingredients: Ingredient[]; designs: Design[]; rentals: Rental[]; packages: Package[]; rules: Rules }

export const defaultRules = (companyId: string): Rules => ({
  id: companyId, companyId, times: { flower: 3.5, green: 3, supply: 2 }, labourPct: 20, hourPrice: 3500, hourCost: 1600,
  tripPrice: 6000, tripCost: 2500, kmPrice: 150, kmCost: 60, roundTo: 100, maxAdjust: 25, outDays: 1, backDays: 1,
  eventsPerDay: 2, blocked: [], seats: 10, shopDays: 2,
  later: [{ name: { ar: 'الدفعة التانية', en: 'Second payment' }, pct: 50, days: 45 }, { name: { ar: 'الدفعة الأخيرة', en: 'Final payment' }, pct: 100, days: 14 }],
  tasks: [
    { text: 'تأكيد عدد الضيوف والطاولات', days: 21 }, { text: 'معاينة القاعة وطريق الدخول', days: 14 },
    { text: 'طلب الورد من الموردين', days: 10 }, { text: 'استلام الورد وسقايته', days: 2 },
  ],
})

// ---------- one event, saved beside its quote under the same id ----------
export const EVENT_KINDS = ['wedding', 'engagement', 'henna', 'corporate', 'shop', 'other'] as const
export interface WeddingEvent extends Rec {
  customerId: string; kind: (typeof EVENT_KINDS)[number]
  /** '' while the couple has not decided. */
  date: string; time: string; venue: string; guests: number
  style: string; palette: string[]; images: string[]
  /** shared: the customer sees it too. */
  timeline: { id: string; time: string; what: string; who: string; shared: boolean }[]
  tasks: { id: string; text: string; due: string; done: boolean }[]
  later: Instalment[]
  returned?: { at: string; by: string; broken: { rentalId: string; qty: number }[] }
}

export interface BuyItem {
  ref: string; label: Text; unit: string; pack: number; packs: number; est: Money
  /** What the supplier's invoice said. */
  paid: Money | null
  /** Quantity each order needs, waste included. */
  by: Record<string, number>
}
/** One supplier order that covers several events. */
export interface Buy extends Rec { number: string; supplierId: string; status: 'draft' | 'ordered' | 'received'; createdAt: string; needBy: string; items: BuyItem[] }
