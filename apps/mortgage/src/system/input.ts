import { schemas as s } from '@sys/core'
import { z } from 'zod'
import { FEE_GROUPS, FEE_KINDS, GOALS, POINT_STEP } from './model'

const rate = z.number().min(0).max(40)
const money = s.money.max(1e11)
const months = z.number().int().min(0).max(480)
export const goal = z.enum(GOALS)
export const points = z.number().min(-5).max(10).refine(n => Number.isInteger(n / POINT_STEP), 'points go up in quarters')

export const facts = z.object({
  goal, property: s.short, price: money, income: money, rent: money, taxYear: money, insuranceYear: money, hoaMonth: money,
  current: z.object({ balance: money, ratePct: rate, payment: money }).nullable(),
  debts: z.array(z.object({ id: s.id, name: s.need.max(60), balance: money, ratePct: rate, payment: money })).max(20),
})
export const choice = z.object({
  id: s.id, name: s.short.max(60), productId: s.id, points, feeId: s.id, feeDiscountPct: s.percent, financeFees: z.boolean(),
  down: money, cashOut: money, payDebts: z.array(s.id).max(20), keep: z.boolean(), secondId: s.id.or(z.literal('')), secondAmount: money,
  buydown: z.enum(['none', '1-0', '2-1', '3-2-1']), buydownBy: z.enum(['seller', 'borrower']),
  biweekly: z.boolean(), extraMonthly: money, onceAmount: money, onceMonth: z.number().int().min(1).max(480),
})
/** Four options is the most that can be read side by side. */
export const choices = z.array(choice).max(4).refine(l => new Set(l.map(c => c.id)).size === l.length, 'each option once')

export const product = z.object({
  id: s.id.optional(), name: s.name2, about: s.text, active: z.boolean(), isPublic: z.boolean(), use: z.enum(['first', 'second']),
  months: z.number().int().min(12).max(480), interestOnly: months, fixedMonths: months, laterRatePct: rate,
  rates: z.array(z.object({ points, ratePct: rate })).min(1).max(20).refine(l => new Set(l.map(r => r.points)).size === l.length, 'each points value once'),
  minLoan: money, maxLoan: money, maxLtvPct: z.number().min(1).max(125), insurancePct: z.number().min(0).max(10), marginPct: z.number().min(0).max(20),
}).refine(p => p.interestOnly < p.months && p.fixedMonths < p.months, 'the first period must be shorter than the loan')
export const feeTemplate = z.object({
  id: s.id.optional(), name: s.name2, goal: z.enum([...GOALS, 'any']), active: z.boolean(),
  items: z.array(z.object({ id: s.id, name: s.name2, group: z.enum(FEE_GROUPS), kind: z.enum(FEE_KINDS), value: z.number().min(0).max(1e11) })
    .refine(f => f.kind === 'amount' ? Number.isInteger(f.value) : f.value <= (f.kind.startsWith('pct') ? 20 : 36), 'value out of range')).max(40),
})
export const lending = z.object({
  rules: z.object({
    propertyTaxPct: z.number().min(0).max(20), homeInsurancePct: z.number().min(0).max(20), growthPct: z.number().min(-20).max(30), rentGrowthPct: z.number().min(-20).max(30),
    savingsPct: z.number().min(-20).max(30), sellingPct: z.number().min(0).max(30), insuredAbovePct: s.percent, insuredUntilPct: s.percent, housingLimitPct: s.percent, debtLimitPct: s.percent, disclaimer: s.name2,
  }),
  documents: z.array(z.object({ id: s.id, name: s.name2, goal: z.enum([...GOALS, 'any']) })).max(40), reviewDropPct: z.number().min(0.1).max(10),
})
/** What a visitor types in the calculator. */
export const visitor = z.object({ goal, price: money.min(1), down: money, income: money, cashOut: money, balance: money, ratePct: rate, payment: money })
/** The calculator as it goes with a request, together with the loans the visitor marked. */
export const interest = visitor.extend({ productIds: z.array(s.id).max(4) })
export type Visitor = z.infer<typeof visitor>
