import { Loaded, Sheet, useApp, useLoad } from '@sys/ui'
import { Details, DemoMark, useMethods, whole } from './shared'
import { GOAL } from './words'

export function PrintPlan({ id }: { id: string }) {
  const { t, tx, date } = useApp()
  const api = useMethods()
  const data = useLoad(() => api('plans.get', { id }), [id])
  return <Loaded from={data}>{({ plan, customer }) => { const v = plan.versions.at(-1)!, best = v.scenarios.find(s => s.choice.id === (v.chosenId ?? v.recommendedId))
    return <Sheet title={t('مقارنة قروض', 'Loan comparison')} number={`${plan.number}${v.n > 1 ? ` / ${v.n}` : ''}`} date={v.sentAt ?? v.createdAt} to={[customer.name, tx(GOAL[v.facts.goal]), v.facts.property, whole(v.facts.price, v.currency)]} back={`app-quote-${id}`}>
      <DemoMark wide />{v.message && <p>{v.message}</p>}<Details options={v.scenarios.map(s => ({ id: s.choice.id, calc: s.calc, borrowerPaysSubsidy: s.choice.buydownBy === 'borrower' }))} currency={v.currency} years={v.stayYears} />
      {best && <p><b>{v.chosenId ? t('الخيار المختار:', 'Chosen option:') : t('نصيحة المستشار:', 'Adviser’s pick:')}</b> {tx(best.calc.title)}</p>}{v.validUntil && <p>{t('الأرقام محسوبة لغاية', 'Figures hold until')} {date(v.validUntil)}</p>}<p className="terms">{tx(v.rules.disclaimer)}</p></Sheet> }}</Loaded>
}
