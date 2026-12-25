import type { Money, Rec, Text, VersionStatus } from '@sys/core'

export const POINT_STEP = 0.25
/** One line of a rate sheet: pay this many points (percent of the loan) and get this rate. Negative points are a credit. */
export interface RateStep { points: number; ratePct: number }
export interface LoanProduct extends Rec {
  name: Text; about: Text; active: boolean; isPublic: boolean
  /** 'second' loans sit behind a first loan, like a home-equity line. */
  use: 'first' | 'second'
  months: number
  /** Months at the start when only interest is paid. */
  interestOnly: number
  /** The rate is fixed for this many months, then moves to laterRatePct. 0 means fixed for the whole term. */
  fixedMonths: number; laterRatePct: number
  rates: RateStep[]
  minLoan: Money; maxLoan: Money; maxLtvPct: number
  /** Yearly mortgage insurance while the loan is above rules.insuredAbovePct of the price. */
  insurancePct: number
  /** The company's income as a percentage of the loan. Needs the 'costs' permission. */
  marginPct: number
}

export const FEE_GROUPS = ['lender', 'services', 'government', 'prepaid'] as const
export type FeeGroup = (typeof FEE_GROUPS)[number]
export const FEE_KINDS = ['amount', 'pctLoan', 'pctPrice', 'monthsTax', 'monthsInsurance'] as const
export interface FeeItem { id: string; name: Text; group: FeeGroup; kind: (typeof FEE_KINDS)[number]; /** Money for 'amount', otherwise a percentage or a number of months. */ value: number }
export interface FeeTemplate extends Rec { name: Text; goal: Goal | 'any'; active: boolean; items: FeeItem[] }

/** Assumptions behind every calculation. A plan version keeps the ones it was made with. */
export interface Rules {
  propertyTaxPct: number; homeInsurancePct: number; growthPct: number; rentGrowthPct: number; savingsPct: number; sellingPct: number
  insuredAbovePct: number; insuredUntilPct: number; housingLimitPct: number; debtLimitPct: number
  disclaimer: Text
}
export interface Lending extends Rec { rules: Rules; documents: { id: string; name: Text; goal: Goal | 'any' }[]; reviewDropPct: number }

export const GOALS = ['purchase', 'refinance'] as const
export type Goal = (typeof GOALS)[number]
export interface Debt { id: string; name: string; balance: Money; ratePct: number; payment: Money }
export interface Facts {
  goal: Goal; property: string; price: Money; income: Money; rent: Money
  taxYear: Money; insuranceYear: Money; hoaMonth: Money
  current: { balance: Money; ratePct: number; payment: Money } | null
  debts: Debt[]
}
export const BUYDOWNS = { none: [], '1-0': [1], '2-1': [2, 1], '3-2-1': [3, 2, 1] } as const
export interface Choice {
  id: string; name: string; productId: string; points: number; feeId: string; feeDiscountPct: number; financeFees: boolean
  /** Purchase only. */
  down: Money
  /** Refinance only: cash taken out, debts paid off, and whether the current loan stays with a second loan behind it. */
  cashOut: Money; payDebts: string[]; keep: boolean
  secondId: string; secondAmount: Money
  buydown: keyof typeof BUYDOWNS; buydownBy: 'seller' | 'borrower'
  biweekly: boolean; extraMonthly: Money; onceAmount: Money; onceMonth: number
}
/** The catalog entries a scenario was calculated with, frozen with it. */
export interface Used { product: LoanProduct; second: LoanProduct | null; fees: FeeTemplate }

/** Running totals at the end of a year. Year 0 is the day of closing. */
export interface YearRow { year: number; balance: Money; paid: Money; interest: Money; insurance: Money; debtInterest: Money; monthly: Money }
export interface Monthly { loan: Money; second: Money; insurance: Money; tax: Money; home: Money; hoa: Money; debts: Money }
export interface PlanCalc {
  title: Text; loan: Money; second: Money; ratePct: number; aprPct: number; blendedPct: number; ltvPct: number; months: number
  monthly: Monthly; housing: Money; total: Money
  /** Payments that differ from the first one, with the month they start. */
  steps: { month: number; payment: Money }[]
  fees: { name: Text; group: FeeGroup; amount: Money }[]
  closing: Money; prepaid: Money; financed: Money; subsidy: Money; cashToClose: Money; cashInHand: Money
  payoffMonth: number; years: YearRow[]
  savingMonthly: Money | null; breakEven: number | null
  housingPct: number; debtPct: number
  problems: Text[]; warnings: Text[]
  margin: Money
}
export interface Baseline { monthly: Monthly; housing: Money; total: Money; ratePct: number; payoffMonth: number; years: YearRow[] }
export interface Scenario { choice: Choice; used: Used; calc: PlanCalc }

export interface PlanVersion {
  n: number; status: VersionStatus; facts: Facts; scenarios: Scenario[]; now: Baseline | null
  recommendedId: string; stayYears: number; message: string; video: string
  currency: string; rules: Rules
  createdAt: string; sentAt?: string; validUntil?: string; viewedAt?: string; lastViewedAt?: string; views: number
  decidedAt?: string; chosenId?: string; chosenBy?: string; reason?: string
}
/** Who may see a plan follows from its customer, so a plan has no owner of its own. */
export interface Plan extends Rec {
  number: string; customerId: string; token: string; createdAt: string; versions: PlanVersion[]
  messages: { at: string; from: 'customer' | 'staff'; by: string; text: string }[]
}
/** Customer link token to plan. The token is the id. */
export interface PlanLink extends Rec { planId: string }

export const FILE_STAGES = ['opened', 'documents', 'review', 'approved', 'signing', 'funded'] as const
export type FileStage = (typeof FILE_STAGES)[number]
export const DOC_STATES = ['needed', 'received', 'accepted', 'fix'] as const
export interface FileDoc { id: string; name: Text; state: (typeof DOC_STATES)[number]; note: string }
export interface LoanFile extends Rec {
  number: string; planId: string; versionN: number; customerId: string; createdAt: string; stage: FileStage
  history: { at: string; by: string; stage: FileStage }[]; goal: Goal; property: string; price: Money; currency: string
  scenario: Scenario; closing: string; docs: FileDoc[]; note: string
}
export interface RateChange extends Rec { at: string; by: string; product: Text; before: RateStep[]; after: RateStep[] }
