import { formatMoney, fromMinor, type Text } from '@sys/core'
import { Badge, useApi, useApp, useLoad } from '@sys/ui'
import type { ReactNode } from 'react'
import type { MortgageMethods } from '../system'
import { costAt, rentOrOwn, yearAt } from '../system/engine'
import type { PublicCalc } from '../system/methods'
import type { Baseline, Facts, Monthly, PlanCalc, Rules } from '../system/model'
import { Lines, monthsAr, Stack, yearsAr, type StackRow } from './charts'
import { COSTS, FEE_GROUP, MONTHLY } from './words'

export const useMethods = () => useApi<MortgageMethods>()
export function useLending() { const api = useMethods(); const { me } = useApp(); return useLoad(() => api('lending.get', {}), [me.user?.id]) }

/** Marks invented rates wherever they are shown in the demo. */
export function DemoMark({ wide }: { wide?: boolean }) {
  const { t, me } = useApp()
  if (!me.demo) return null
  return wide ? <p className="demomark">{t('أرقام تجريبية: الفوائد والرسوم والشروط بهالصفحة من اختراعنا، ومو من أي بنك ولا من السوق.', 'Demo figures: the rates, fees and terms on this page are invented. They do not come from any lender or market.')}</p>
    : <span className="demomark">{t('رقم تجريبي', 'Demo figure')}</span>
}
export const rateText = (n: number) => `\u2066${Number(n.toFixed(3))}%\u2069`
export const useSpan = () => { const { t } = useApp(); return (months: number) => { const y = Math.floor(months / 12), m = months % 12; return [y && t(yearsAr(y), `${y} ${y === 1 ? 'year' : 'years'}`), m && t(monthsAr(m), `${m} ${m === 1 ? 'month' : 'months'}`)].filter(Boolean).join(t(' و', ' ')) || t('0 شهر', '0 months') } }
export const compact = (n: number, currency: string) => `\u2066${new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', notation: 'compact', maximumFractionDigits: 1 }).format(fromMinor(n, currency))}\u2069`
/** Whole currency units: cents add nothing to a figure read across a table. */
export const whole = (n: number, currency: string) => formatMoney(n, currency).replace(/\.\d+/, '')

const LETTERS = { ar: ['أ', 'ب', 'ج', 'د'], en: ['A', 'B', 'C', 'D'] }
export const Letter = ({ i }: { i: number }) => { const { lang } = useApp(); return <b className={`letter opt${i + 1}`}>{LETTERS[lang][i]}</b> }

export interface Option { id: string; calc: PlanCalc | PublicCalc; about?: Text; borrowerPaysSubsidy: boolean }
type CompareFacts = Pick<Facts, 'price' | 'rent' | 'taxYear' | 'insuranceYear' | 'hoaMonth' | 'goal'>
const split = (m: Monthly) => ({ ...m, escrow: m.tax + m.home })

/** The heart of the system: loan options side by side, then over the years the borrower expects to stay. */
export function Compare({ options, now, facts, rules, currency, years, onYears, recommendedId, chosenId, footer }: {
  options: Option[]; now: Baseline | null; facts: CompareFacts; rules: Rules; currency: string; years: number; onYears(y: number): void; recommendedId?: string; chosenId?: string; footer?: (o: Option) => ReactNode
}) {
  const { t, tx } = useApp()
  const span = useSpan()
  const money = (n: number) => whole(n, currency)
  const good = options.filter(o => !o.calc.problems.length)
  const cost = (o: Option) => costAt(o.calc as PlanCalc, years, o.borrowerPaysSubsidy)
  const best = (f: (o: Option) => number) => good.length > 1 ? good.reduce((a, b) => (f(b) < f(a) ? b : a)).id : ''
  const lightest = best(o => o.calc.total), cheapest = best(o => cost(o).total)
  const nowCost = now && { interest: yearAt(now.years, years).interest, debts: yearAt(now.years, years).debtInterest, insurance: 0, fees: 0 }
  const nowLabel = t('وضعك اليوم', 'Where you are today')
  const row = (o: Option, i: number, values: StackRow['values'], total: number, extra?: ReactNode): StackRow => ({ id: o.id, name: tx(o.calc.title), label: <><Letter i={i} /> {tx(o.calc.title)}</>, values, total, extra })
  const rent = facts.goal === 'purchase' && facts.rent > 0 && good.length > 0
  const nowRow = (values: StackRow['values'], total: number): StackRow[] => now ? [{ id: 'now', name: nowLabel, label: nowLabel, values, total }] : []
  return <div className="compare">
    <div className="options">{options.map((o, i) => { const c = o.calc; return <article key={o.id} className={`option ${o.id === chosenId ? 'chosen' : ''}`}>
      <header><Letter i={i} /><div><h3>{tx(c.title)}</h3>{o.about && <p>{tx(o.about)}</p>}</div></header>
      <p className="tags">{o.id === chosenId && <Badge tone="good">{t('هاد اختيارك', 'Your choice')}</Badge>}{o.id === recommendedId && <Badge tone="info">{t('نصيحة المستشار', 'Adviser’s pick')}</Badge>}{o.id === lightest && <Badge tone="mute">{t('أقل دفعة شهرية', 'Lowest monthly')}</Badge>}{o.id === cheapest && <Badge tone="mute">{t(`أقل كلفة لـ ${yearsAr(years)}`, `Lowest cost over ${years}y`)}</Badge>}</p>
      <p className="monthly"><strong>{money(c.housing)}</strong><span>{t('بالشهر للسكن', 'a month for housing')}</span></p>
      <dl className="facts">
        <dt>{t('الفائدة', 'Rate')}</dt><dd>{rateText(c.ratePct)}</dd>
        <dt>{t('القرض', 'Loan')}</dt><dd>{money(c.loan)}</dd>
        <dt>{t('المطلوب يوم التوقيع', 'Needed at closing')}</dt><dd>{money(c.cashToClose)}</dd>
        {c.cashInHand > 0 && <><dt>{t('كاش بإيدك', 'Cash in hand')}</dt><dd>{money(c.cashInHand)}</dd></>}
        <dt>{t('بيخلص بعد', 'Paid off in')}</dt><dd>{span(c.payoffMonth)}</dd>
        {c.savingMonthly !== null && <><dt>{c.savingMonthly >= 0 ? t('توفير بالشهر', 'Monthly saving') : t('زيادة بالشهر', 'Monthly increase')}</dt><dd>{money(Math.abs(c.savingMonthly))}</dd></>}
        {c.breakEven !== null && <><dt>{t('بتسترد الرسوم بعد', 'Fees earned back in')}</dt><dd>{span(c.breakEven)}</dd></>}
      </dl>
      {c.steps.map(s => <p key={s.month} className="step">{t(`قسط القرض بيصير ${money(s.payment)} من السنة ${Math.floor((s.month - 1) / 12) + 1}`, `Loan payment becomes ${money(s.payment)} from year ${Math.floor((s.month - 1) / 12) + 1}`)}</p>)}
      {c.problems.map((p, n) => <p key={n} className="problem">{tx(p)}</p>)}
      {'warnings' in c && c.warnings.map((p, n) => <p key={n} className="warning">{tx(p)}</p>)}
      {footer?.(o)}</article> })}</div>
    {good.length > 0 && <>
      <section className="panel"><h2>{t('وين بيروح الدفع كل شهر', 'Where the monthly payment goes')}</h2>
        <Stack label={t('الدفع الشهري لكل خيار', 'Monthly payment by option')} parts={MONTHLY} money={money} rows={[...nowRow(now ? split(now.monthly) as unknown as StackRow['values'] : {}, now?.total ?? 0), ...options.map((o, i) => row(o, i, split(o.calc.monthly) as unknown as StackRow['values'], o.calc.total))]} /></section>
      <section className="panel horizon"><h2>{t('قديش ناوي تضل بالبيت؟', 'How long will you stay?')}</h2>
        <label className="years"><input type="range" min={1} max={30} value={years} aria-label={t('عدد السنين', 'Years')} onChange={e => onYears(Number(e.target.value))} /><strong>{t(yearsAr(years), `${years} ${years === 1 ? 'year' : 'years'}`)}</strong></label>
        <h3>{t(`كلفة الاقتراض خلال ${yearsAr(years)}`, `Cost of borrowing over ${years} ${years === 1 ? 'year' : 'years'}`)}</h3><p className="muted">{t('فوائد ورسوم وتأمين. الجزء اللي بيسدد أصل القرض مو كلفة، لأنه بيصير حصتك بالبيت.', 'Interest, fees and insurance. The part that repays the loan is not a cost: it becomes your share of the home.')}</p>
        <Stack label={t('كلفة كل خيار', 'Cost by option')} parts={COSTS} money={money} rows={[...nowRow(nowCost ?? {}, nowCost ? nowCost.interest + nowCost.debts : 0), ...options.map((o, i) => { const c = cost(o); return row(o, i, c, c.total, `${t('الباقي من القرض', 'Still owed')}: ${money(yearAt(o.calc.years, years).balance)}`) })]} /></section>
      <section className="panel"><h2>{t('كيف بينزل الباقي عليك', 'How what you owe goes down')}</h2>
        <Lines label={t('رصيد القرض عبر السنين', 'Loan balance over the years')} year={years} onYear={y => onYears(Math.min(30, y))} money={money} short={n => compact(n, currency)}
          series={options.map((o, i) => ({ id: o.id, name: tx(o.calc.title), className: `opt${i + 1}`, values: [o.calc.loan + o.calc.second + (o.calc.monthly.second && !o.calc.second && now ? yearZero(now) : 0), ...o.calc.years.map(y => y.balance)] }))} /></section>
      {rent && <RentOrOwn options={options} facts={facts} rules={rules} currency={currency} years={years} onYears={onYears} />}
      <details className="panel"><summary>{t('كل الأرقام بجدول واحد', 'Every number in one table')}</summary><Details options={options} currency={currency} years={years} /></details></>}
  </div>
}
/** The balance of a current loan that stays: its first year plus what that year repaid. */
const yearZero = (now: Baseline) => now.years[0].balance + now.years[0].paid - now.years[0].interest

function RentOrOwn({ options, facts, rules, currency, years, onYears }: { options: Option[]; facts: CompareFacts; rules: Rules; currency: string; years: number; onYears(y: number): void }) {
  const { t, tx } = useApp()
  const money = (n: number) => whole(n, currency)
  const o = options[0], c = o.calc as PlanCalc
  const line = Array.from({ length: Math.min(30, c.years.length) }, (_, i) => rentOrOwn(facts, c, rules, i + 1))
  const turn = line.findIndex(r => r.own < r.rent) + 1
  const at = line[Math.min(years, line.length) - 1]
  return <section className="panel"><h2>{t('أجار ولا تملّك؟', 'Rent or own?')}</h2>
    <p>{turn ? t(`مع «\u2068${tx(c.title)}\u2069» التملّك بيصير أوفر من الأجار من السنة ${turn}.`, `With “\u2068${tx(c.title)}\u2069”, owning becomes cheaper than renting from year ${turn}.`) : t('بهالأرقام الأجار بيضل أوفر طول المدة.', 'With these numbers renting stays cheaper throughout.')} {t(`بعد ${yearsAr(years)} حصتك بالبيت تقريباً ${money(at.equity)}.`, `After ${years} ${years === 1 ? 'year' : 'years'} your share of the home is about ${money(at.equity)}.`)}</p>
    <Lines label={t('الكلفة الصافية للأجار والتملّك', 'Net cost of renting and owning')} year={years} onYear={onYears} money={money} short={n => compact(n, currency)}
      series={[{ id: 'own', name: t('تملّك', 'Owning'), className: 'opt1', values: [c.cashToClose, ...line.map(r => r.own)] }, { id: 'rent', name: t('أجار', 'Renting'), className: 'opt2', values: [0, ...line.map(r => r.rent)] }]} />
    <p className="muted">{t(`كلفة صافية بعد طرح حصتك بالبيت. افترضنا سعر البيت بيزيد ${rules.growthPct}% بالسنة والأجار ${rules.rentGrowthPct}%، والمستأجر بيستثمر دفعته الأولى بعائد ${rules.savingsPct}%.`, `Net of your share of the home. Assumes the home gains ${rules.growthPct}% a year, rent rises ${rules.rentGrowthPct}%, and a renter earns ${rules.savingsPct}% on the money not spent on buying.`)}</p></section>
}

export function Details({ options, currency, years }: { options: Option[]; currency: string; years: number }) {
  const { t, tx } = useApp()
  const span = useSpan()
  const money = (n: number) => whole(n, currency)
  const names = [...new Map(options.flatMap(o => o.calc.fees).map(f => [f.name.en + f.name.ar, f])).values()]
  const line = (label: string, f: (o: Option) => ReactNode, strong?: boolean) => <tr key={label} className={strong ? 'strong' : ''}><th scope="row">{label}</th>{options.map(o => <td key={o.id}>{f(o)}</td>)}</tr>
  const cost = (o: Option) => costAt(o.calc as PlanCalc, years, o.borrowerPaysSubsidy)
  return <div className="scroll"><table className="details"><thead><tr><th />{options.map((o, i) => <th key={o.id} scope="col"><Letter i={i} /> {tx(o.calc.title)}</th>)}</tr></thead><tbody>
    {line(t('مبلغ القرض', 'Loan amount'), o => money(o.calc.loan))}{options.some(o => o.calc.second) && line(t('القرض الثاني', 'Second loan'), o => money(o.calc.second))}
    {line(t('الفائدة', 'Rate'), o => rateText(o.calc.ratePct))}{line(t('الكلفة السنوية التقديرية (مع رسوم الممول)', 'Estimated yearly cost (with lender fees)'), o => rateText(o.calc.aprPct))}{options.some(o => o.calc.blendedPct !== o.calc.ratePct) && line(t('الفائدة المدمجة على كل الديون', 'Blended rate on all debts'), o => rateText(o.calc.blendedPct))}
    {line(t('المدة', 'Term'), o => span(o.calc.months))}{line(t('التمويل من قيمة العقار', 'Loan to value'), o => rateText(o.calc.ltvPct))}
    {MONTHLY.filter(p => options.some(o => split(o.calc.monthly)[p.key as 'loan'])).map(p => line(tx(p.label), o => money(split(o.calc.monthly)[p.key as 'loan'])))}{line(t('كل الدفعات بالشهر', 'All monthly payments'), o => money(o.calc.total), true)}
    {names.map(f => line(`${tx(f.name)} (${tx(FEE_GROUP[f.group])})`, o => { const x = o.calc.fees.find(y => y.name.en === f.name.en && y.name.ar === f.name.ar); return x ? money(x.amount) : '–' }))}
    {options.some(o => o.calc.subsidy) && line(t('كلفة تخفيض أول السنين', 'Cost of the first-years reduction'), o => o.calc.subsidy ? `${money(o.calc.subsidy)} ${o.borrowerPaysSubsidy ? t('عليك', '(you)') : t('على البائع', '(seller)')}` : '–')}
    {options.some(o => o.calc.financed) && line(t('رسوم انضافت للقرض', 'Fees added to the loan'), o => money(o.calc.financed))}{line(t('المطلوب يوم التوقيع', 'Needed at closing'), o => money(o.calc.cashToClose), true)}
    {line(t(`فوائد ${yearsAr(years)}`, `Interest over ${years}y`), o => money(cost(o).interest))}{line(t(`كلفة الاقتراض ${yearsAr(years)}`, `Cost of borrowing over ${years}y`), o => money(cost(o).total), true)}{line(t('كل فوائد القرض لآخره', 'Interest until paid off'), o => money(o.calc.years.at(-1)!.interest))}
  </tbody></table></div>
}
