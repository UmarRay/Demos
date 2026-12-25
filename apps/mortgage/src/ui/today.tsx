import { addDays, dayOf, type Appointment } from '@sys/core'
import { Badge, Button, CustomerForm, Empty, Icon, Loaded, Page, Rows, STAGE, SOURCE, StateBadge, VISIT, VISIT_STATE, VisitForm, go, useAction, useApp, useLoad, waLink } from '@sys/ui'
import { useState } from 'react'
import type { Goal } from '../system/model'
import { DemoMark, rateText, useMethods, whole } from './shared'
import { FILE, GOAL, PLAN } from './words'

export function Today() {
  const { t, tx, me, has, date } = useApp()
  const api = useMethods()
  const today = dayOf(new Date())
  const visits = useLoad(() => api('visits.list', { from: today, to: dayOf(addDays(new Date(), 7)) }), [])
  const plans = useLoad(() => has('sales') ? api('plans.list', {}) : Promise.resolve([]), [])
  const files = useLoad(() => api('files.list', {}), [])
  const reviews = useLoad(() => has('sales') ? api('reviews.list', {}) : Promise.resolve([]), [])
  const [busyNew, setNew] = useState(false)
  const waiting = (plans.data ?? []).filter(p => p.state === 'sent' || p.state === 'viewed' || p.waiting)
  const open = (files.data ?? []).filter(f => f.stage !== 'funded')
  return <Page title={t(`أهلين ${me.user!.name}`, `Hello ${me.user!.name}`)} sub={date(today)} actions={has('sales') && <Button kind="main" onClick={() => setNew(true)}><Icon name="plus" />{t('زبون جديد', 'New customer')}</Button>}>
    <div className="split">
      {has('sales') && <section className="panel"><h2>{t('مقارنات ناطرة قرار', 'Plans waiting for a decision')}</h2><Loaded from={plans}>{() => waiting.length ? <ul className="feed">{waiting.map(p => <li key={p.id}>
        <b>{whole(p.monthly, p.currency)}</b><div><a href={`#app-quote-${p.id}`}>{p.customer}</a><small>{p.views ? t(`انفتحت ${p.views} مرات، آخرها ${date(p.lastViewedAt)}`, `Opened ${p.views} times, last on ${date(p.lastViewedAt)}`) : t('لسا ما انفتحت', 'Not opened yet')}</small></div>
        {p.waiting ? <Badge tone="bad">{t('سأل سؤال', 'Asked a question')}</Badge> : <StateBadge map={PLAN} k={p.state} />}</li>)}</ul> : <Empty>{t('ما في مقارنات ناطرة', 'No plans are waiting')}</Empty>}</Loaded></section>}
      <section className="panel"><h2>{t('المواعيد الجاية', 'Coming meetings')}</h2><Loaded from={visits}>{list => { const next = list.filter(v => v.status !== 'cancelled' && v.status !== 'done'); return next.length ? <ul className="feed">{next.map(v => <li key={v.id}>
        <b dir="ltr">{v.start.slice(11)}</b><div>{has('sales') ? <a href={`#app-customer-${v.customerId}`}>{v.customer}</a> : v.customer}<small>{[v.start.slice(0, 10) === today ? t('اليوم', 'Today') : date(v.start.slice(0, 10)), tx(VISIT[v.kind]), v.note].filter(Boolean).join(' · ')}</small></div><StateBadge map={VISIT_STATE} k={v.status} /></li>)}</ul> : <Empty>{t('ما في مواعيد بالأسبوع الجاي', 'No meetings in the next week')}</Empty> }}</Loaded></section>
      <section className="panel"><h2>{t('ملفات شغّالة', 'Open loan files')}</h2><Loaded from={files}>{() => open.length ? <ul className="feed">{open.map(f => <li key={f.id}>
        <b>{f.number}</b><div><a href={`#app-order-${f.id}`}>{f.customer}</a><small>{t(`أوراق مقبولة ${f.accepted} من ${f.docs}`, `${f.accepted} of ${f.docs} documents accepted`)} · {t('التوقيع', 'Closing')} {date(f.closing)}</small></div>
        <Badge tone={f.fix || f.closing < today ? 'bad' : 'info'}>{f.closing < today ? t('متأخر', 'Late') : f.fix ? t('ورقة بدها تصحيح', 'Document to fix') : tx(FILE[f.stage])}</Badge></li>)}</ul> : <Empty>{t('ما في ملفات مفتوحة', 'No open files')}</Empty>}</Loaded></section>
      {has('sales') && <section className="panel"><h2>{t('زبائن ممكن يوفّروا اليوم', 'Customers who could save today')}</h2><p className="muted">{t('قروض انصرفت بفائدة أعلى من جدول اليوم.', 'Funded loans with a rate clearly above today’s rate sheet.')} <DemoMark /></p>
        <Loaded from={reviews}>{list => list.length ? <ul className="feed">{list.map(r => <li key={r.fileId}><b>{whole(r.saving, r.currency)}</b><div><a href={`#app-customer-${r.customerId}`}>{r.customer}</a><small>{t(`توفير شهري تقديري. فائدته ${rateText(r.was)} واليوم ${rateText(r.today)}`, `Estimated monthly saving. Pays ${rateText(r.was)}, today ${rateText(r.today)}`)}</small></div></li>)}</ul> : <Empty>{t('ما في فرص حالياً', 'Nothing right now')}</Empty>}</Loaded></section>}
    </div>
    {busyNew && <CustomerForm onClose={() => setNew(false)} onSaved={c => go(`app-customer-${c.id}`)} />}
  </Page>
}

export function CustomerPage({ id }: { id: string }) {
  const { t, tx, date, has, installed } = useApp()
  const api = useMethods()
  const data = useLoad(async () => {
    const [c, plans, files] = await Promise.all([api('customers.get', { id }), api('plans.list', {}), api('files.list', {})])
    return { ...c, plans: plans.filter(p => p.customerId === id), files: files.filter(f => f.customerId === id) }
  }, [id])
  const { busy, act } = useAction()
  const [note, setNote] = useState('')
  const [open, setOpen] = useState<'edit' | 'visit' | null>(null)
  const [visit, setVisit] = useState<Appointment>()
  const start = (goal: Goal) => act(async () => go(`app-quote-${(await api('plans.create', { customerId: id, goal })).id}`))
  const saved = () => { setOpen(null); setVisit(undefined); void data.reload() }
  return <Loaded from={data}>{({ customer: c, plans, files, visits }) => <Page title={c.name} sub={<StateBadge map={STAGE} k={c.stage} />} actions={<>
    <Button onClick={() => setOpen('edit')}>{t('تعديل', 'Edit')}</Button><Button onClick={() => setOpen('visit')}>{t('موعد جديد', 'New meeting')}</Button>
    <Button kind="main" disabled={busy} onClick={() => start('purchase')}><Icon name="plus" />{t('مقارنة شراء', 'Purchase plan')}</Button><Button kind="main" disabled={busy} onClick={() => start('refinance')}><Icon name="plus" />{t('مقارنة إعادة تمويل', 'Refinance plan')}</Button></>}>
    <div className="split">
      <section className="panel"><h2>{t('المقارنات والملفات', 'Plans and files')}</h2>{plans.length + files.length ? <ul className="feed">
        {files.map(f => <li key={f.id}><b>{f.number}</b><div><a href={`#app-order-${f.id}`}>{t('ملف القرض', 'Loan file')}</a><small>{whole(f.loan, f.currency)} · {t('التوقيع', 'Closing')} {date(f.closing)}</small></div><Badge tone={f.stage === 'funded' ? 'good' : 'info'}>{tx(FILE[f.stage])}</Badge></li>)}
        {plans.map(p => <li key={p.id}><b>{p.number}</b><div><a href={`#app-quote-${p.id}`}>{tx(GOAL[p.goal])}</a><small>{t(`${p.options} خيارات`, `${p.options} options`)} · {date(p.createdAt)}</small></div><StateBadge map={PLAN} k={p.state} /></li>)}</ul> : <Empty>{t('اعمل أول مقارنة: شراء أو إعادة تمويل.', 'Start the first plan: a purchase or a refinance.')}</Empty>}</section>
      <section className="panel"><h2>{t('بيانات التواصل', 'Contact')}</h2><dl className="facts"><dt>{t('الهاتف', 'Phone')}</dt><dd dir="ltr">{c.phone || '–'}</dd><dt>{t('الإيميل', 'Email')}</dt><dd dir="ltr">{c.email || '–'}</dd><dt>{t('العنوان', 'Address')}</dt><dd>{c.address || '–'}</dd><dt>{t('المصدر', 'Source')}</dt><dd>{tx(SOURCE[c.source]) || c.source}</dd></dl>
        {c.phone && installed && <a className="btn plain" target="_blank" rel="noreferrer" href={waLink(c.phone, '')}>{t('افتح واتساب', 'Open WhatsApp')}</a>}</section>
      <section className="panel"><h2>{t('المواعيد', 'Meetings')}</h2>{visits.length ? <ul className="feed">{visits.map(v => <li key={v.id}><b dir="ltr">{v.start.slice(11)}</b><div><button type="button" className="textbtn" onClick={() => { setVisit(v); setOpen('visit') }}>{tx(VISIT[v.kind])}</button><small>{date(v.start.slice(0, 10))}</small></div><StateBadge map={VISIT_STATE} k={v.status} /></li>)}</ul> : <Empty>{t('لسا ما في مواعيد', 'No meetings yet')}</Empty>}</section>
      <section className="panel"><h2>{t('ملاحظات', 'Notes')}</h2>
        <form className="row" onSubmit={e => { e.preventDefault(); void act(async () => { await api('customers.note', { id, text: note }); setNote(''); await data.reload() }) }}><input aria-label={t('ملاحظة جديدة', 'New note')} placeholder={t('اكتب ملاحظة', 'Write a note')} value={note} onChange={e => setNote(e.target.value)} required /><Button type="submit" disabled={busy}>{t('ضيف', 'Add')}</Button></form>
        <ul className="feed">{c.notes.map((n, i) => <li key={i}><div>{n.text}<small>{n.by} · {date(n.at)}</small></div></li>)}</ul></section>
    </div>
    {open === 'edit' && <CustomerForm value={c} onClose={() => setOpen(null)} onSaved={saved} />}
    {open === 'visit' && has('sales') && <VisitForm value={visit} customerId={id} onClose={() => { setOpen(null); setVisit(undefined) }} onSaved={saved} />}
  </Page>}</Loaded>
}

export function Plans() {
  const { t, tx, date } = useApp()
  const api = useMethods()
  const list = useLoad(() => api('plans.list', {}), [])
  const [f, setF] = useState('all')
  return <Page title={t('مقارنات القروض', 'Loan plans')} sub={t('لمقارنة جديدة، افتح صفحة الزبون.', 'Open a customer to start a new plan.')} actions={<Button kind="main" onClick={() => go('app-customers')}>{t('اختار زبون', 'Choose a customer')}</Button>}>
    <div className="filters"><div className="chips">{['all', 'draft', 'sent', 'viewed', 'approved', 'declined', 'expired'].map(s => <button key={s} type="button" aria-pressed={f === s} onClick={() => setF(s)}>{s === 'all' ? t('الكل', 'All') : tx(PLAN[s][0])}</button>)}</div></div>
    <Loaded from={list}>{all => <Rows rows={all.filter(p => f === 'all' || p.state === f)} open={p => `app-quote-${p.id}`} head={[t('الرقم', 'Number'), t('الزبون', 'Customer'), t('الهدف', 'Goal'), t('القرض', 'Loan'), t('الدفع الشهري', 'Monthly'), t('مشاهدات', 'Views'), t('التاريخ', 'Date'), t('الحالة', 'Status')]}
      cells={p => [p.number, p.customer, tx(GOAL[p.goal]), whole(p.loan, p.currency), whole(p.monthly, p.currency), p.views, date(p.createdAt), <StateBadge map={PLAN} k={p.state} />]} empty={<Empty>{t('ما في مقارنات بهالحالة', 'No plans with this status')}</Empty>} />}</Loaded></Page>
}
