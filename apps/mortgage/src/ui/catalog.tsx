import { randomId, type Text } from '@sys/core'
import { Badge, Button, Check, Empty, Icon, Loaded, Modal, MoneyField, NumField, Page, Pick, TextPair, useAction, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import { FEE_GROUPS, FEE_KINDS, POINT_STEP, type FeeItem, type FeeTemplate, type Goal, type Lending, type LoanProduct } from '../system/model'
import { DemoMark, rateText, useLending, useMethods, useSpan } from './shared'
import { FEE_GROUP, FEE_KIND, GOAL } from './words'

const BLANK: Text = { ar: '', en: '' }
type Form<T extends { id: string; companyId: string }> = Omit<T, 'id' | 'companyId'> & { id?: string }
const NEW_LOAN: Form<LoanProduct> = { name: BLANK, about: BLANK, active: true, isPublic: true, use: 'first', months: 360, interestOnly: 0, fixedMonths: 0, laterRatePct: 0, rates: [{ points: 0, ratePct: 6 }], minLoan: 0, maxLoan: 0, maxLtvPct: 80, insurancePct: 0, marginPct: 1 }

export function LoansPage() {
  const { t, tx, date } = useApp()
  const api = useMethods()
  const span = useSpan()
  const cat = useLending(), history = useLoad(() => api('rates.history', {}), [])
  const { busy, act } = useAction()
  const [f, set] = useState<Form<LoanProduct> | null>(null)
  const [by, setBy] = useState(0.125)
  const reload = () => Promise.all([cat.reload(), history.reload()])
  const shift = (ids: string[], n: number) => act(async () => { await api('rates.shift', { ids, by: n }); await reload() }, t('تحركت الفوائد', 'Rates moved'))
  const up = (p: Partial<Form<LoanProduct>>) => set({ ...f!, ...p })
  return <Page title={t('القروض والفوائد', 'Loans and rates')} sub={t('المقارنات المحفوظة بتضل على فائدتها لحد ما يحدّثها المستشار.', 'Saved plans keep their rates until an officer updates them.')} actions={<Button kind="main" onClick={() => set(NEW_LOAN)}><Icon name="plus" />{t('منتج قرض', 'Loan product')}</Button>}>
    <DemoMark wide />
    <Loaded from={cat}>{c => c.products.length ? <>
      <section className="panel shift"><h2>{t('حرّك كل الفوائد سوا', 'Move all rates together')}</h2><div className="row"><NumField label={t('بمقدار', 'By')} suffix="%" value={by} onChange={setBy} /><Button disabled={busy || by <= 0 || by > 5} onClick={() => shift(c.products.filter(p => p.active).map(p => p.id), by)}>{t('ارفع', 'Raise')}</Button><Button disabled={busy || by <= 0 || by > 5} onClick={() => shift(c.products.filter(p => p.active).map(p => p.id), -by)}>{t('نزّل', 'Lower')}</Button></div></section>
      <div className="products">{c.products.map(p => <article key={p.id} className={`panel ${p.active ? '' : 'off'}`}><header><h2>{tx(p.name)}</h2><div className="row">{p.use === 'second' && <Badge tone="info">{t('قرض ثاني', 'Second loan')}</Badge>}{!p.active ? <Badge tone="mute">{t('موقوف', 'Off')}</Badge> : p.isPublic && <Badge tone="good">{t('عالموقع', 'On the site')}</Badge>}</div></header><p className="muted">{tx(p.about)}</p>
        <table className="mini"><thead><tr><th>{t('النقاط', 'Points')}</th>{p.rates.map(r => <th key={r.points}><bdi dir="ltr">{r.points}</bdi></th>)}</tr></thead><tbody><tr><td>{t('الفائدة', 'Rate')}</td>{p.rates.map(r => <td key={r.points}><strong>{rateText(r.ratePct)}</strong></td>)}</tr></tbody></table>
        <p className="muted">{[span(p.months), p.fixedMonths > 0 && t(`ثابت ${span(p.fixedMonths)} وبعدها ${rateText(p.laterRatePct)}`, `fixed ${span(p.fixedMonths)}, then ${rateText(p.laterRatePct)}`), p.interestOnly > 0 && t(`فوائد بس ${span(p.interestOnly)}`, `interest only ${span(p.interestOnly)}`), t(`تمويل لحد ${p.maxLtvPct}%`, `up to ${p.maxLtvPct}% of value`), t(`دخل الشركة ${p.marginPct}%`, `company income ${p.marginPct}%`)].filter(Boolean).join(' · ')}</p>
        <Button small onClick={() => set(p)}>{t('تعديل', 'Edit')}</Button></article>)}</div>
      <section className="panel"><h2>{t('آخر تغييرات الفوائد', 'Latest rate changes')}</h2><Loaded from={history}>{l => l.length ? <ul className="feed">{l.map(h => <li key={h.id}><div>{tx(h.product)}<small>{h.by} · {date(h.at)}</small></div><span dir="ltr">{h.before.map(r => rateText(r.ratePct)).join(' / ')} → {h.after.map(r => rateText(r.ratePct)).join(' / ')}</span></li>)}</ul> : <Empty>{t('أي تغيير بالفوائد بيتسجل هون.', 'Every rate change is recorded here.')}</Empty>}</Loaded></section></> : <Empty>{t('ضيف أول منتج قرض ليقدر الفريق يعمل مقارنات.', 'Add the first loan product so the team can build plans.')}</Empty>}</Loaded>
    {f && <Modal wide title={t('منتج قرض', 'Loan product')} onClose={() => set(null)}><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('loans.save', f); set(null); await reload() }, t('انحفظ', 'Saved')) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextPair label={t('جملة وصف', 'One-line description')} value={f.about} onChange={about => up({ about })} />
        <Pick label={t('النوع', 'Type')} value={f.use} onChange={use => up({ use, isPublic: use === 'first' && f.isPublic })} items={[{ id: 'first', label: t('قرض أساسي', 'First loan') }, { id: 'second', label: t('قرض ثاني بضمان البيت', 'Second loan on the home') }]} /><NumField label={t('المدة', 'Term')} suffix={t('شهر', 'months')} value={f.months} onChange={n => up({ months: Math.round(n) })} /></div>
      <h3 className="sub">{t('جدول الفوائد', 'Rate sheet')} <DemoMark /></h3>
      {f.rates.map((r, i) => <div key={i} className="raterow"><NumField label={t('نقاط (سالب = رصيد للزبون)', 'Points (negative = credit)')} value={r.points} onChange={n => up({ rates: f.rates.map((x, j) => (j === i ? { ...x, points: Math.round(n / POINT_STEP) * POINT_STEP } : x)) })} /><NumField label={t('الفائدة', 'Rate')} suffix="%" value={r.ratePct} onChange={ratePct => up({ rates: f.rates.map((x, j) => (j === i ? { ...x, ratePct } : x)) })} /><button type="button" className="iconbtn" disabled={f.rates.length === 1} aria-label={t('احذف السطر', 'Remove row')} onClick={() => up({ rates: f.rates.filter((_, j) => j !== i) })}><Icon name="close" /></button></div>)}
      <Button small disabled={f.rates.length >= 20} onClick={() => { const top = f.rates.reduce((a, b) => (b.points > a.points ? b : a)); up({ rates: [...f.rates, { points: top.points + 1, ratePct: Math.max(0, top.ratePct - 0.25) }] }) }}><Icon name="plus" />{t('سطر', 'Row')}</Button>
      <h3 className="sub">{t('شكل القرض', 'How it behaves')}</h3><div className="grid2"><NumField label={t('الفائدة ثابتة أول', 'Rate is fixed for the first')} hint={t('0 = ثابتة لكل المدة', '0 = fixed for the whole term')} suffix={t('شهر', 'months')} value={f.fixedMonths} onChange={n => up({ fixedMonths: Math.round(n) })} />{f.fixedMonths > 0 && <NumField label={t('الفائدة المفترضة بعدها', 'Assumed rate afterwards')} suffix="%" value={f.laterRatePct} onChange={laterRatePct => up({ laterRatePct })} />}<NumField label={t('فوائد بس أول', 'Interest only for the first')} suffix={t('شهر', 'months')} value={f.interestOnly} onChange={n => up({ interestOnly: Math.round(n) })} /></div>
      <h3 className="sub">{t('الحدود', 'Limits')}</h3><div className="grid2"><MoneyField label={t('أقل قرض', 'Smallest loan')} value={f.minLoan} onChange={minLoan => up({ minLoan })} /><MoneyField label={t('أكبر قرض', 'Largest loan')} hint={t('0 = بلا حد', '0 = no limit')} value={f.maxLoan} onChange={maxLoan => up({ maxLoan })} /><NumField label={t('أعلى تمويل من قيمة العقار', 'Highest loan to value')} suffix="%" value={f.maxLtvPct} onChange={maxLtvPct => up({ maxLtvPct })} /><NumField label={t('تأمين القرض بالسنة', 'Mortgage insurance a year')} suffix="%" value={f.insurancePct} onChange={insurancePct => up({ insurancePct })} /><NumField label={t('دخل الشركة من القرض', 'Company income on the loan')} hint={t('ما بيطلع للزبون ولا للمستشار', 'Never shown to customers or officers')} suffix="%" value={f.marginPct} onChange={marginPct => up({ marginPct })} /></div>
      <Check label={t('فعّال', 'Active')} value={f.active} onChange={active => up({ active })} />{f.use === 'first' && <Check label={t('اعرضه عالموقع العام', 'Show on the public site')} value={f.isPublic} onChange={isPublic => up({ isPublic })} />}
      <footer className="row end"><Button onClick={() => set(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>}
  </Page>
}

const goals = ['any', 'purchase', 'refinance'] as const
export function FeesPage() {
  const { t, tx, money } = useApp()
  const api = useMethods()
  const cat = useLending()
  const { busy, act } = useAction()
  const [f, set] = useState<Form<FeeTemplate> | null>(null)
  const show = (i: FeeItem) => i.kind === 'amount' ? money(i.value) : i.kind.startsWith('pct') ? `${rateText(i.value)} ${tx(FEE_KIND[i.kind]).replace('% ', '')}` : `${i.value} ${tx(FEE_KIND[i.kind])}`
  const item = (i: FeeItem, p: Partial<FeeItem>) => set({ ...f!, items: f!.items.map(x => (x.id === i.id ? { ...x, ...p } : x)) })
  return <Page title={t('قوالب الرسوم', 'Fee templates')} sub={t('بيختار المستشار القالب، والرسوم بتنحسب لحالها.', 'The officer picks a template and the fees work themselves out.')} actions={<Button kind="main" onClick={() => set({ name: BLANK, goal: 'any', active: true, items: [] })}><Icon name="plus" />{t('قالب', 'Template')}</Button>}><DemoMark wide />
    <Loaded from={cat}>{c => c.fees.length ? <div className="products">{c.fees.map(x => <article key={x.id} className={`panel ${x.active ? '' : 'off'}`}><header><h2>{tx(x.name)}</h2><Badge tone={x.active ? 'info' : 'mute'}>{x.active ? tx(GOAL[x.goal]) : t('موقوف', 'Off')}</Badge></header><table className="mini"><tbody>{x.items.map(i => <tr key={i.id}><td>{tx(i.name)}</td><td>{show(i)}</td></tr>)}</tbody></table><Button small onClick={() => set(x)}>{t('تعديل', 'Edit')}</Button></article>)}</div> : <Empty>{t('ضيف أول قالب رسوم.', 'Add the first fee template.')}</Empty>}</Loaded>
    {f && <Modal wide title={t('قالب رسوم', 'Fee template')} onClose={() => set(null)}><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('fees.save', f); set(null); await cat.reload() }, t('انحفظ', 'Saved')) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => set({ ...f, name })} /><Pick label={t('لأي هدف', 'For')} value={f.goal} onChange={goal => set({ ...f, goal })} items={goals.map(id => ({ id, label: tx(GOAL[id]) }))} /></div>
      {f.items.map(i => <div key={i.id} className="feerow"><div className="grid2"><TextPair label={t('الرسم', 'Fee')} value={i.name} onChange={name => item(i, { name })} /><Pick label={t('المجموعة', 'Group')} value={i.group} onChange={group => item(i, { group })} items={FEE_GROUPS.map(id => ({ id, label: tx(FEE_GROUP[id]) }))} /><Pick label={t('كيف بينحسب', 'Worked out as')} value={i.kind} onChange={kind => item(i, { kind, value: 0 })} items={FEE_KINDS.map(id => ({ id, label: tx(FEE_KIND[id]) }))} />
        {i.kind === 'amount' ? <MoneyField label={t('القيمة', 'Value')} value={i.value} onChange={value => item(i, { value })} /> : <NumField label={t('القيمة', 'Value')} suffix={i.kind.startsWith('pct') ? '%' : t('شهر', 'months')} value={i.value} onChange={value => item(i, { value })} />}</div><Button small kind="danger" onClick={() => set({ ...f, items: f.items.filter(x => x.id !== i.id) })}>{t('احذف الرسم', 'Remove fee')}</Button></div>)}
      <Button onClick={() => set({ ...f, items: [...f.items, { id: randomId(), name: BLANK, group: 'services', kind: 'amount', value: 0 }] })}><Icon name="plus" />{t('رسم', 'Fee')}</Button><Check label={t('فعّال', 'Active')} value={f.active} onChange={active => set({ ...f, active })} />
      <footer className="row end"><Button onClick={() => set(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>}
  </Page>
}

export function RulesPage() {
  const cat = useLending()
  return <Loaded from={cat}>{c => <RulesForm key={JSON.stringify(c.lending)} value={c.lending} reload={cat.reload} />}</Loaded>
}
function RulesForm({ value, reload }: { value: Lending; reload(): Promise<void> }) {
  const { t, tx } = useApp()
  const api = useMethods()
  const { busy, act } = useAction()
  const [f, set] = useState(value)
  const r = f.rules, rule = (p: Partial<typeof r>) => set({ ...f, rules: { ...r, ...p } })
  const pct = (label: string, k: Exclude<keyof typeof r, 'disclaimer'>, hint?: string) => <NumField label={label} hint={hint} suffix="%" value={r[k]} onChange={n => rule({ [k]: n })} />
  return <Page title={t('قواعد الحساب', 'Calculation rules')} sub={t('كل مقارنة بتحفظ القواعد اللي انحسبت فيها.', 'Every plan keeps the rules it was calculated with.')}><DemoMark wide /><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('rules.save', { rules: f.rules, documents: f.documents, reviewDropPct: f.reviewDropPct }); await reload() }, t('انحفظت القواعد', 'Rules saved')) }}>
    <section className="panel"><h2>{t('مصاريف البيت لما ما تكون معروفة', 'Home costs when they are not known')}</h2><div className="grid2">{pct(t('ضريبة العقار بالسنة من السعر', 'Property tax a year, of the price'), 'propertyTaxPct')}{pct(t('تأمين البيت بالسنة من السعر', 'Home insurance a year, of the price'), 'homeInsurancePct')}</div></section>
    <section className="panel"><h2>{t('تأمين القرض', 'Mortgage insurance')}</h2><div className="grid2">{pct(t('مطلوب إذا القرض أكتر من', 'Needed when the loan is above'), 'insuredAbovePct', t('من سعر العقار', 'of the price'))}{pct(t('بيوقف لما ينزل الرصيد لـ', 'Stops when the balance falls to'), 'insuredUntilPct', t('من سعر العقار', 'of the price'))}</div></section>
    <section className="panel"><h2>{t('حدود الدخل', 'Income guides')}</h2><p className="muted">{t('تنبيه للمستشار بس، ما بيمنع الإرسال وما بيطلع للزبون.', 'A warning for the officer only. It does not block sending and customers do not see it.')}</p><div className="grid2">{pct(t('السكن من الدخل', 'Housing, of income'), 'housingLimitPct')}{pct(t('كل الأقساط من الدخل', 'All payments, of income'), 'debtLimitPct')}</div></section>
    <section className="panel"><h2>{t('توقعات المستقبل', 'Looking ahead')}</h2><div className="grid2">{pct(t('زيادة سعر البيت بالسنة', 'Home value growth a year'), 'growthPct')}{pct(t('زيادة الأجار بالسنة', 'Rent growth a year'), 'rentGrowthPct')}{pct(t('عائد التوفير بالسنة', 'Return on savings a year'), 'savingsPct')}{pct(t('كلفة بيع البيت', 'Cost of selling the home'), 'sellingPct')}<NumField label={t('نبّهني على زبون قديم إذا نزلت الفائدة', 'Flag a past customer when rates fall by')} suffix="%" value={f.reviewDropPct} onChange={reviewDropPct => set({ ...f, reviewDropPct })} /></div></section>
    <section className="panel"><h2>{t('تنبيه قانوني بيطلع تحت كل حساب', 'Notice shown under every calculation')}</h2><div className="grid2"><TextPair area label={t('النص', 'Text')} value={r.disclaimer} onChange={disclaimer => rule({ disclaimer })} /></div></section>
    <section className="panel"><h2>{t('الأوراق المطلوبة', 'Documents to collect')}</h2>{f.documents.map(d => { const up = (p: Partial<typeof d>) => set({ ...f, documents: f.documents.map(x => (x.id === d.id ? { ...x, ...p } : x)) }); return <div key={d.id} className="docrow"><TextPair label={t('الورقة', 'Document')} value={d.name} onChange={name => up({ name })} /><Pick label={t('لأي هدف', 'For')} value={d.goal} onChange={goal => up({ goal: goal as Goal | 'any' })} items={goals.map(id => ({ id, label: tx(GOAL[id]) }))} /><button type="button" className="iconbtn" aria-label={t(`احذف ${tx(d.name)}`, `Remove ${tx(d.name)}`)} onClick={() => set({ ...f, documents: f.documents.filter(x => x.id !== d.id) })}><Icon name="close" /></button></div> })}
      <Button onClick={() => set({ ...f, documents: [...f.documents, { id: randomId(), name: BLANK, goal: 'any' }] })}><Icon name="plus" />{t('ورقة', 'Document')}</Button></section>
    <div className="savebar"><Button type="submit" kind="main" disabled={busy}>{t('احفظ القواعد', 'Save rules')}</Button></div></form></Page>
}
