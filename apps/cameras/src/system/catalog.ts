import type { Money, Rec, Store, Text } from '@sys/core'
import type { Level } from './survey'

export const SYSTEMS = ['video', 'access', 'intrusion', 'fire', 'network', 'audio'] as const
export type SystemKind = (typeof SYSTEMS)[number]
export const GLYPHS = ['bullet', 'dome', 'ptz', 'fisheye', 'reader', 'lock', 'button', 'intercom', 'contact', 'motion', 'siren', 'panel', 'keypad', 'smoke', 'callpoint', 'switch', 'recorder', 'rack', 'wifi', 'speaker', 'door', 'part'] as const
export type Glyph = (typeof GLYPHS)[number]

export interface Product extends Rec {
  sku: string; name: Text; about: Text; system: SystemKind; glyph: Glyph; supplierId: string; active: boolean
  /** Offered in the planner on the public site. */
  isPublic: boolean
  outdoor: boolean
  price: Money; cost: Money
  /** Hours for one person to mount and set up one. */
  hours: number
  watts: number; warrantyMonths: number
  accessories: { productId: string; standard: boolean }[]
  /**
   * device: a point on the plan. node: where cables end. accessory: only sold with something else.
   * drive: a disk for a recorder. kit: several products placed as one, such as a controlled door.
   */
  kind: 'device' | 'node' | 'accessory' | 'drive' | 'kit'
  /** What it can see or reach. px is the horizontal resolution, 0 for anything but a camera. */
  cover: { fovMin: number; fovMax: number; range: number; px: number; mbps: number } | null
  /** Sockets that carry power, and the power they share. */
  poe: { ports: number; watts: number } | null
  recorder: { channels: number; mbps: number; bays: number } | null
  tb: number
  parts: { productId: string; qty: number }[]
}
export interface CableType extends Rec { name: Text; supplierId: string; active: boolean; perM: Money; costPerM: Money; hoursPer100m: number; maxLength: number; systems: SystemKind[] }
/** Monitoring and maintenance, sold by the month. */
export interface CarePlan extends Rec { name: Text; about: Text; active: boolean; perMonth: Money; costPerMonth: Money }
/** One record per company, with the company's own id. */
export interface Setup extends Rec {
  hourPrice: Money; hourCost: Money
  /** The budget range shown before a firm quote, as percentages of the calculated price. */
  lowPct: number; highPct: number
  slackPct: number
  /** Pixels per metre needed for each level. */
  levels: Record<Level, number>
}
export interface Catalog { products: Product[]; cables: CableType[]; care: CarePlan[]; setup: Setup }

export const defaultSetup = (companyId: string): Setup => ({
  id: companyId, companyId, hourPrice: 4000, hourCost: 2000, lowPct: 90, highPct: 115, slackPct: 10,
  levels: { detect: 25, observe: 62.5, recognise: 125, identify: 250 },
})
export const readCatalog = (store: Store, companyId: string): Catalog => ({
  products: store.list<Product>('products', companyId), cables: store.list<CableType>('cables', companyId), care: store.list<CarePlan>('care', companyId),
  setup: store.get<Setup>('setup', companyId) ?? defaultSetup(companyId),
})
/** cost: false hides purchase costs. price: false hides selling prices too. */
export const redact = (c: Catalog, show: { cost: boolean; price: boolean }): Catalog => {
  const cost = (n: number) => (show.cost ? n : 0), price = (n: number) => (show.price ? n : 0)
  return {
    products: c.products.map(p => ({ ...p, price: price(p.price), cost: cost(p.cost) })),
    cables: c.cables.map(x => ({ ...x, perM: price(x.perM), costPerM: cost(x.costPerM) })),
    care: c.care.map(x => ({ ...x, perMonth: price(x.perMonth), costPerMonth: cost(x.costPerMonth) })),
    setup: { ...c.setup, hourPrice: price(c.setup.hourPrice), hourCost: cost(c.setup.hourCost) },
  }
}
/** What a visitor may read: public products and what comes with them, without suppliers, labour rates or costs. */
export function publicCatalog(c: Catalog, showPrices: boolean): Catalog {
  const open = c.products.filter(p => p.active && p.isPublic)
  const linked = new Set(open.flatMap(p => [...p.accessories.map(a => a.productId), ...p.parts.map(a => a.productId)]))
  const r = redact({ ...c, products: c.products.filter(p => open.includes(p) || linked.has(p.id)), cables: c.cables.filter(x => x.active), care: c.care.filter(x => x.active) }, { cost: false, price: showPrices })
  return { ...r, products: r.products.map(p => ({ ...p, supplierId: '', hours: 0 })), cables: r.cables.map(x => ({ ...x, supplierId: '', hoursPer100m: 0 })), setup: { ...r.setup, hourPrice: 0 } }
}
/** Enough to draw a shared plan: names and shapes of the products on it, and nothing about money. */
export function drawingCatalog(c: Catalog, productIds: Iterable<string>): Catalog {
  const used = new Set(productIds)
  const r = redact({ ...c, products: c.products.filter(p => used.has(p.id)), care: [] }, { cost: false, price: false })
  return { ...r, products: r.products.map(p => ({ ...p, supplierId: '', hours: 0, sku: '', accessories: [], parts: [] })), cables: r.cables.map(x => ({ ...x, supplierId: '', hoursPer100m: 0 })) }
}
