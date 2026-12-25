import { pct, type Money, type Text } from '@sys/core'
import {
  BUYDOWNS, type Baseline, type Choice, type Debt, type Facts, type FeeItem, type FeeTemplate, type Lending, type LoanProduct, type Monthly, type PlanCalc, type Rules, type Used, type YearRow,
} from './model'

const T = (ar: string, en: string): Text => ({ ar, en })
const round2 = (n: number) => Math.round(n * 100) / 100
const round3 = (n: number) => Math.round(n * 1000) / 1000
/** No schedule runs longer than this, so a debt that never ends still stops. */
export const MAX_MONTHS = 480

/** Level payment that clears a balance: P·r ÷ (1 − (1 + r)^−n). */
export function levelPayment(balance: Money, ratePct: number, months: number): Money {
  if (balance <= 0 || months <= 0) return 0
  const r = ratePct / 1200
  return Math.round(r === 0 ? balance / months : (balance * r) / (1 - (1 + r) ** -months))
}

export interface MonthRow { interest: Money; principal: Money; /** What is due, before anything extra. */ due: Money; paid: Money; insurance: Money; balance: Money }
export interface Terms { amount: Money; ratePct: number; months: number; interestOnly?: number; fixedMonths?: number; laterRatePct?: number }
export interface Extra { biweekly?: boolean; monthly?: Money; onceAmount?: Money; onceMonth?: number }

/**
 * Month by month, in whole cents. The payment is worked out again when the rate moves or the
 * interest-only months end. Extra money goes to the balance, so a fixed loan simply ends sooner.
 * Paying every two weeks makes 26 half payments a year, one full payment more than 12 months:
 * it is counted as one twelfth of a payment extra each month.
 */
export function schedule(t: Terms, x: Extra = {}, insurance: { monthly: Money; until: Money } = { monthly: 0, until: 0 }): MonthRow[] {
  const rows: MonthRow[] = []
  const io = t.interestOnly ?? 0, turn = t.fixedMonths ?? 0
  let balance = t.amount, level = 0
  for (let m = 1; m <= t.months && balance > 0; m++) {
    const rate = turn && m > turn ? t.laterRatePct ?? t.ratePct : t.ratePct
    if (m === 1 || m === io + 1 || (turn && m === turn + 1)) level = levelPayment(balance, rate, t.months - Math.max(m - 1, io))
    const interest = Math.round((balance * rate) / 1200)
    const ends = m === t.months
    const principal = m <= io && !ends ? 0 : ends ? balance : Math.min(balance, Math.max(0, level - interest))
    const due = interest + principal
    const more = Math.min(balance - principal, (x.monthly ?? 0) + (x.biweekly ? Math.round(due / 12) : 0) + (m === x.onceMonth ? x.onceAmount ?? 0 : 0))
    const covered = balance > insurance.until ? insurance.monthly : 0
    balance -= principal + more
    rows.push({ interest, principal: principal + more, due, paid: due + more, insurance: covered, balance })
  }
  return rows
}

/** A debt or an existing loan that is paid down with a known payment. */
export function payDown(balance: Money, ratePct: number, payment: Money): MonthRow[] {
  const rows: MonthRow[] = []
  while (balance > 0 && rows.length < MAX_MONTHS) {
    const interest = Math.round((balance * ratePct) / 1200)
    const paid = Math.min(balance + interest, payment)
    balance += interest - paid
    rows.push({ interest, principal: paid - interest, due: paid, paid, insurance: 0, balance })
  }
  return rows
}
export const neverEnds = (balance: Money, ratePct: number, payment: Money) => balance > 0 && payment <= Math.round((balance * ratePct) / 1200)

/** Average rate of several loans, weighted by their size. */
export function blendedRate(loans: { amount: Money; ratePct: number }[]) {
  const sum = loans.reduce((n, l) => n + l.amount, 0)
  return sum ? round3(loans.reduce((n, l) => n + l.amount * l.ratePct, 0) / sum) : 0
}

/** The yearly rate at which these payments are worth exactly the money received. */
export function yearlyCost(received: Money, payments: Money[]) {
  if (received <= 0 || payments.reduce((n, p) => n + p, 0) <= received) return 0
  const worth = (r: number) => { let v = 0; for (let i = payments.length; i-- > 0;) v = (v + payments[i]) / (1 + r); return v }
  let lo = 0, hi = 0.1
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (worth(mid) > received) lo = mid; else hi = mid }
  return round3(lo * 1200)
}

const FEE_BASE: Record<FeeItem['kind'], (f: FeeItem, loan: Money, facts: Facts) => Money> = {
  amount: f => Math.round(f.value),
  pctLoan: (f, loan) => pct(loan, f.value),
  pctPrice: (f, _, facts) => pct(facts.price, f.value),
  monthsTax: (f, _, facts) => Math.round((facts.taxYear * f.value) / 12),
  monthsInsurance: (f, _, facts) => Math.round((facts.insuranceYear * f.value) / 12),
}
const POINTS = T('نقاط تخفيض الفائدة', 'Discount points'), CREDIT = T('رصيد من الممول', 'Lender credit')
function feesFor(loan: Money, used: Used, c: Choice, facts: Facts): PlanCalc['fees'] {
  const rows = used.fees.items.map(f => {
    const full = FEE_BASE[f.kind](f, loan, facts)
    return { name: f.name, group: f.group, amount: f.group === 'lender' ? full - pct(full, c.feeDiscountPct) : full }
  })
  if (c.points) rows.unshift({ name: c.points > 0 ? POINTS : CREDIT, group: 'lender', amount: pct(loan, c.points) })
  return rows.filter(f => f.amount !== 0)
}
const add = (list: { amount: Money }[]) => list.reduce((n, f) => n + f.amount, 0)

/** Adds months up into years. Loans that ended keep counting as zero. */
function yearly(loans: MonthRow[][], debts: MonthRow[][], still: Money, years: number): YearRow[] {
  const at = (rows: MonthRow[], m: number) => rows[m]
  const row: YearRow = { year: 0, balance: 0, paid: 0, interest: 0, insurance: 0, debtInterest: 0, monthly: 0 }
  const out: YearRow[] = []
  for (let y = 1; y <= years; y++) {
    row.balance = 0; row.monthly = still
    for (let m = (y - 1) * 12; m < y * 12; m++) {
      for (const l of loans) { const r = at(l, m); if (r) { row.interest += r.interest; row.insurance += r.insurance; row.paid += r.paid + r.insurance } }
      for (const d of debts) { const r = at(d, m); if (r) row.debtInterest += r.interest }
    }
    for (const l of loans) { row.balance += at(l, y * 12 - 1)?.balance ?? 0; const r = at(l, y * 12); if (r) row.monthly += r.due + r.insurance }
    for (const d of debts) row.monthly += at(d, y * 12)?.due ?? 0
    out.push({ ...row, year: y })
  }
  return out
}
export const YEARS = 40
/** A plan is shown up to its longest loan, and never less than ten years. */
const spanOf = (rows: MonthRow[][]) => Math.min(YEARS, Math.max(10, Math.ceil(Math.max(0, ...rows.map(r => r.length)) / 12)))

const escrow = (f: Facts) => ({ tax: Math.round(f.taxYear / 12), home: Math.round(f.insuranceYear / 12), hoa: f.hoaMonth })
const sum = (m: Monthly) => m.loan + m.second + m.insurance + m.tax + m.home + m.hoa
const debtRows = (d: Debt) => payDown(d.balance, d.ratePct, d.payment)

/** Where a homeowner stands today, to compare a refinance with. */
export function baseline(facts: Facts): Baseline | null {
  const c = facts.current
  if (facts.goal !== 'refinance' || !c) return null
  const loan = payDown(c.balance, c.ratePct, c.payment), debts = facts.debts.map(debtRows)
  const e = escrow(facts)
  const monthly: Monthly = { loan: c.payment, second: 0, insurance: 0, ...e, debts: facts.debts.reduce((n, d) => n + d.payment, 0) }
  const housing = sum(monthly)
  return { monthly, housing, total: housing + monthly.debts, ratePct: c.ratePct, payoffMonth: loan.length, years: yearly([loan], debts, e.tax + e.home + e.hoa, YEARS) }
}

export function calculate(facts: Facts, c: Choice, used: Used, rules: Rules): PlanCalc {
  const { product: p, second: p2 } = used
  const problems: Text[] = [], warnings: Text[] = []
  const buying = facts.goal === 'purchase'
  const current = buying ? null : facts.current
  const keep = !buying && c.keep && !!current
  const paidOff = buying ? [] : facts.debts.filter(d => c.payDebts.includes(d.id))
  const left = facts.debts.filter(d => !paidOff.includes(d))
  const secondAmount = buying && p2 ? c.secondAmount : 0

  const step = p.rates.find(r => r.points === c.points)
  if (!step) problems.push(T('هالنقاط ما عادت موجودة بجدول الفوائد، اختار غيرها.', 'These points are no longer on the rate sheet. Choose others.'))
  const ratePct = step?.ratePct ?? p.rates[0]?.ratePct ?? 0
  const base = buying ? facts.price - c.down - secondAmount : (keep ? 0 : current?.balance ?? 0) + c.cashOut + add(paidOff.map(d => ({ amount: d.balance })))

  // A financed fee makes the loan bigger, and a bigger loan makes percentage fees bigger: solve both at once.
  let amount = Math.max(0, base)
  if (c.financeFees && amount > 0) for (let i = 0; i < 12; i++) amount = Math.max(0, base + add(feesFor(amount, used, c, facts).filter(f => f.group !== 'prepaid')))
  const fees = feesFor(amount, used, c, facts)
  const closing = add(fees.filter(f => f.group !== 'prepaid')), prepaid = add(fees.filter(f => f.group === 'prepaid'))
  const financed = c.financeFees && amount > 0 ? amount - base : 0

  const all = amount + secondAmount + (keep ? current!.balance : 0)
  const ltvPct = facts.price > 0 ? round2((all / facts.price) * 100) : 0
  const insured = p.use === 'first' && facts.price > 0 && (amount / facts.price) * 100 > rules.insuredAbovePct
  const insurance = { monthly: insured ? Math.round((amount * p.insurancePct) / 1200) : 0, until: pct(facts.price, rules.insuredUntilPct) }
  const terms: Terms = { amount, ratePct, months: p.months, interestOnly: p.interestOnly, fixedMonths: p.fixedMonths, laterRatePct: p.laterRatePct }
  const extra: Extra = { biweekly: c.biweekly, monthly: c.extraMonthly, onceAmount: c.onceAmount, onceMonth: c.onceMonth }
  const plain = schedule(terms, {}, insurance)
  const main = schedule(terms, extra, insurance)

  const secondRate = p2?.rates.find(r => r.points === 0)?.ratePct ?? p2?.rates[0]?.ratePct ?? 0
  const behind = keep ? payDown(current!.balance, current!.ratePct, current!.payment)
    : secondAmount && p2 ? schedule({ amount: secondAmount, ratePct: secondRate, months: p2.months, interestOnly: p2.interestOnly, fixedMonths: p2.fixedMonths, laterRatePct: p2.laterRatePct }) : []

  // A temporary buydown lowers what the borrower pays in the first years. The loan itself does not change:
  // money set aside at closing covers the difference.
  const cuts = BUYDOWNS[c.buydown]
  const full = main[0]?.due ?? 0
  const reduced = cuts.map(cut => levelPayment(amount, Math.max(0, ratePct - cut), p.months))
  const subsidy = reduced.reduce((n, r) => n + (full - r) * 12, 0)
  const paid = main.map((r, i) => { const cut = reduced[Math.floor(i / 12)]; return cut === undefined ? r : { ...r, due: r.due - (full - cut), paid: r.paid - (full - cut) } })

  const e = escrow(facts)
  const monthly: Monthly = {
    loan: paid[0]?.due ?? 0, second: behind[0]?.due ?? 0, insurance: paid[0]?.insurance ?? 0, ...e, debts: left.reduce((n, d) => n + d.payment, 0),
  }
  const housing = sum(monthly), total = housing + monthly.debts
  const steps: PlanCalc['steps'] = []
  paid.forEach((r, i) => { if (i && i < paid.length - 1 && Math.abs(r.due - paid[i - 1].due) > 100) steps.push({ month: i + 1, payment: r.due }) })

  const borrowerSubsidy = c.buydownBy === 'borrower' ? subsidy : 0
  const costs = closing - financed + prepaid + borrowerSubsidy
  const now = baseline(facts)
  // Compared with the lasting payment, not with the reduced one of the first years.
  const savingMonthly = now ? now.total - total - (full - (paid[0]?.due ?? 0)) : null
  const spent = closing + borrowerSubsidy
  // Money the lender charges for the loan itself. Services, taxes and prepaid bills are not part of it.
  const finance = add(fees.filter(f => f.group === 'lender'))

  const housingPct = facts.income > 0 ? round2((housing / facts.income) * 100) : 0
  const debtPct = facts.income > 0 ? round2((total / facts.income) * 100) : 0

  if (buying && facts.price <= 0) problems.push(T('حط سعر العقار.', 'Enter the property price.'))
  if (!buying && !current) problems.push(T('حط بيانات القرض الحالي.', 'Enter the current loan.'))
  if (amount <= 0) problems.push(T('مبلغ القرض صفر، راجع الدفعة الأولى أو المبلغ المطلوب.', 'The loan amount is zero. Check the down payment or the cash needed.'))
  else if (amount < p.minLoan || (p.maxLoan > 0 && amount > p.maxLoan)) problems.push(T('مبلغ القرض برّا حدود هالمنتج.', 'The loan amount is outside this product’s limits.'))
  if (ltvPct > p.maxLtvPct) problems.push(T(`التمويل ${ltvPct}% من قيمة العقار، والحد لهالمنتج ${p.maxLtvPct}%.`, `The loans are ${ltvPct}% of the property value. This product allows ${p.maxLtvPct}%.`))
  if (keep !== (p.use === 'second')) problems.push(keep ? T('إذا بيضل القرض الحالي، اختار منتج قرض ثاني.', 'To keep the current loan, choose a second-loan product.') : T('هالمنتج قرض ثاني، بدّه يضل القرض الحالي.', 'This is a second loan. It needs the current loan to stay.'))
  if (secondAmount && p2?.use !== 'second') problems.push(T('القرض الإضافي لازم يكون من نوع قرض ثاني.', 'The extra loan must be a second-loan product.'))
  if (cuts.length && (p.interestOnly || p.fixedMonths)) problems.push(T('تخفيض أول السنين بيشتغل بس مع فائدة ثابتة على كل المدة.', 'A first-years reduction works only with a rate fixed for the whole term.'))
  if (current && neverEnds(current.balance, current.ratePct, current.payment)) problems.push(T('قسط القرض الحالي ما بيغطي فائدته، راجع الأرقام.', 'The current payment does not cover its interest. Check the numbers.'))
  for (const d of left) if (neverEnds(d.balance, d.ratePct, d.payment)) warnings.push(T(`قسط «${d.name}» ما بيغطي فائدته، فالدين ما بيخلص.`, `The payment on “${d.name}” does not cover its interest, so the debt never ends.`))
  if (facts.income > 0 && housingPct > rules.housingLimitPct) warnings.push(T(`السكن بياخد ${housingPct}% من الدخل، والحد المتّبع ${rules.housingLimitPct}%.`, `Housing takes ${housingPct}% of income. The guide is ${rules.housingLimitPct}%.`))
  if (facts.income > 0 && debtPct > rules.debtLimitPct) warnings.push(T(`كل الأقساط ${debtPct}% من الدخل، والحد المتّبع ${rules.debtLimitPct}%.`, `All payments take ${debtPct}% of income. The guide is ${rules.debtLimitPct}%.`))

  return {
    title: c.name ? T(c.name, c.name) : p.name, loan: amount, second: secondAmount, ratePct, months: p.months, ltvPct,
    aprPct: yearlyCost(amount - finance, plain.map(r => r.paid + r.insurance)),
    blendedPct: blendedRate([{ amount, ratePct }, ...(secondAmount ? [{ amount: secondAmount, ratePct: secondRate }] : []), ...(keep ? [{ amount: current!.balance, ratePct: current!.ratePct }] : []), ...left.map(d => ({ amount: d.balance, ratePct: d.ratePct }))]),
    monthly, housing, total, steps, fees, closing, prepaid, financed, subsidy,
    cashToClose: buying ? c.down + costs : Math.max(0, costs - c.cashOut), cashInHand: buying ? 0 : Math.max(0, c.cashOut - costs),
    payoffMonth: Math.max(paid.length, behind.length), years: yearly([paid, behind], left.map(debtRows), e.tax + e.home + e.hoa, spanOf([paid, behind])),
    savingMonthly, breakEven: savingMonthly !== null && savingMonthly > 0 && spent > 0 ? Math.ceil(spent / savingMonthly) : null,
    housingPct, debtPct, problems, warnings,
    margin: pct(amount, p.marginPct) + add(fees.filter(f => f.group === 'lender' && f.name !== POINTS && f.name !== CREDIT)),
  }
}

// ---------- reading a result (used by every screen) ----------
/** A year past the end of the plan reads as its last year: the loan is over and nothing more is added. */
export const yearAt = (years: YearRow[], y: number): YearRow => years[Math.min(y, years.length) - 1]
/** What borrowing costs by the end of year y. Principal is not a cost: it becomes part of the home. */
export function costAt(c: PlanCalc, y: number, borrowerPaysSubsidy = false) {
  const r = yearAt(c.years, y)
  const fees = c.closing + (borrowerPaysSubsidy ? c.subsidy : 0)
  return { interest: r.interest, insurance: r.insurance, debts: r.debtInterest, fees, total: r.interest + r.insurance + r.debtInterest + fees }
}
const grow = (amount: number, yearlyPct: number, years: number) => amount * (1 + yearlyPct / 100) ** years

/** Owning against renting: money out, minus what is left in hand after y years. */
export function rentOrOwn(facts: Pick<Facts, 'price' | 'rent' | 'taxYear' | 'insuranceYear' | 'hoaMonth'>, c: PlanCalc, rules: Rules, y: number) {
  const r = yearAt(c.years, y)
  let rent = 0
  for (let i = 0; i < y; i++) rent += grow(facts.rent * 12, rules.rentGrowthPct, i)
  const value = grow(facts.price, rules.growthPct, y)
  const own = c.cashToClose + r.paid + (facts.taxYear + facts.insuranceYear + facts.hoaMonth * 12) * y - (value * (1 - rules.sellingPct / 100) - r.balance)
  // The renter keeps the money that would have gone into the purchase, and it earns something.
  const saved = grow(c.cashToClose, rules.savingsPct, y) - c.cashToClose
  return { rent: Math.round(rent - saved), own: Math.round(own), value: Math.round(value), equity: Math.round(value - r.balance) }
}

/** The highest price that keeps both ratios inside the guide, to the nearest hundred units. */
export function affordable(i: { income: Money; debts: Money; down: Money }, product: LoanProduct, rules: Rules) {
  const rate = product.rates.find(r => r.points === 0)?.ratePct ?? product.rates[0]?.ratePct ?? 0
  const room = Math.min(pct(i.income, rules.housingLimitPct), pct(i.income, rules.debtLimitPct) - i.debts)
  const monthlyFor = (price: Money) => {
    const loan = Math.max(0, price - i.down)
    const insured = (loan / price) * 100 > rules.insuredAbovePct ? (loan * product.insurancePct) / 1200 : 0
    return levelPayment(loan, rate, product.months) + insured + (price * (rules.propertyTaxPct + rules.homeInsurancePct)) / 1200
  }
  const fits = (price: Money) => price > 0 && monthlyFor(price) <= room && ((price - i.down) / price) * 100 <= product.maxLtvPct && (product.maxLoan === 0 || price - i.down <= product.maxLoan)
  let lo = 0, hi = 1e11
  for (let n = 0; n < 60; n++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid }
  const price = Math.floor(lo / 10_000) * 10_000
  return { price, loan: Math.max(0, price - i.down), monthly: price ? Math.round(monthlyFor(price)) : 0, ratePct: rate }
}

export const DEFAULT_RULES: Rules = {
  propertyTaxPct: 1, homeInsurancePct: 0.35, growthPct: 3, rentGrowthPct: 3, savingsPct: 3, sellingPct: 5,
  insuredAbovePct: 80, insuredUntilPct: 78, housingLimitPct: 31, debtLimitPct: 43,
  disclaimer: T('الأرقام تقديرية للمقارنة بس، ومو عرض تمويل ولا موافقة. الشروط النهائية بتتحدد بعد دراسة الملف وحسب قوانين بلدك.', 'These figures are estimates for comparison. They are not a loan offer or an approval. Final terms follow a full review and the laws of your country.'),
}
export const defaultLending = (companyId: string): Lending => ({
  id: companyId, companyId, rules: DEFAULT_RULES, reviewDropPct: 0.75,
  documents: [
    { id: 'identity', name: T('هوية أو جواز سفر', 'ID or passport'), goal: 'any' }, { id: 'income', name: T('إثبات دخل آخر 3 شهور', 'Proof of income, last 3 months'), goal: 'any' },
    { id: 'bank', name: T('كشف حساب بنكي', 'Bank statement'), goal: 'any' }, { id: 'contract', name: T('عقد الشراء', 'Purchase contract'), goal: 'purchase' },
    { id: 'payoff', name: T('كتاب رصيد القرض الحالي', 'Payoff letter for the current loan'), goal: 'refinance' }, { id: 'deed', name: T('سند الملكية', 'Title deed'), goal: 'any' },
    { id: 'valuation', name: T('تقييم العقار', 'Property valuation'), goal: 'any' },
  ],
})

export const newFacts = (goal: Facts['goal'], price: Money, rules: Rules): Facts => ({
  goal, property: '', price, income: 0, rent: 0, taxYear: pct(price, rules.propertyTaxPct), insuranceYear: pct(price, rules.homeInsurancePct), hoaMonth: 0, current: null, debts: [],
})
export const newChoice = (id: string, product: LoanProduct, fees: FeeTemplate, down: Money): Choice => ({
  id, name: '', productId: product.id, points: product.rates.some(r => r.points === 0) ? 0 : product.rates[0]?.points ?? 0, feeId: fees.id, feeDiscountPct: 0, financeFees: false,
  down, cashOut: 0, payDebts: [], keep: product.use === 'second', secondId: '', secondAmount: 0, buydown: 'none', buydownBy: 'seller', biweekly: false, extraMonthly: 0, onceAmount: 0, onceMonth: 12,
})
