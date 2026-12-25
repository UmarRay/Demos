import type { Money, Rec, Text } from '@sys/core'

export const SERVICES = ['wrap', 'ppf', 'tint'] as const
export type Service = (typeof SERVICES)[number]
export const BODIES = ['hatch', 'sedan', 'coupe', 'suv', 'pickup', 'van'] as const
export type Body = (typeof BODIES)[number]
/** Parts covered by vinyl or protection film, and glass covered by tint. */
export const PANELS = ['hood', 'roof', 'trunk', 'fenders', 'doorsFront', 'doorsRear', 'quarters', 'bumperFront', 'bumperRear', 'sills', 'mirrors'] as const
export const GLASS = ['windshield', 'glassFront', 'glassRear', 'glassBack'] as const
export type Part = (typeof PANELS)[number] | (typeof GLASS)[number]
export const partsOf = (s: Service): readonly Part[] => (s === 'tint' ? GLASS : PANELS)
export const FINISHES = ['gloss', 'satin', 'matte', 'metallic', 'chrome', 'carbon'] as const
export type Finish = (typeof FINISHES)[number]
export const PATTERNS = ['stripes', 'side', 'twotone', 'geo', 'wave'] as const
export type Pattern = (typeof PATTERNS)[number]

/** A size of car. base is the price of covering the whole car with a film whose factor is 100%. */
export interface CarClass extends Rec { name: Text; body: Body; order: number; base: Record<Service, Money>; hours: Record<Service, number>; paintM2: number; glassM2: number }
export interface CarModel extends Rec { make: string; model: string; classId: string }
export interface FilmColor {
  id: string; name: Text; hex: string; code: string
  /** Light that passes through a tint, in percent. */
  vlt?: number
}
export interface Film extends Rec {
  service: Service; name: Text; about: Text; finish: Finish
  /** Clear film keeps the car's own colour. */
  clear: boolean
  factorPct: number; costPerM: Money; rollWidth: number; years: number
  supplierId: string; active: boolean; isPublic: boolean; colors: FilmColor[]
}
export interface Package extends Rec {
  service: Service; name: Text; about: Text; parts: Part[]; active: boolean
  /** Share of the full price. Empty: the sum of its parts' shares. */
  pricePct: number | null
}
export interface Design extends Rec { name: Text; pattern: Pattern; price: Money; cost: Money; active: boolean }
export interface Extra extends Rec { name: Text; services: Service[]; price: Money; cost: Money; active: boolean }
/** One record per company, with the company's id. */
export interface Rules extends Rec {
  /** Share of the full price per part. Body parts add up to 100, and so does the glass. */
  shares: Record<Part, number>
  /** Added when the customer picks parts one by one. */
  customPct: number
  wastePct: number; hourCost: Money
  /** Taking off an old film, as a share of the full base price for the same parts. */
  removalPct: number
  /** Amounts found by percentage are rounded to this step. */
  step: Money
  /** Front side glass below this lets too little light through in many places. */
  legalVlt: number
}
export interface Catalog { classes: CarClass[]; models: CarModel[]; films: Film[]; packages: Package[]; designs: Design[]; extras: Extra[]; rules: Rules }

export interface Branch { id: string; name: Text; address: Text; phone: string }
/** Look and content of the public studio. One record per company, with the company's id. */
export interface Studio extends Rec {
  color: string; logo: string; title: Text; branches: Branch[]
  /** Standing instructions sent with every AI picture, once a service is connected. */
  aiPrompt: string; aiMonthly: number; aiUsed: { month: string; n: number }
}
export interface Traffic extends Rec { day: string; views: number; previews: number }
export interface Photo extends Rec { image: string; at: string }

export const DEFAULT_RULES: Omit<Rules, 'id' | 'companyId'> = {
  shares: {
    hood: 13, roof: 12, trunk: 8, fenders: 9, doorsFront: 14, doorsRear: 12, quarters: 11, bumperFront: 9, bumperRear: 7, sills: 3, mirrors: 2,
    windshield: 35, glassFront: 20, glassRear: 20, glassBack: 25,
  },
  customPct: 10, wastePct: 15, hourCost: 2500, removalPct: 18, step: 500, legalVlt: 35,
}
export const DEFAULT_STUDIO: Omit<Studio, 'id' | 'companyId'> = {
  color: '', logo: '', title: { ar: 'شوف سيارتك باللون الجديد', en: 'See your car in its new colour' }, branches: [], aiPrompt: '', aiMonthly: 100, aiUsed: { month: '', n: 0 },
}
