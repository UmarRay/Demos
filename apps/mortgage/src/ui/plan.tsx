import { randomId, type Out } from '@sys/core'
import { Area, Button, Check, CopyLink, Empty, Icon, Loaded, Modal, MoneyField, NumField, Page, Pick, StateBadge, TextField, go, linkTo, useAction, useApp, useLoad, waLink } from '@sys/ui'
import { useEffect, useRef, useState } from 'react'
import type { MortgageMethods } from '../system'
import { newChoice } from '../system/engine'
import type { Catalog } from '../system/methods'
import type { Baseline, Choice, Facts, PlanVersion, Rules, Scenario } from '../system/model'
import { Compare, DemoMark, Letter, rateText, useLending, useMethods, whole } from './shared'
import { BUYDOWN, GOAL, PLAN } from './words'

interface Work { facts: Facts; choices: Choice[]; recommendedId: string; stayYears: number; message: string; video: string }
const workOf = (v: PlanVersion): Work => ({ facts: v.facts, choices: v.scenarios.map(s => s.choice), recommendedId: v.recommendedId, stayYears: v.stayYears, message: v.message, video: v.video })

function FactsForm({ value: f, rules, onChange }: { value: Facts; rules: Rules; onChange(f: Facts): void }) {
  const { t } = useApp()
  const up = (p: Partial<Facts>) => onChange({ ...f, ...p })
  const cur = f.current
  return <>
    <div className="grid2"><MoneyField label={f.goal === 'purchase' ? t('سعر العقار', 'Property price') : t('قيمة البيت اليوم', 'Home value today')} value={f.price} onChange={price => up({ price })} /><MoneyField label={t('الدخل الشهري قبل الضريبة', 'Monthly income before tax')} value={f.income} onChange={income => up({ income })} />
      <TextField label={t('العقار', 'Property')} value={f.property} onChange={property => up({ property })} maxLength={200} />{f.goal === 'purchase' && <MoneyField label={t('الأجار الحالي بالشهر', 'Current monthly rent')} hint={t('لمقارنة الأجار بالتملّك. اتركه صفر لتخفيها.', 'For rent or own. Leave at zero to hide it.')} value={f.rent} onChange={rent => up({ rent })} />}</div>
    {cur && <><h3 className="sub">{t('القرض الحالي', 'Current loan')}</h3><div className="grid3"><MoneyField label={t('الرصيد الباقي', 'Balance')} value={cur.balance} onChange={balance => up({ current: { ...cur, balance } })} /><NumField label={t('الفائدة', 'Rate')} suffix="%" value={cur.ratePct} onChange={ratePct => up({ current: { ...cur, ratePct } })} /><MoneyField label={t('القسط الشهري', 'Monthly payment')} value={cur.payment} onChange={payment => up({ current: { ...cur, payment } })} /></div></>}
    <h3 className="sub">{t('مصاريف البيت', 'Home costs')}</h3>
    {f.price > 0 && !f.taxYear && !f.insuranceYear && <p className="muted">{t('لسا ما انحسبت ضريبة ولا تأمين.', 'No tax or insurance is counted yet.')} <Button kind="quiet" onClick={() => up({ taxYear: Math.round(f.price * rules.propertyTaxPct / 100), insuranceYear: Math.round(f.price * rules.homeInsurancePct / 100) })}>{t('قدّرهم من قواعد الشركة', 'Estimate them from company rules')}</Button></p>}
    <div className="grid3"><MoneyField label={t('ضريبة العقار بالسنة', 'Property tax a year')} value={f.taxYear} onChange={taxYear => up({ taxYear })} /><MoneyField label={t('تأمين البيت بالسنة', 'Home insurance a year')} value={f.insuranceYear} onChange={insuranceYear => up({ insuranceYear })} /><MoneyField label={t('خدمات البناية بالشهر', 'Building fees a month')} value={f.hoaMonth} onChange={hoaMonth => up({ hoaMonth })} /></div>
    <h3 className="sub">{t('ديون تانية', 'Other debts')}</h3>
    {f.debts.map(d => { const set = (p: Partial<typeof d>) => up({ debts: f.debts.map(x => (x.id === d.id ? { ...x, ...p } : x)) }); return <div key={d.id} className="debt"><TextField label={t('الدين', 'Debt')} value={d.name} onChange={name => set({ name })} maxLength={60} required /><MoneyField label={t('الرصيد', 'Balance')} value={d.balance} onChange={balance => set({ balance })} /><NumField label={t('الفائدة', 'Rate')} suffix="%" value={d.ratePct} onChange={ratePct => set({ ratePct })} /><MoneyField label={t('بالشهر', 'Monthly')} value={d.payment} onChange={payment => set({ payment })} />
      <button type="button" className="iconbtn" aria-label={t(`احذف ${d.name}`, `Remove ${d.name}`)} onClick={() => up({ debts: f.debts.filter(x => x.id !== d.id) })}><Icon name="close" /></button></div> })}
    {f.debts.length < 20 && <Button small onClick={() => up({ debts: [...f.debts, { id: randomId(), name: t('دين', 'Debt'), balance: 0, ratePct: 0, payment: 0 }] })}><Icon name="plus" />{t('دين', 'Debt')}</Button>}
  </>
}

function ChoiceForm({ value: c, facts, cat, max, onChange }: { value: Choice; facts: Facts; cat: Catalog; max: number; onChange(c: Choice): void }) {
  const { t, tx } = useApp()
  const up = (p: Partial<Choice>) => onChange({ ...c, ...p })
  const buying = facts.goal === 'purchase'
  const products = cat.products.filter(p => (p.active && (buying ? p.use === 'first' : true)) || p.id === c.productId), p = products.find(x => x.id === c.productId)
  const seconds = cat.products.filter(x => x.use === 'second' && (x.active || x.id === c.secondId))
  const fees = cat.fees.filter(x => (x.active && (x.goal === 'any' || x.goal === facts.goal)) || x.id === c.feeId)
  const pointName = (n: number) => n === 0 ? t('بلا نقاط', 'No points') : n > 0 ? t(`${n} نقطة من الزبون`, `${n} ${n === 1 ? 'point' : 'points'} paid`) : t(`رصيد ${-n} نقطة للزبون`, `${-n} ${n === -1 ? 'point' : 'points'} credit`)
  const plainFixed = p && !p.fixedMonths && !p.interestOnly
  return <>
    <div className="grid2"><Pick label={t('منتج القرض', 'Loan product')} value={c.productId} onChange={id => { const n = cat.products.find(x => x.id === id)!; up({ productId: id, points: n.rates.some(r => r.points === c.points) ? c.points : n.rates[0].points, keep: !buying && n.use === 'second', buydown: n.fixedMonths || n.interestOnly ? 'none' : c.buydown }) }} items={products.map(x => ({ id: x.id, label: tx(x.name) }))} />
      <Pick label={t('الفائدة والنقاط', 'Rate and points')} hint={t('كل نقطة = 1% من القرض', 'One point = 1% of the loan')} value={String(c.points)} onChange={v => up({ points: Number(v) })} items={(p?.rates ?? []).map(r => ({ id: String(r.points), label: `${rateText(r.ratePct)} · ${pointName(r.points)}` }))} />
      {buying ? <MoneyField label={t('الدفعة الأولى', 'Down payment')} hint={facts.price > 0 ? rateText((c.down / facts.price) * 100) : undefined} value={c.down} onChange={down => up({ down })} /> : <MoneyField label={t('كاش بدّه ياه بإيده', 'Cash to take out')} value={c.cashOut} onChange={cashOut => up({ cashOut })} />}
      <TextField label={t('اسم الخيار (اختياري)', 'Option name (optional)')} value={c.name} onChange={name => up({ name })} maxLength={60} /></div>
    {!buying && facts.debts.length > 0 && <fieldset><legend>{t('ديون بيسكّرها هالقرض', 'Debts this loan pays off')}</legend><div className="row">{facts.debts.map(d => <Check key={d.id} label={d.name} value={c.payDebts.includes(d.id)} onChange={on => up({ payDebts: on ? [...c.payDebts, d.id] : c.payDebts.filter(x => x !== d.id) })} />)}</div></fieldset>}
    {c.keep && <p className="muted">{t('القرض الحالي بيضل متل ما هو، وهاد قرض ثاني وراه.', 'The current loan stays as it is. This is a second loan behind it.')}</p>}
    <h3 className="sub">{t('الرسوم', 'Fees')}</h3><div className="grid2"><Pick label={t('قالب الرسوم', 'Fee template')} value={c.feeId} onChange={feeId => up({ feeId })} items={fees.map(x => ({ id: x.id, label: tx(x.name) }))} /><NumField label={t(`تخفيض رسوم الممول (حدّك ${max}%)`, `Lender-fee discount (your limit is ${max}%)`)} suffix="%" value={c.feeDiscountPct} onChange={n => up({ feeDiscountPct: Math.min(100, Math.max(0, n)) })} /></div>
    <Check label={t('ضيف الرسوم على القرض بدل ما تندفع كاش', 'Add the fees to the loan instead of paying them in cash')} value={c.financeFees} onChange={financeFees => up({ financeFees })} />
    <details open={c.buydown !== 'none' || !!c.secondId || c.biweekly || c.extraMonthly > 0 || c.onceAmount > 0}><summary>{t('استراتيجيات: تخفيض أول السنين، دفع أسرع، قرض ثاني', 'Strategies: lower first years, faster payoff, second loan')}</summary>
      <div className="grid2">{plainFixed && <><Pick label={t('تخفيض فائدة أول السنين', 'Lower rate in the first years')} value={c.buydown} onChange={buydown => up({ buydown })} items={(Object.keys(BUYDOWN) as Choice['buydown'][]).map(id => ({ id, label: tx(BUYDOWN[id]) }))} />{c.buydown !== 'none' && <Pick label={t('مين بيدفع كلفته', 'Who pays for it')} value={c.buydownBy} onChange={buydownBy => up({ buydownBy })} items={[{ id: 'seller', label: t('البائع', 'The seller') }, { id: 'borrower', label: t('الزبون', 'The borrower') }]} />}</>}
        <MoneyField label={t('زيادة كل شهر على الأصل', 'Extra every month')} value={c.extraMonthly} onChange={extraMonthly => up({ extraMonthly })} /><MoneyField label={t('دفعة إضافية مرة وحدة', 'One extra payment')} value={c.onceAmount} onChange={onceAmount => up({ onceAmount })} />
        {c.onceAmount > 0 && <NumField label={t('بأي شهر من القرض', 'In which month of the loan')} value={c.onceMonth} onChange={n => up({ onceMonth: Math.min(480, Math.max(1, Math.round(n))) })} />}
        {buying && seconds.length > 0 && <Pick label={t('قرض ثاني بنفس الوقت', 'Second loan at the same time')} value={c.secondId} onChange={secondId => up({ secondId, secondAmount: secondId ? c.secondAmount : 0 })} items={[{ id: '', label: t('بلا', 'None') }, ...seconds.map(x => ({ id: x.id, label: tx(x.name) }))]} />}{c.secondId && <MoneyField label={t('مبلغ القرض الثاني', 'Second loan amount')} value={c.secondAmount} onChange={secondAmount => up({ secondAmount })} />}</div>
      <Check label={t('نص قسط كل أسبوعين بدل قسط بالشهر', 'Half a payment every two weeks instead of monthly')} value={c.biweekly} onChange={biweekly => up({ biweekly })} /></details>
  </>
}

export function PlanPage({ id }: { id: string }) {
  const api = useMethods()
  const data = useLoad(() => api('plans.get', { id }), [id])
  const cat = useLending()
  return <Loaded from={data}>{d => <Loaded from={cat}>{c => { const v = d.plan.versions.at(-1)!; return <Editor key={`${v.n} ${v.status}`} data={d} cat={c} reload={data.reload} /> }}</Loaded>}</Loaded>
}

type Data = Out<MortgageMethods['plans.get']>
function Editor({ data, cat, reload }: { data: Data; cat: Catalog; reload(): Promise<void> }) {
  const { t, tx, me, has, date, lang, installed, say } = useApp()
  const api = useMethods()
  const { plan, customer, state, fileId } = data
  const { id } = plan
  const last = plan.versions.at(-1)!
  const [shown, setShown] = useState(last.n)
  const old = shown === last.n ? null : plan.versions.find(v => v.n === shown)!
  const [work, setWork] = useState(() => workOf(last))
  const [saved, setSaved] = useState(() => JSON.stringify(workOf(last)))
  const [live, setLive] = useState<{ now: Baseline | null; scenarios: Scenario[]; error?: unknown }>({ now: last.now, scenarios: last.scenarios })
  const [edit, setEdit] = useState<{ choice: Choice; isNew: boolean } | null>(null)
  const [agree, setAgree] = useState<{ by: string; scenarioId: string } | null>(null)
  const [reply, setReply] = useState('')
  const [factsOpen, setFactsOpen] = useState(!last.scenarios.length)
  const { busy, act } = useAction()
  const locked = last.status === 'approved' || !has('sales')
  const dirty = JSON.stringify(work) !== saved
  const cur = last.currency
  const up = (p: Partial<Work>) => setWork(w => ({ ...w, ...p }))
  const run = useRef(0)
  const numbers = JSON.stringify([work.facts, work.choices])
  useEffect(() => { // the server calculates; typing waits a moment
    if (locked) return
    const mine = ++run.current
    const timer = setTimeout(() => { api('plans.preview', { id, facts: work.facts, choices: work.choices, reprice: false }).then(r => { if (mine === run.current) setLive(r) }, error => { if (mine === run.current) setLive(l => ({ ...l, error })) }) }, 250)
    return () => clearTimeout(timer)
  }, [numbers]) // eslint-disable-line
  const save = (reprice = false) => act(async () => {
    const p = await api('plans.save', { ...work, id, n: last.n, reprice })
    const v = p.versions.at(-1)!
    setSaved(JSON.stringify(work))
    setLive({ now: v.now, scenarios: v.scenarios })
    await reload()
  }, reprice ? t('تحدّثت على فوائد اليوم', 'Updated to today’s rates') : t('انحفظ', 'Saved'))
  const send = () => act(async () => {
    if (dirty) await api('plans.save', { ...work, id, n: last.n, reprice: false })
    await api('plans.send', { id })
    await reload()
  }, t('صارت المقارنة جاهزة للزبون', 'The plan is ready for the customer'))
  const add = (from?: Choice) => {
    if (from) return up({ choices: [...work.choices, { ...from, id: randomId(), name: '' }] })
    const p = cat.products.find(x => x.active && x.use === 'first' && !work.choices.some(c => c.productId === x.id)) ?? cat.products.find(x => x.active && x.use === 'first')
    const fees = cat.fees.find(x => x.active && x.goal === work.facts.goal) ?? cat.fees.find(x => x.active && x.goal === 'any')
    if (p && fees) setEdit({ choice: newChoice(randomId(), p, fees, work.facts.goal === 'purchase' ? work.choices[0]?.down ?? Math.round(work.facts.price * 0.2) : 0), isNew: true })
  }
  const ready = cat.products.some(p => p.active && p.use === 'first') && cat.fees.some(x => x.active && (x.goal === 'any' || x.goal === work.facts.goal))
  const view = old ? { now: old.now, scenarios: old.scenarios } : live
  const facts = old ? old.facts : work.facts
  const blocked = live.scenarios.some(s => s.calc.problems.length)
  const link = linkTo(`q-${plan.token}`)
  const text = lang === 'ar' ? `أهلين ${customer.name}، هي مقارنة القروض من ${tx(me.company!.name)}: ${link}` : `Hi ${customer.name}, here is your loan comparison from ${tx(me.company!.name)}: ${link}`
  const everSent = plan.versions.some(v => v.status !== 'draft')
  return <Page title={<>{plan.number} <StateBadge map={PLAN} k={old ? old.status : state} /></>} sub={<><a href={`#app-customer-${customer.id}`}>{customer.name}</a> · {tx(GOAL[facts.goal])}</>} actions={<>
    {fileId && <Button kind="main" onClick={() => go(`app-order-${fileId}`)}>{t('افتح ملف القرض', 'Open loan file')}</Button>}
    {everSent && <>{installed && <CopyLink hash={`q-${plan.token}`} label={t('انسخ رابط الزبون', 'Copy customer link')} />}<Button onClick={() => go(`q-${plan.token}`)}>{t('شوفها متل الزبون', 'View as customer')}</Button></>}
    <Button onClick={() => go(`print-plan-${id}`)}>{installed ? t('طباعة أو PDF', 'Print or PDF') : t('نسخة الطباعة', 'Print view')}</Button>
    {!locked && !old && (dirty || last.status !== 'draft') && <Button disabled={busy || !dirty} onClick={() => save()}>{t('احفظ', 'Save')}</Button>}
    {last.status === 'draft' && !old && <Button kind="main" disabled={busy || blocked || !work.choices.length} onClick={send}>{t('جهّز رابط الزبون', 'Publish to customer')}</Button>}</>}>
    {plan.versions.length > 1 && <div className="chips versions">{plan.versions.map(v => <button key={v.n} type="button" aria-pressed={v.n === shown} onClick={() => setShown(v.n)}>{t('نسخة', 'Version')} {v.n} · {tx(PLAN[v.status][0])}</button>)}</div>}
    {last.status === 'sent' && <div className="notice"><p>{last.viewedAt ? t(`الزبون فتح المقارنة ${last.views} مرات، آخر مرة ${date(last.lastViewedAt)}.`, `Opened ${last.views} times, last on ${date(last.lastViewedAt)}.`) : t('الزبون لسا ما فتح المقارنة.', 'The customer has not opened it yet.')} {t('أي حفظ هلأ بيعمل نسخة جديدة.', 'Saving a change now starts a new version.')}</p>
      <div className="row">{installed && customer.phone && <a className="btn plain small" target="_blank" rel="noreferrer" href={waLink(customer.phone, text)}>{t('ابعتها واتساب', 'Send on WhatsApp')}</a>}{state !== 'expired' && <Button small onClick={() => setAgree({ by: customer.name, scenarioId: last.recommendedId || last.scenarios[0].choice.id })}>{t('الزبون اختار شفهي', 'Chosen in person')}</Button>}</div></div>}
    {last.status === 'declined' && <div className="notice"><p>{t('سبب الرفض:', 'Reason:')} {last.reason || t('ما ذكر سبب', 'none given')}</p></div>}
    <DemoMark wide />
    {!locked && !old && <section className="panel"><button type="button" className="fold" aria-expanded={factsOpen} onClick={() => setFactsOpen(!factsOpen)}><h2>{t('وضع الزبون والعقار', 'Customer and property')}</h2><span>{facts.price > 0 && whole(facts.price, cur)}{facts.income > 0 && ` · ${t('دخل', 'income')} ${whole(facts.income, cur)}`}</span></button>{factsOpen && <FactsForm rules={cat.lending.rules} value={work.facts} onChange={facts => up({ facts })} />}</section>}
    {live.error !== undefined && !old && <p className="notice">{say(live.error)}</p>}
    {view.scenarios.length ? <Compare options={view.scenarios.map(s => ({ id: s.choice.id, calc: s.calc, borrowerPaysSubsidy: s.choice.buydownBy === 'borrower' }))} now={view.now} facts={facts} rules={old ? old.rules : last.rules} currency={cur} years={old ? old.stayYears : work.stayYears} onYears={stayYears => !old && up({ stayYears })} recommendedId={old ? old.recommendedId : work.recommendedId} chosenId={last.chosenId}
      footer={o => { const c = work.choices.find(x => x.id === o.id), s = view.scenarios.find(x => x.choice.id === o.id)!; return <>
        {has('costs') && <p className="muted">{t('دخل الشركة', 'Company income')}: {whole(s.calc.margin, cur)}</p>}
        {s.calc.debtPct > 0 && <p className="muted">{t(`السكن ${s.calc.housingPct}% من الدخل، وكل الأقساط ${s.calc.debtPct}%`, `Housing ${s.calc.housingPct}% of income, all payments ${s.calc.debtPct}%`)}</p>}
        {!locked && !old && c && <div className="row"><Button small onClick={() => setEdit({ choice: c, isNew: false })}>{t('تعديل', 'Edit')}</Button><Button small kind="quiet" aria-pressed={work.recommendedId === c.id} onClick={() => up({ recommendedId: work.recommendedId === c.id ? '' : c.id })}>{work.recommendedId === c.id ? t('شيل النصيحة', 'Remove pick') : t('انصح فيه', 'Recommend')}</Button>{work.choices.length < 4 && <Button small kind="quiet" onClick={() => add(c)}>{t('نسخ', 'Duplicate')}</Button>}<Button small kind="danger" onClick={() => up({ choices: work.choices.filter(x => x.id !== c.id) })}>{t('حذف', 'Remove')}</Button></div>}</> }} />
      : <Empty>{ready ? t('حط سعر العقار، وبعدها ضيف خيار قرض وبتطلع الأرقام فوراً.', 'Enter the property price, then add a loan option. The numbers show right away.') : t('ما في منتجات قروض أو قوالب رسوم فعّالة. بيضيفهم المدير من «القروض والفوائد» و«قوالب الرسوم».', 'There are no active loan products or fee templates. A manager adds them under Loans and rates, and Fee templates.')}</Empty>}
    {!locked && !old && work.choices.length < 4 && <Button kind="main" className="full" disabled={!ready || work.facts.price <= 0} onClick={() => add()}><Icon name="plus" />{t('ضيف خيار قرض', 'Add a loan option')}</Button>}
    <div className="split">
      <section className="panel"><h2>{t('كلمتك للزبون', 'Your words to the customer')}</h2>{locked || old ? <p>{(old ?? last).message || '–'}</p> : <><Area label={t('رسالة بتطلع أول الصفحة', 'A message at the top of the page')} rows={4} value={work.message} onChange={message => up({ message })} /><TextField label={t('رابط فيديو شرح (اختياري)', 'Link to a video explanation (optional)')} type="url" dir="ltr" placeholder="https://" value={work.video} onChange={video => up({ video })} />
        {last.scenarios.length > 0 && <Button className="full" disabled={busy} onClick={() => save(true)}>{t('حدّث على فوائد وقواعد اليوم', 'Update to today’s rates and rules')}</Button>}</>}</section>
      <section className="panel"><h2>{t('المحادثة مع الزبون', 'Messages with the customer')}</h2>{plan.messages.length ? <ul className="chat">{plan.messages.map((m, i) => <li key={i} className={m.from}>{m.text}<small>{m.by} · {date(m.at)}</small></li>)}</ul> : <p className="muted">{t('أسئلة الزبون من صفحته بتوصل لهون.', 'Questions asked on the customer page arrive here.')}</p>}
        {everSent && <form className="row" onSubmit={e => { e.preventDefault(); void act(async () => { await api('plans.reply', { id, text: reply }); setReply(''); await reload() }) }}><input aria-label={t('رد', 'Reply')} placeholder={t('اكتب ردك', 'Write a reply')} value={reply} onChange={e => setReply(e.target.value)} required /><Button type="submit" disabled={busy}>{t('رد', 'Reply')}</Button></form>}</section>
    </div>
    {edit && <ChoiceModal start={edit.choice} facts={work.facts} cat={cat} planId={id} max={me.user!.maxDiscountPct} currency={cur} onClose={() => setEdit(null)} onSave={c => { up({ choices: edit.isNew ? [...work.choices, c] : work.choices.map(x => (x.id === c.id ? c : x)) }); setEdit(null) }} />}
    {agree && <Modal title={t('الزبون اختار شفهي', 'Chosen in person')} onClose={() => setAgree(null)}><TextField label={t('اسم الشخص اللي اختار', 'Name of the person who chose')} value={agree.by} onChange={by => setAgree({ ...agree, by })} />
      <fieldset><legend>{t('أي خيار؟', 'Which option?')}</legend>{last.scenarios.map((s, i) => <label key={s.choice.id} className="check"><input type="radio" name="agreed" checked={agree.scenarioId === s.choice.id} onChange={() => setAgree({ ...agree, scenarioId: s.choice.id })} /><span><Letter i={i} /> {tx(s.calc.title)}</span></label>)}</fieldset>
      <footer className="row end"><Button onClick={() => setAgree(null)}>{t('إلغاء', 'Cancel')}</Button><Button kind="main" disabled={busy || !agree.by.trim()} onClick={() => act(async () => go(`app-order-${(await api('plans.choose', { id, ...agree })).fileId}`))}>{t('سجّل الاختيار وافتح ملف', 'Record choice and open a file')}</Button></footer></Modal>}
  </Page>
}

function ChoiceModal({ start, facts, cat, planId, max, currency, onSave, onClose }: { start: Choice; facts: Facts; cat: Catalog; planId: string; max: number; currency: string; onSave(c: Choice): void; onClose(): void }) {
  const { t, tx, say } = useApp()
  const api = useMethods()
  const [c, set] = useState(start)
  const [res, setRes] = useState<{ s?: Scenario; error?: unknown }>({})
  useEffect(() => {
    let live = true
    const timer = setTimeout(() => { api('plans.preview', { id: planId, facts, choices: [c], reprice: false }).then(r => { if (live) setRes({ s: r.scenarios[0] }) }, error => { if (live) setRes({ error }) }) }, 200)
    return () => { live = false; clearTimeout(timer) }
  }, [c]) // eslint-disable-line
  const k = res.s?.calc
  const over = c.feeDiscountPct > max
  return <Modal wide title={t('خيار القرض', 'Loan option')} onClose={onClose}><div className="editor loaneditor"><div><ChoiceForm value={c} facts={facts} cat={cat} max={max} onChange={set} /></div>
    <aside><p className="price">{k ? whole(k.housing, currency) : '…'}</p><p className="muted">{t('بالشهر للسكن', 'a month for housing')} <DemoMark /></p>{res.error !== undefined && <p className="problem">{say(res.error)}</p>}{over && <p className="problem">{t(`تخفيض الرسوم أعلى من حدّك (${max}%)`, `The fee discount is above your limit (${max}%)`)}</p>}
      {k && <>{k.problems.map((p, i) => <p key={i} className="problem">{tx(p)}</p>)}{k.warnings.map((p, i) => <p key={i} className="warning">{tx(p)}</p>)}
        <table className="mini"><tbody><tr><td>{t('مبلغ القرض', 'Loan amount')}</td><td>{whole(k.loan, currency)}</td></tr><tr><td>{t('الفائدة', 'Rate')}</td><td>{rateText(k.ratePct)}</td></tr><tr><td>{t('قسط القرض', 'Loan payment')}</td><td>{whole(k.monthly.loan, currency)}</td></tr>{k.monthly.insurance > 0 && <tr><td>{t('تأمين القرض', 'Mortgage insurance')}</td><td>{whole(k.monthly.insurance, currency)}</td></tr>}<tr><td>{t('الرسوم', 'Fees')}</td><td>{whole(k.closing, currency)}</td></tr><tr><td>{t('المطلوب يوم التوقيع', 'Needed at closing')}</td><td>{whole(k.cashToClose, currency)}</td></tr></tbody></table></>}</aside></div>
    <footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button kind="main" disabled={!k || over || res.error !== undefined} onClick={() => onSave(c)}>{t('اعتمد الخيار', 'Use this option')}</Button></footer></Modal>
}
