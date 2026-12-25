import {
  AppError, STAGES, addDays, can, companyBySlug, coreMethods, dayOf, freeSlots, limited, nextNumber, open, owned, randomId, schemas as s, secured,
  type Appointment, type AuthedCtx, type Company, type CoreMethods, type Ctx, type Customer, type Stage, type Store, type System, type User,
} from '@sys/core'
import { z } from 'zod'
import { affordable, baseline, calculate, defaultLending, levelPayment, newChoice, newFacts, yearAt } from './engine'
import * as f from './input'
import {
  DOC_STATES, FILE_STAGES, type Choice, type Facts, type FeeTemplate, type FileStage, type Goal, type Lending, type LoanFile, type LoanProduct, type Plan, type PlanCalc, type PlanLink, type PlanVersion,
  type RateChange, type RateStep, type Scenario, type Used,
} from './model'

// ---------- catalog ----------
export interface Catalog { products: LoanProduct[]; fees: FeeTemplate[]; lending: Lending }
export const readCatalog = (store: Store, companyId: string): Catalog => ({
  products: store.list<LoanProduct>('loanProducts', companyId), fees: store.list<FeeTemplate>('feeTemplates', companyId),
  lending: store.get<Lending>('lending', companyId) ?? defaultLending(companyId),
})
const noMargin = <T extends LoanProduct | null>(p: T): T => p && { ...p, marginPct: 0 }
export const withoutMargins = (c: Catalog): Catalog => ({ ...c, products: c.products.map(noMargin) })
const hideMargin = (x: Scenario): Scenario => ({ ...x, used: { ...x.used, product: noMargin(x.used.product), second: noMargin(x.used.second) }, calc: { ...x.calc, margin: 0 } })
const ifActive = <T extends { active: boolean }>(x: T | undefined) => x?.active ? x : undefined
/** What a visitor can be offered: public first loans and the fees for that goal. */
const publicOffer = (c: Catalog, goal: Goal) => ({
  products: c.products.filter(p => p.active && p.isPublic && p.use === 'first'),
  fees: c.fees.find(x => x.active && x.goal === goal) ?? c.fees.find(x => x.active && x.goal === 'any') ?? { id: 'none', companyId: '', name: { ar: '', en: '' }, goal: 'any', active: true, items: [] } satisfies FeeTemplate,
})

/** The best rate without points that someone could get today on the same kind of loan. */
function rateToday(c: Catalog, like: LoanProduct) {
  const rates = c.products.filter(p => p.active && p.use === like.use && p.months <= like.months && !p.fixedMonths && !p.interestOnly).map(p => ({ p, rate: p.rates.find(r => r.points === 0)?.ratePct }))
  return rates.filter((r): r is { p: LoanProduct; rate: number } => r.rate !== undefined).sort((a, b) => b.p.months - a.p.months || a.rate - b.rate)[0]
}

// ---------- plans ----------
export const latest = (p: Plan) => p.versions[p.versions.length - 1]
/** What the customer's link shows: the newest version that was ever sent. */
export const published = (p: Plan) => p.versions.findLast(v => v.status !== 'draft')
export type PlanState = PlanVersion['status'] | 'viewed' | 'expired'
const isExpired = (v: PlanVersion, today: string) => v.status === 'sent' && !!v.validUntil && v.validUntil < today
export const stateOf = (v: PlanVersion, today: string): PlanState => isExpired(v, today) ? 'expired' : v.status === 'sent' && v.viewedAt ? 'viewed' : v.status

/** Reads the catalog entries for a choice. An unchanged choice keeps the ones it was saved with, so its rate stays. */
function usedFor(cat: Catalog, c: Choice, old?: Scenario): Used {
  const same = old && old.choice.productId === c.productId && old.choice.points === c.points && old.choice.feeId === c.feeId && old.choice.secondId === c.secondId
  if (same) return old.used
  const product = cat.products.find(p => p.id === c.productId), fees = cat.fees.find(x => x.id === c.feeId), second = c.secondId ? cat.products.find(p => p.id === c.secondId) : null
  if (!ifActive(product) || !ifActive(fees) || (second !== null && !ifActive(second))) throw new AppError('gone', 409)
  return { product: product!, fees: fees!, second: second ?? null }
}
export const scenario = (cat: Catalog, facts: Facts, choice: Choice, rules = cat.lending.rules, old?: Scenario): Scenario => {
  const used = usedFor(cat, choice, old)
  return { choice, used, calc: calculate(facts, choice, used, rules) }
}
const stillThere = (facts: Facts, c: Choice): Choice => ({ ...c, payDebts: c.payDebts.filter(id => facts.debts.some(d => d.id === id)) })

export const newVersion = (ctx: { now: Date }, company: Company, cat: Catalog, n: number, facts: Facts): PlanVersion => ({
  n, status: 'draft', facts, scenarios: [], now: baseline(facts), recommendedId: '', stayYears: 7, message: '', video: '',
  currency: company.settings.currency, rules: cat.lending.rules, createdAt: ctx.now.toISOString(), views: 0,
})
export function newPlan(ctx: Ctx, customerId: string, version: PlanVersion, id = randomId(), token = randomId(24)): Plan {
  const companyId = ctx.company!.id
  const plan: Plan = { id, companyId, number: nextNumber(ctx, 'M'), customerId, token, createdAt: ctx.now.toISOString(), versions: [version], messages: [] }
  ctx.store.put<PlanLink>('planLinks', { id: token, companyId, planId: id })
  return ctx.store.put('plans', plan)
}

const customerOf = (ctx: AuthedCtx, id: string, teamWide = false) => owned<Customer>(ctx, 'customers', id, teamWide)
/** The caller's customers. Plans and files follow their customer, so moving a customer moves them too. */
const visible = (ctx: AuthedCtx, teamWide = false) => new Map(ctx.store.list<Customer>('customers', ctx.company.id)
  .filter(c => teamWide || can(ctx.user.role, 'sales.all') || c.ownerId === ctx.user.id).map(c => [c.id, c]))
function planOf(ctx: AuthedCtx, id: string) {
  const plan = owned<Plan>(ctx, 'plans', id)
  return { plan, customer: customerOf(ctx, plan.customerId) }
}
const planFor = (ctx: AuthedCtx, p: Plan): Plan => can(ctx.user.role, 'costs') ? p : { ...p, versions: p.versions.map(v => ({ ...v, scenarios: v.scenarios.map(hideMargin) })) }
const fileFor = (ctx: AuthedCtx, x: LoanFile): LoanFile => can(ctx.user.role, 'costs') ? x : { ...x, scenario: hideMargin(x.scenario) }
const checkDiscount = (ctx: AuthedCtx, list: Choice[]) => {
  if (list.some(c => c.feeDiscountPct > ctx.user.maxDiscountPct)) throw new AppError('discount', 403, String(ctx.user.maxDiscountPct))
}

export function bump(ctx: Ctx, customerId: string, stage: Stage) {
  const c = ctx.store.get<Customer>('customers', customerId)
  if (c && (c.stage === 'lost' || STAGES.indexOf(stage) > STAGES.indexOf(c.stage))) ctx.store.put('customers', { ...c, stage })
}

/** Choosing an option locks the version and opens the loan file in the same step. */
function choose(ctx: Ctx, plan: Plan, v: PlanVersion, scenarioId: string, by: string) {
  const picked = v.scenarios.find(x => x.choice.id === scenarioId)
  if (!picked) throw new AppError('not_found', 404)
  Object.assign(v, { status: 'approved', chosenId: scenarioId, chosenBy: by, decidedAt: ctx.now.toISOString() })
  plan.versions = plan.versions.filter(x => x.n <= v.n) // an unsent newer draft is void
  const { lending } = readCatalog(ctx.store, plan.companyId)
  const file: LoanFile = {
    id: randomId(), companyId: plan.companyId, number: nextNumber(ctx, 'F'), planId: plan.id, versionN: v.n, customerId: plan.customerId, createdAt: ctx.now.toISOString(),
    stage: 'opened', history: [{ at: ctx.now.toISOString(), by, stage: 'opened' }], goal: v.facts.goal, property: v.facts.property, price: v.facts.price, currency: v.currency, scenario: picked,
    closing: dayOf(addDays(ctx.now, 45)), docs: lending.documents.filter(d => d.goal === 'any' || d.goal === v.facts.goal).map(d => ({ id: d.id, name: d.name, state: 'needed', note: '' })), note: '',
  }
  ctx.store.put('files', file)
  ctx.store.put('plans', plan)
  bump(ctx, plan.customerId, 'won')
  ctx.log('plan.chosen', plan.number)
  return file
}

// ---------- the customer's side ----------
/** The borrower sees costs and payments. Company income, debt ratios and staff warnings stay inside. */
export type PublicCalc = Omit<PlanCalc, 'margin' | 'housingPct' | 'debtPct' | 'warnings'>
export const publicCalc = ({ margin: _m, housingPct: _h, debtPct: _d, warnings: _w, ...c }: PlanCalc): PublicCalc => c
function byToken(ctx: Ctx, token: string) {
  const link = ctx.store.get<PlanLink>('planLinks', token)
  const plan = link && ctx.store.get<Plan>('plans', link.planId)
  const v = plan && published(plan)
  const company = plan && ctx.store.get<Company>('companies', plan.companyId)
  if (!plan || !v || !company?.active) throw new AppError('not_found', 404)
  return { plan, v, company }
}
function visitorFacts(i: f.Visitor, cat: Catalog): Facts {
  const facts = { ...newFacts(i.goal, i.price, cat.lending.rules), income: i.income }
  return i.goal === 'refinance' ? { ...facts, current: { balance: i.balance, ratePct: i.ratePct, payment: i.payment } } : facts
}
const visitorChoice = (id: string, p: LoanProduct, fees: FeeTemplate, i: f.Visitor): Choice => ({ ...newChoice(id, p, fees, i.goal === 'purchase' ? i.down : 0), cashOut: i.goal === 'refinance' ? i.cashOut : 0 })

const mineOnly = {
  // ---------- catalog and rules ----------
  'lending.get': secured('user', s.none, ctx => {
    const c = readCatalog(ctx.store, ctx.company.id)
    return can(ctx.user.role, 'costs') ? c : withoutMargins(c)
  }),
  'loans.save': secured('catalog', f.product, (ctx, i) => {
    const old = i.id ? owned<LoanProduct>(ctx, 'loanProducts', i.id) : undefined
    const rates = [...i.rates].sort((a, b) => a.points - b.points)
    const next: LoanProduct = { ...i, rates, id: old?.id ?? randomId(), companyId: ctx.company.id }
    if (old && JSON.stringify(old.rates) !== JSON.stringify(rates)) recordRates(ctx, next, old.rates)
    ctx.log('loan.saved', i.name.ar || i.name.en)
    return ctx.store.put('loanProducts', next)
  }),
  /** Moves every rate of the chosen products together, the way a rate sheet changes from one day to the next. */
  'rates.shift': secured('catalog', z.object({ ids: z.array(s.id).min(1).max(100), by: z.number().min(-5).max(5).refine(n => n !== 0) }), (ctx, i) => {
    for (const id of new Set(i.ids)) {
      const p = owned<LoanProduct>(ctx, 'loanProducts', id)
      const rates = p.rates.map(r => ({ ...r, ratePct: Math.min(40, Math.max(0, Math.round((r.ratePct + i.by) * 1000) / 1000)) }))
      recordRates(ctx, p, p.rates, rates)
      ctx.store.put('loanProducts', { ...p, rates })
    }
    ctx.log('rates.shifted', `${i.by > 0 ? '+' : ''}${i.by}%`)
  }),
  'rates.history': secured('catalog', s.none, ctx => ctx.store.list<RateChange>('rateChanges', ctx.company.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30)),
  'fees.save': secured('catalog', f.feeTemplate, (ctx, i) => {
    if (i.id) owned<FeeTemplate>(ctx, 'feeTemplates', i.id)
    ctx.log('fees.saved', i.name.ar || i.name.en)
    return ctx.store.put<FeeTemplate>('feeTemplates', { ...i, id: i.id ?? randomId(), companyId: ctx.company.id })
  }),
  'rules.save': secured('catalog', f.lending, (ctx, i) => {
    ctx.log('rules.saved', '')
    return ctx.store.put<Lending>('lending', { ...i, id: ctx.company.id, companyId: ctx.company.id })
  }),

  // ---------- plans ----------
  'plans.list': secured('sales', s.none, ctx => {
    const who = visible(ctx), today = dayOf(ctx.now)
    return ctx.store.list<Plan>('plans', ctx.company.id).filter(p => who.has(p.customerId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(p => {
      const v = latest(p), best = v.scenarios.find(x => x.choice.id === (v.chosenId ?? v.recommendedId)) ?? v.scenarios[0]
      return {
        id: p.id, number: p.number, customerId: p.customerId, customer: who.get(p.customerId)!.name, createdAt: p.createdAt, goal: v.facts.goal, state: stateOf(v, today), n: v.n,
        options: v.scenarios.length, loan: best?.calc.loan ?? 0, monthly: best?.calc.housing ?? 0, currency: v.currency, validUntil: v.validUntil, views: v.views, lastViewedAt: v.lastViewedAt,
        waiting: p.messages.at(-1)?.from === 'customer',
      }
    })
  }),
  'plans.get': secured('sales', z.object({ id: s.id }), (ctx, i) => {
    const { plan, customer } = planOf(ctx, i.id)
    const file = ctx.store.list<LoanFile>('files', ctx.company.id).find(x => x.planId === plan.id)
    return { plan: planFor(ctx, plan), customer, state: stateOf(latest(plan), dayOf(ctx.now)), fileId: file?.id ?? null }
  }),
  /** A new plan starts from the customer's last one, so income and debts are typed once. */
  'plans.create': secured('sales', z.object({ customerId: s.id, goal: f.goal }), (ctx, i) => {
    const customer = customerOf(ctx, i.customerId)
    const cat = readCatalog(ctx.store, ctx.company.id)
    const last = ctx.store.list<Plan>('plans', ctx.company.id).filter(p => p.customerId === i.customerId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
    const old = last && latest(last).facts
    const facts: Facts = old && last && latest(last).currency === ctx.company.settings.currency
      ? { ...old, goal: i.goal, current: i.goal === 'refinance' ? old.current ?? { balance: 0, ratePct: 0, payment: 0 } : null }
      : { ...newFacts(i.goal, 0, cat.lending.rules), current: i.goal === 'refinance' ? { balance: 0, ratePct: 0, payment: 0 } : null }
    const plan = newPlan(ctx, customer.id, newVersion(ctx, ctx.company, cat, 1, facts))
    if (!customer.ownerId) ctx.store.put('customers', { ...customer, ownerId: ctx.user.id })
    ctx.log('plan.created', plan.number)
    return { id: plan.id }
  }),
  /** Calculates without saving, while the officer is typing. */
  'plans.preview': secured('sales', z.object({ id: s.id, facts: f.facts, choices: f.choices, reprice: z.boolean().default(false) }), (ctx, i) => {
    const v = latest(planOf(ctx, i.id).plan)
    const cat = readCatalog(ctx.store, ctx.company.id)
    const rules = i.reprice ? cat.lending.rules : v.rules
    return {
      now: baseline(i.facts),
      scenarios: i.choices.map(c => scenario(cat, i.facts, stillThere(i.facts, c), rules, i.reprice ? undefined : v.scenarios.find(x => x.choice.id === c.id))).map(x => can(ctx.user.role, 'costs') ? x : hideMargin(x)),
    }
  }),
  /**
   * Saves the open draft. Editing after sending starts a new version and keeps the old one.
   * Options keep the rates they were saved with, unless their product or points change or reprice is set.
   */
  'plans.save': secured('sales', z.object({
    id: s.id, n: z.number().int(), facts: f.facts, choices: f.choices, recommendedId: s.id.or(z.literal('')), stayYears: z.number().int().min(1).max(30),
    message: s.long, video: z.url({ protocol: /^https$/ }).max(500).or(z.literal('')), reprice: z.boolean().default(false),
  }), (ctx, i) => {
    const { plan } = planOf(ctx, i.id)
    let v = latest(plan)
    if (v.n !== i.n) throw new AppError('stale', 409)
    if (v.status === 'approved') throw new AppError('locked', 409)
    checkDiscount(ctx, i.choices)
    const cat = readCatalog(ctx.store, ctx.company.id)
    const before = v.scenarios
    if (v.status !== 'draft') plan.versions.push((v = { ...newVersion(ctx, ctx.company, cat, v.n + 1, v.facts), rules: v.rules, currency: v.currency }))
    if (i.reprice) Object.assign(v, { rules: cat.lending.rules, currency: ctx.company.settings.currency })
    const scenarios = i.choices.map(c => scenario(cat, i.facts, stillThere(i.facts, c), v.rules, i.reprice ? undefined : before.find(x => x.choice.id === c.id)))
    Object.assign(v, {
      facts: i.facts, scenarios, now: baseline(i.facts), stayYears: i.stayYears, message: i.message, video: i.video,
      recommendedId: scenarios.some(x => x.choice.id === i.recommendedId) ? i.recommendedId : '',
    })
    ctx.store.put('plans', plan)
    return planFor(ctx, plan)
  }),
  'plans.send': secured('sales', z.object({ id: s.id }), (ctx, i) => {
    const { plan } = planOf(ctx, i.id)
    const v = latest(plan)
    if (v.status !== 'draft') throw new AppError('locked', 409)
    if (!v.scenarios.length) throw new AppError('empty', 409)
    if (v.scenarios.some(x => x.calc.problems.length)) throw new AppError('has_problems', 409)
    for (const x of plan.versions) if (x.n < v.n && x.status === 'sent') x.status = 'superseded'
    Object.assign(v, { status: 'sent', sentAt: ctx.now.toISOString(), validUntil: dayOf(addDays(ctx.now, ctx.company.settings.validDays)) })
    ctx.store.put('plans', plan)
    bump(ctx, plan.customerId, 'quoted')
    ctx.log('plan.sent', plan.number)
    return planFor(ctx, plan)
  }),
  /** For customers who decide by phone or in the office. */
  'plans.choose': secured('sales', z.object({ id: s.id, scenarioId: s.id, by: s.need }), (ctx, i) => {
    const { plan } = planOf(ctx, i.id)
    const v = latest(plan)
    if (v.status !== 'sent') throw new AppError('not_sent', 409)
    if (isExpired(v, dayOf(ctx.now))) throw new AppError('expired', 409)
    return { fileId: choose(ctx, plan, v, i.scenarioId, i.by).id }
  }),
  'plans.reply': secured('sales', z.object({ id: s.id, text: s.long.min(1) }), (ctx, i) => {
    const { plan } = planOf(ctx, i.id)
    plan.messages.push({ at: ctx.now.toISOString(), from: 'staff', by: ctx.user.name, text: i.text })
    ctx.store.put('plans', plan)
    return planFor(ctx, plan)
  }),

  // ---------- loan files ----------
  'files.list': secured(['orders', 'sales'], s.none, ctx => {
    const who = visible(ctx, can(ctx.user.role, 'orders'))
    return ctx.store.list<LoanFile>('files', ctx.company.id).filter(x => who.has(x.customerId)).sort((a, b) => a.closing.localeCompare(b.closing)).map(x => ({
      id: x.id, number: x.number, customerId: x.customerId, customer: who.get(x.customerId)!.name, stage: x.stage, closing: x.closing, goal: x.goal, loan: x.scenario.calc.loan, currency: x.currency,
      docs: x.docs.length, accepted: x.docs.filter(d => d.state === 'accepted').length, fix: x.docs.filter(d => d.state === 'fix').length,
    }))
  }),
  'files.get': secured(['orders', 'sales'], z.object({ id: s.id }), (ctx, i) => {
    const file = owned<LoanFile>(ctx, 'files', i.id)
    const { id, name, phone, email } = customerOf(ctx, file.customerId, can(ctx.user.role, 'orders'))
    return { file: fileFor(ctx, file), customer: { id, name, phone, email } }
  }),
  'files.update': secured('orders', z.object({ id: s.id, stage: z.enum(FILE_STAGES), closing: s.day, note: s.long }), (ctx, i) => {
    const x = owned<LoanFile>(ctx, 'files', i.id)
    if (x.stage !== i.stage) {
      x.history.push({ at: ctx.now.toISOString(), by: ctx.user.name, stage: i.stage })
      ctx.log(`file.${i.stage}`, x.number)
    }
    ctx.store.put('files', { ...x, stage: i.stage, closing: i.closing, note: i.note })
  }),
  'files.doc': secured('orders', z.object({ id: s.id, docId: s.id, state: z.enum(DOC_STATES), note: s.short }), (ctx, i) => {
    const x = owned<LoanFile>(ctx, 'files', i.id)
    const d = x.docs.find(y => y.id === i.docId)
    if (!d) throw new AppError('not_found', 404)
    Object.assign(d, { state: i.state, note: i.note })
    ctx.store.put('files', x)
  }),
  'files.addDoc': secured('orders', z.object({ id: s.id, name: s.need.max(100) }), (ctx, i) => {
    const x = owned<LoanFile>(ctx, 'files', i.id)
    if (x.docs.length >= 60) throw new AppError('invalid', 422)
    x.docs.push({ id: randomId(), name: { ar: i.name, en: i.name }, state: 'needed', note: '' })
    ctx.store.put('files', x)
  }),

  /** Past customers whose rate is now clearly above the rate sheet. */
  'reviews.list': secured('sales', s.none, ctx => {
    const who = visible(ctx), cat = readCatalog(ctx.store, ctx.company.id)
    return ctx.store.list<LoanFile>('files', ctx.company.id).filter(x => x.stage === 'funded' && who.has(x.customerId)).flatMap(x => {
      const today = rateToday(cat, x.scenario.used.product), { calc } = x.scenario
      const start = x.history.findLast(h => h.stage === 'funded')!.at
      const gone = Math.max(0, Math.floor((ctx.now.getTime() - new Date(start).getTime()) / (30.4375 * 864e5)))
      const drop = today ? Math.round((calc.ratePct - today.rate) * 1000) / 1000 : 0
      if (!today || drop < cat.lending.reviewDropPct || gone >= calc.months) return []
      const y = Math.floor(gone / 12), balance = y ? yearAt(calc.years, y).balance : calc.loan
      const left = calc.months - gone
      return [{ fileId: x.id, customerId: x.customerId, customer: who.get(x.customerId)!.name, currency: x.currency, was: calc.ratePct, today: today.rate, balance, saving: levelPayment(balance, calc.ratePct, left) - levelPayment(balance, today.rate, left) }]
    }).sort((a, b) => b.saving - a.saving)
  }),

  'insights.get': secured('reports', z.object({ from: s.day, to: s.day }), (ctx, i) => {
    const within = (iso?: string) => { const d = iso && dayOf(new Date(iso)); return !!d && d >= i.from && d <= i.to }
    const { currency } = ctx.company.settings, costs = can(ctx.user.role, 'costs')
    const today = dayOf(ctx.now)
    const customers = visible(ctx, true), people = new Map(ctx.store.list<User>('users', ctx.company.id).map(u => [u.id, u.name]))
    const sent = ctx.store.list<Plan>('plans', ctx.company.id).filter(p => within(published(p)?.sentAt)).map(p => ({ p, v: published(p)! }))
    const all = ctx.store.list<LoanFile>('files', ctx.company.id).filter(x => within(x.createdAt))
    // Amounts in another currency (after a settings change) are never added together.
    const same = all.filter(x => x.currency === currency)
    const loans = (l: LoanFile[]) => l.reduce((n, x) => n + x.scenario.calc.loan, 0)
    const officerOf = (customerId: string) => customers.get(customerId)?.ownerId ?? ''
    const group = (key: (x: LoanFile) => string) => Object.entries(Object.groupBy(same, key)).map(([key, l]) => ({ key, count: l!.length, total: loans(l!) }))
    const officers = new Set([...sent.map(x => officerOf(x.p.customerId)), ...same.map(x => officerOf(x.customerId))])
    const chosen = sent.filter(x => x.v.status === 'approved').length
    return {
      currency, volume: loans(same), files: all.length, otherCurrency: all.length - same.length, funded: loans(same.filter(x => x.stage === 'funded')),
      sent: sent.length, viewed: sent.filter(x => x.v.views > 0).length, chosen, winRate: sent.length ? (chosen / sent.length) * 100 : 0,
      income: costs ? same.reduce((n, x) => n + x.scenario.calc.margin, 0) : null,
      averageRate: loans(same) ? same.reduce((n, x) => n + x.scenario.calc.ratePct * x.scenario.calc.loan, 0) / loans(same) : 0,
      months: group(x => dayOf(new Date(x.createdAt)).slice(0, 7)).sort((a, b) => a.key.localeCompare(b.key)),
      products: group(x => x.scenario.used.product.id).map(g => ({ ...g, name: same.find(x => x.scenario.used.product.id === g.key)!.scenario.used.product.name })).sort((a, b) => b.total - a.total),
      stages: FILE_STAGES.map((key: FileStage) => ({ key, count: all.filter(x => x.stage === key).length })),
      officers: [...officers].map(id => {
        const plans = sent.filter(x => officerOf(x.p.customerId) === id)
        return { id, name: people.get(id) ?? '', sent: plans.length, viewed: plans.filter(x => x.v.views > 0).length, chosen: plans.filter(x => x.v.status === 'approved').length, expired: plans.filter(x => isExpired(x.v, today)).length, volume: loans(same.filter(x => officerOf(x.customerId) === id)) }
      }).sort((a, b) => b.volume - a.volume),
    }
  }),

  // ---------- public site ----------
  'site.loans': open(z.object({ slug: s.short }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug), cat = readCatalog(ctx.store, c.id), show = c.settings.publicPrices
    return {
      demo: ctx.demo, disclaimer: cat.lending.rules.disclaimer,
      products: publicOffer(cat, 'purchase').products.map(p => ({ id: p.id, name: p.name, about: p.about, months: p.months, fixedMonths: p.fixedMonths, maxLtvPct: p.maxLtvPct, ratePct: show ? p.rates.find(r => r.points === 0)?.ratePct ?? p.rates[0].ratePct : null })),
    }
  }),
  /** Every public product for the visitor's numbers, side by side. Null when the company keeps its rates private. */
  'site.compare': limited(120, open(z.object({ slug: s.short, input: f.visitor }), (ctx, { slug, input }) => {
    const c = companyBySlug(ctx, slug)
    if (!c.settings.publicPrices) return null
    const cat = readCatalog(ctx.store, c.id), facts = visitorFacts(input, cat), { products, fees } = publicOffer(cat, input.goal)
    return { now: baseline(facts), options: products.map(p => ({ productId: p.id, calc: publicCalc(calculate(facts, visitorChoice('x', p, fees, input), { product: p, second: null, fees }, cat.lending.rules)) })) }
  })),
  'site.afford': limited(120, open(z.object({ slug: s.short, income: s.money.max(1e10), debts: s.money.max(1e10), down: s.money.max(1e11), productId: s.id }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug), cat = readCatalog(ctx.store, c.id)
    const p = publicOffer(cat, 'purchase').products.find(x => x.id === i.productId)
    if (!p) throw new AppError('not_found', 404)
    return c.settings.publicPrices ? affordable(i, p, cat.lending.rules) : null
  })),
  /** A visitor's request: a new customer, a requested meeting and, if they used the calculator, a draft plan. */
  'site.request': open(z.object({
    slug: s.short, name: s.need, phone: z.string().trim().regex(/^[+\d][\d\s()-]{5,24}$/), email: s.email, address: s.short, note: s.long,
    // The shared booking form calls what a visitor asks about 'windows'. Here it is one calculation.
    visit: s.stamp.nullable(), windows: z.array(z.object({ room: s.short, qty: z.literal(1), input: f.interest })).max(1),
  }), (ctx, i) => {
    const company = companyBySlug(ctx, i.slug), companyId = company.id
    ctx.company = company
    if (i.visit && !freeSlots(ctx, company, i.visit.slice(0, 10)).includes(i.visit.slice(11))) throw new AppError('slot_gone', 409)
    const customer = ctx.store.put<Customer>('customers', {
      id: randomId(), companyId, name: i.name, phone: i.phone, email: i.email, address: i.address, source: 'website', ownerId: null, stage: 'lead',
      notes: i.note ? [{ at: ctx.now.toISOString(), by: i.name, text: i.note }] : [], createdAt: ctx.now.toISOString(),
    })
    if (i.visit) ctx.store.put<Appointment>('appointments', { id: randomId(), companyId, customerId: customer.id, userId: null, kind: 'measure', start: i.visit, mins: company.settings.visitMins, status: 'requested', note: '' })
    const ask = i.windows[0]?.input
    if (ask) {
      const cat = readCatalog(ctx.store, companyId), facts = visitorFacts(ask, cat), { products, fees } = publicOffer(cat, ask.goal)
      const v = newVersion(ctx, company, cat, 1, facts)
      if (cat.fees.some(x => x.id === fees.id)) v.scenarios = products.filter(p => ask.productIds.includes(p.id)).map(p => scenario(cat, facts, visitorChoice(randomId(), p, fees, ask)))
      newPlan(ctx, customer.id, v)
    }
    ctx.log('site.request', i.name)
    return { ok: true }
  }),
  'site.quote': open(z.object({ token: s.id }), (ctx, i) => {
    const { plan, v, company } = byToken(ctx, i.token)
    if (!ctx.user) { // staff previews do not count as views
      v.views++
      v.viewedAt ??= ctx.now.toISOString()
      v.lastViewedAt = ctx.now.toISOString()
      ctx.store.put('plans', plan)
    }
    const customer = ctx.store.get<Customer>('customers', plan.customerId)
    const officer = customer?.ownerId ? ctx.store.get<User>('users', customer.ownerId) : undefined
    const file = ctx.store.list<LoanFile>('files', plan.companyId).find(x => x.planId === plan.id)
    const { goal, property, price, rent, taxYear, insuranceYear, hoaMonth } = v.facts
    return {
      demo: ctx.demo, slug: company.slug, company: company.name, phone: company.settings.phone, officer: officer?.name ?? '', customer: customer?.name ?? '',
      number: plan.number, n: v.n, state: stateOf(v, dayOf(ctx.now)), currency: v.currency, validUntil: v.validUntil, sentAt: v.sentAt, stayYears: v.stayYears, message: v.message, video: v.video, recommendedId: v.recommendedId,
      facts: { goal, property, price, rent, taxYear, insuranceYear, hoaMonth }, now: v.now, rules: v.rules,
      scenarios: v.scenarios.map(x => ({ id: x.choice.id, about: x.used.product.about, borrowerPaysSubsidy: x.choice.buydownBy === 'borrower', extraMonthly: x.choice.extraMonthly, biweekly: x.choice.biweekly, calc: publicCalc(x.calc) })),
      chosenId: v.chosenId, chosenBy: v.chosenBy, decidedAt: v.decidedAt, messages: plan.messages,
      file: file ? { number: file.number, stage: file.stage, closing: file.closing, docs: file.docs.map(({ name, state, note }) => ({ name, state, note: state === 'fix' ? note : '' })) } : null,
    }
  }),
  /** The borrower's own what-if on one option, with the rates and assumptions the plan was made with. Nothing is saved. */
  'site.whatif': limited(120, open(z.object({ token: s.id, scenarioId: s.id, biweekly: z.boolean(), extraMonthly: s.money.max(1e9), onceAmount: s.money.max(1e11), onceMonth: z.number().int().min(1).max(480) }), (ctx, { token, scenarioId, ...change }) => {
    const { v } = byToken(ctx, token)
    const x = v.scenarios.find(y => y.choice.id === scenarioId)
    if (!x) throw new AppError('not_found', 404)
    return publicCalc(calculate(v.facts, { ...x.choice, ...change }, x.used, v.rules))
  })),
  'site.decide': open(z.object({ token: s.id, n: z.number().int(), scenarioId: s.id.nullable(), name: s.short, understood: z.boolean(), reason: s.long }), (ctx, i) => {
    const { plan, v, company } = byToken(ctx, i.token)
    ctx.company = company
    if (v.n !== i.n) throw new AppError('stale', 409)
    if (v.status !== 'sent') throw new AppError('locked', 409)
    if (isExpired(v, dayOf(ctx.now))) throw new AppError('expired', 409)
    if (i.scenarioId) {
      if (!i.name || !i.understood) throw new AppError('need_consent', 422)
      choose(ctx, plan, v, i.scenarioId, i.name)
    } else {
      Object.assign(v, { status: 'declined', decidedAt: ctx.now.toISOString(), reason: i.reason })
      ctx.store.put('plans', plan)
      ctx.log('plan.declined', plan.number)
    }
  }),
  'site.message': open(z.object({ token: s.id, text: s.long.min(1).max(1000) }), (ctx, i) => {
    const { plan } = byToken(ctx, i.token)
    if (plan.messages.length >= 200) throw new AppError('invalid', 422)
    plan.messages.push({ at: ctx.now.toISOString(), from: 'customer', by: ctx.store.get<Customer>('customers', plan.customerId)?.name ?? '', text: i.text })
    ctx.store.put('plans', plan)
  }),
}

function recordRates(ctx: AuthedCtx, p: LoanProduct, before: RateStep[], after = p.rates) {
  ctx.store.put<RateChange>('rateChanges', { id: randomId(), companyId: ctx.company.id, at: ctx.now.toISOString(), by: ctx.user.name, product: p.name, before, after })
}

// Loan options are compared, not added up, so quotes, orders and suppliers of the shared core are left out.
const SHARED = [
  'auth.me', 'auth.login', 'auth.demo', 'auth.logout', 'team.list', 'customers.list', 'customers.save', 'customers.note', 'visits.list', 'visits.save',
  'users.list', 'users.save', 'settings.save', 'activity.list', 'platform.create', 'platform.toggle', 'site.company', 'site.slots',
] as const satisfies (keyof CoreMethods)[]
export function mortgageMethods(system: System) {
  const core = coreMethods(system)
  return {
    ...(Object.fromEntries(SHARED.map(k => [k, core[k]])) as unknown as Pick<CoreMethods, (typeof SHARED)[number]>),
    ...mineOnly,
    'customers.get': secured('sales', z.object({ id: s.id }), (ctx, i) => ({
      customer: customerOf(ctx, i.id),
      visits: ctx.store.list<Appointment>('appointments', ctx.company.id).filter(a => a.customerId === i.id).sort((a, b) => b.start.localeCompare(a.start)),
    })),
    'platform.list': secured('platform', s.none, ctx => core['platform.list'].run(ctx, {}).map(c => ({ ...c, quotes: ctx.store.list('plans', c.id).length, orders: ctx.store.list('files', c.id).length }))),
  }
}
