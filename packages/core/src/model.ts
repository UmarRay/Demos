import type { Lang, Text } from './base'
import type { Money } from './money'
import type { Role } from './permissions'
import type { Rec } from './store'
import type { Discount, LineStatus, PriceRules, Totals } from './totals'
import type { Unit } from './units'

export interface Settings extends PriceRules {
  country: string; currency: string; taxName: Text; unit: Unit; lang: Lang
  phone: string; email: string; address: Text; intro: Text; terms: Text
  validDays: number; openHour: number; closeHour: number; visitMins: number
  /** Weekdays off, 0 = Sunday. */
  daysOff: number[]
  publicPrices: boolean
}
export interface Company extends Rec { slug: string; name: Text; active: boolean; createdAt: string; settings: Settings; counters: Record<string, number> }
export interface User extends Rec { name: string; email: string; hash: string; role: Role; active: boolean; maxDiscountPct: number }
export type PublicUser = Omit<User, 'hash'>
export interface Session extends Rec { userId: string; expires: number }

export const STAGES = ['lead', 'contacted', 'measured', 'quoted', 'won', 'lost'] as const
export type Stage = (typeof STAGES)[number]
export interface Note { at: string; by: string; text: string }
export interface Customer extends Rec {
  name: string; phone: string; email: string; address: string; source: string
  ownerId: string | null; stage: Stage; notes: Note[]; createdAt: string
}

export const VISIT_KINDS = ['measure', 'install', 'visit'] as const
export const VISIT_STATUS = ['requested', 'confirmed', 'done', 'cancelled'] as const
export interface Appointment extends Rec {
  customerId: string; userId: string | null; kind: (typeof VISIT_KINDS)[number]
  /** Local wall-clock time of the shop: YYYY-MM-DDTHH:mm */
  start: string; mins: number; status: (typeof VISIT_STATUS)[number]; note: string
}

/** tag: groups rows in a system's own reports, for example equipment and kinds of labour. */
export interface BreakdownRow { label: Text; qty: number; unit: string; rate: Money; amount: Money; cost: Money; tag?: string }
/**
 * staff: a workshop detail that customers do not see.
 * offer: an alternative with its price. It shows while the quote is open and is dropped from the order.
 */
export interface SpecRow { label: Text; value: Text; staff?: boolean; offer?: boolean }
/** What a system's pricing engine returns for one line. Saved with the quote. */
export interface Calc {
  title: Text; unitPrice: Money; unitCost: Money
  breakdown: BreakdownRow[]; specs: SpecRow[]; problems: Text[]
  /** Material to buy, grouped later into supplier orders. ref: the material's catalog id. */
  materials: { supplierId: string; label: Text; qty: number; unit: string; ref?: string }[]
}
export interface Line<I = unknown> { id: string; room: string; qty: number; status: LineStatus; note: string; input: I; calc: Calc }

export type VersionStatus = 'draft' | 'sent' | 'approved' | 'declined' | 'superseded'
export interface QuoteVersion<I = unknown> {
  n: number; status: VersionStatus; lines: Line<I>[]; discount: Discount; note: string
  /** Currency, tax and terms frozen when the version is created. */
  rules: PriceRules & { currency: string; taxName: Text; terms: Text }
  picked: string[]; createdAt: string; sentAt?: string; validUntil?: string; viewedAt?: string; views: number
  decidedAt?: string; signedBy?: string; signature?: string; reason?: string
}
export interface Quote<I = unknown> extends Rec {
  number: string; customerId: string; ownerId: string; token: string; createdAt: string
  versions: QuoteVersion<I>[]; messages: { at: string; from: 'customer' | 'staff'; by: string; text: string }[]
}
export type QuoteState = VersionStatus | 'viewed' | 'expired'

export const ORDER_STAGES = ['confirmed', 'check', 'ordered', 'making', 'ready', 'installed'] as const
export type OrderStage = (typeof ORDER_STAGES)[number]
export interface Payment { id: string; at: string; amount: Money; method: 'cash' | 'card' | 'transfer' | 'demo'; by: string }
export interface Order<I = unknown> extends Rec {
  number: string; quoteId: string; versionN: number; customerId: string; ownerId: string; createdAt: string
  stage: OrderStage; history: { at: string; by: string; stage: OrderStage }[]
  lines: Line<I>[]; totals: Totals; currency: string; due: string; payments: Payment[]; workNote: string
}
export interface Supplier extends Rec { name: string; contact: string; phone: string; email: string; leadDays: number }
export interface Purchase extends Rec {
  number: string; orderId: string; supplierId: string; status: 'draft' | 'ordered' | 'received'; createdAt: string
  items: { label: Text; qty: number; unit: string }[]
}
export interface Activity extends Rec { at: string; by: string; action: string; subject: string }
