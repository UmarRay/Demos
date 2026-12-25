import type { Money, OrderStage, Rec, Text } from '@sys/core'

const T = (ar: string, en: string): Text => ({ ar, en })

/** The four kinds of work every project is priced and tracked by. */
export const PHASES = ['design', 'install', 'program', 'manage'] as const
export type Phase = (typeof PHASES)[number]
export type Hours = Record<Phase, number>
export const PHASE: Record<Phase, Text> = { design: T('هندسة وتصميم', 'Engineering'), install: T('تركيب', 'Installation'), program: T('برمجة', 'Programming'), manage: T('إدارة مشروع', 'Project management') }
export const NO_HOURS: Hours = { design: 0, install: 0, program: 0, manage: 0 }

export const LOOKS = ['screen', 'projector', 'speaker', 'ceiling', 'amp', 'rack', 'keypad', 'panel', 'light', 'shade', 'climate', 'camera', 'doorbell', 'lock', 'wifi', 'switch', 'sensor', 'mic', 'hub', 'cable', 'work', 'plan'] as const
export type Look = (typeof LOOKS)[number]
/** What a package adds to the drawn house on the public site. */
export const EFFECTS = ['none', 'light', 'sound', 'screen', 'shade', 'climate', 'guard', 'wifi'] as const
export type Effect = (typeof EFFECTS)[number]

/** A trade inside a project: sound, lighting, network. Prices and profit are grouped by it. */
export interface Trade extends Rec { name: Text; color: string; order: number }
/** Figures the engineer checks. "Out" is what the item provides to others. */
export interface Tech { watts: number; units: number; unitsOut: number; ports: number; portsOut: number; poe: number; poeOut: number }
export interface Item extends Rec {
  name: Text; about: Text; brand: string; sku: string; tradeId: string; supplierId: string; look: Look
  price: Money; cost: Money; active: boolean
  /** Hours of work for one piece. */
  hours: Hours
  tech: Tech
  /** Each piece gets its own record with a serial number after installation. */
  tracked: boolean
  warrantyMonths: number
}
export interface Bundle extends Rec {
  name: Text; about: Text; tradeId: string; look: Look; parts: { itemId: string; qty: number }[]
  /** Taken off the equipment price only, never off labour. */
  discountPct: number
  active: boolean; isPublic: boolean; rooms: string[]; effect: Effect
}
export interface Plan extends Rec { name: Text; about: Text; monthly: Money; cost: Money; visitsPerYear: number; replyHours: number; active: boolean; isPublic: boolean }
/** One record per company. */
export interface Rates extends Rec {
  labour: Record<Phase, { price: Money; cost: Money }>
  /** Added to every line as a share of its equipment or labour price: shipping, cables, travel. */
  extras: { id: string; name: Text; on: 'equipment' | 'labour'; pct: number; costPct: number }[]
  /** How the balance after the first payment is split. Adds up to 100. */
  schedule: { name: Text; pct: number; stage: OrderStage }[]
  /** Used when an imported price list has cost but no selling price. */
  marginPct: number
}
export interface Catalog { trades: Trade[]; items: Item[]; bundles: Bundle[]; plans: Plan[]; rates: Rates }

export interface RoomKind { id: string; scene: 'home' | 'office'; name: Text }
export const ROOMS: RoomKind[] = [
  { id: 'bedroom', scene: 'home', name: T('غرفة النوم', 'Bedroom') }, { id: 'kids', scene: 'home', name: T('غرفة الولاد', 'Kids’ room') }, { id: 'cinema', scene: 'home', name: T('غرفة السينما', 'Cinema room') },
  { id: 'living', scene: 'home', name: T('الصالون', 'Living room') }, { id: 'kitchen', scene: 'home', name: T('المطبخ', 'Kitchen') }, { id: 'entrance', scene: 'home', name: T('المدخل والحديقة', 'Entrance and garden') },
  { id: 'meeting', scene: 'office', name: T('غرفة الاجتماعات', 'Meeting room') }, { id: 'boss', scene: 'office', name: T('مكتب المدير', 'Director’s office') }, { id: 'training', scene: 'office', name: T('قاعة التدريب', 'Training room') },
  { id: 'reception', scene: 'office', name: T('الاستقبال', 'Reception') }, { id: 'desks', scene: 'office', name: T('مكاتب الموظفين', 'Open office') }, { id: 'lobby', scene: 'office', name: T('المدخل', 'Main entrance') },
]
