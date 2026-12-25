import { dayOf } from '@sys/core'
import { Area, Badge, Button, Loaded, Page, TextField, go, useAction, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import { DOC_STATES, FILE_STAGES, type FileDoc, type FileStage } from '../system/model'
import { rateText, useMethods, useSpan, whole } from './shared'
import { DOC, FILE, GOAL } from './words'

export function Files() {
  const { t, tx, date } = useApp()
  const api = useMethods()
  const list = useLoad(() => api('files.list', {}), [])
  const today = dayOf(new Date())
  return <Page title={t('ملفات القروض', 'Loan files')} sub={t('كل ملف بيفتح لما الزبون يختار خيار من مقارنته.', 'A file opens when a customer chooses an option from their plan.')}>
    <Loaded from={list}>{all => <div className="board">{FILE_STAGES.map(s => { const here = all.filter(f => f.stage === s); return <section key={s}><h2>{tx(FILE[s])} <span>{here.length}</span></h2>
      {here.map(f => <a key={f.id} href={`#app-order-${f.id}`} className={s !== 'funded' && f.closing < today ? 'late' : ''}><b>{f.customer}</b><span>{f.number} · {whole(f.loan, f.currency)}</span>{s !== 'funded' && <><small>{t('التوقيع', 'Closing')} {date(f.closing)}</small><small>{t(`أوراق ${f.accepted}/${f.docs}`, `Documents ${f.accepted}/${f.docs}`)}</small>{f.fix > 0 && <Badge tone="bad">{t('بدها تصحيح', 'Needs a fix')}</Badge>}</>}</a>)}</section> })}</div>}</Loaded></Page>
}

export function FilePage({ id }: { id: string }) {
  const { t, tx, date, has } = useApp()
  const api = useMethods()
  const span = useSpan()
  const data = useLoad(() => api('files.get', { id }), [id])
  const { busy, act } = useAction()
  const [note, setNote] = useState<string | null>(null)
  const [doc, setDoc] = useState('')
  return <Loaded from={data}>{({ file: f, customer }) => {
    const edit = has('orders'), c = f.scenario.calc, money = (n: number) => whole(n, f.currency), at = FILE_STAGES.indexOf(f.stage)
    const update = (p: { stage?: FileStage; closing?: string; note?: string }) => act(async () => { await api('files.update', { id, stage: f.stage, closing: f.closing, note: f.note, ...p }); await data.reload() }, t('انحفظ', 'Saved'))
    const setState = (d: FileDoc, p: Partial<FileDoc>) => act(async () => { await api('files.doc', { id, docId: d.id, state: d.state, note: d.note, ...p }); await data.reload() })
    const left = f.docs.filter(d => d.state !== 'accepted').length
    return <Page title={f.number} sub={<>{has('sales') ? <a href={`#app-customer-${customer.id}`}>{customer.name}</a> : customer.name} · <span dir="ltr">{customer.phone}</span></>} actions={has('sales') && <Button onClick={() => go(`app-quote-${f.planId}`)}>{t('المقارنة', 'Plan')}</Button>}>
      <ol className="steps">{FILE_STAGES.map((s, i) => <li key={s} className={i < at ? 'done' : i === at ? 'here' : ''}><button type="button" disabled={!edit || busy || i === at} onClick={() => update({ stage: s })}>{tx(FILE[s])}</button></li>)}</ol>
      <div className="builder"><div>
        <section className="panel"><h2>{t('الأوراق', 'Documents')} <Badge tone={left ? 'warn' : 'good'}>{left ? t(`باقي ${left}`, `${left} to go`) : t('كاملة', 'Complete')}</Badge></h2>
          <ul className="docs">{f.docs.map(d => <li key={d.id}><span>{tx(d.name)}</span>{edit ? <select aria-label={t(`حالة ${tx(d.name)}`, `Status of ${tx(d.name)}`)} value={d.state} disabled={busy} onChange={e => setState(d, { state: e.target.value as FileDoc['state'] })}>{DOC_STATES.map(s => <option key={s} value={s}>{tx(DOC[s][0])}</option>)}</select> : <Badge tone={DOC[d.state][1]}>{tx(DOC[d.state][0])}</Badge>}
            {d.state === 'fix' && (edit ? <input aria-label={t('شو لازم يتصحح؟ الزبون بيشوفها', 'What needs fixing? The customer sees this')} placeholder={t('شو لازم يتصحح؟ الزبون بيشوفها', 'What needs fixing? The customer sees this')} defaultValue={d.note} maxLength={200} onBlur={e => e.target.value !== d.note && setState(d, { note: e.target.value })} /> : <small>{d.note}</small>)}</li>)}</ul>
          {edit && <form className="row" onSubmit={e => { e.preventDefault(); void act(async () => { await api('files.addDoc', { id, name: doc }); setDoc(''); await data.reload() }) }}><input aria-label={t('ورقة إضافية', 'Another document')} placeholder={t('ورقة إضافية', 'Another document')} value={doc} maxLength={100} onChange={e => setDoc(e.target.value)} required /><Button type="submit" disabled={busy}>{t('ضيف', 'Add')}</Button></form>}
          <p className="muted">{t('بهالنسخة منسجّل حالة الأوراق بس. رفع الملفات نفسها لسا مو موصول لأنه بدّه تخزين آمن.', 'This version tracks document status only. Uploading the files themselves is not connected yet, because it needs secure storage.')}</p></section>
        <section className="panel"><h2>{t('القرض المختار', 'The chosen loan')}</h2><dl className="facts"><dt>{t('الخيار', 'Option')}</dt><dd>{tx(c.title)}</dd><dt>{t('الهدف', 'Goal')}</dt><dd>{tx(GOAL[f.goal])}</dd><dt>{t('العقار', 'Property')}</dt><dd>{[f.property, money(f.price)].filter(Boolean).join(' · ')}</dd><dt>{t('القرض', 'Loan')}</dt><dd>{money(c.loan)}</dd><dt>{t('الفائدة', 'Rate')}</dt><dd>{rateText(c.ratePct)}</dd><dt>{t('المدة', 'Term')}</dt><dd>{span(c.months)}</dd><dt>{t('الدفع الشهري للسكن', 'Monthly housing payment')}</dt><dd>{money(c.housing)}</dd><dt>{t('المطلوب يوم التوقيع', 'Needed at closing')}</dt><dd>{money(c.cashToClose)}</dd>{has('costs') && <><dt>{t('دخل الشركة', 'Company income')}</dt><dd>{money(c.margin)}</dd></>}</dl></section>
      </div><aside className="panel sticky"><h2>{t('المتابعة', 'Tracking')}</h2>
        {edit ? <><TextField label={t('موعد التوقيع المتوقع', 'Expected closing date')} type="date" value={f.closing} onChange={closing => closing && update({ closing })} /><Area label={t('ملاحظات داخلية', 'Internal notes')} value={note ?? f.note} onChange={setNote} />{note !== null && note !== f.note && <Button disabled={busy} onClick={() => update({ note })}>{t('احفظ الملاحظة', 'Save note')}</Button>}</> : <><p>{t('التوقيع', 'Closing')} {date(f.closing)}</p>{f.note && <p>{f.note}</p>}</>}
        <h2>{t('السجل', 'History')}</h2><ul className="feed">{f.history.map((h, i) => <li key={i}><div>{tx(FILE[h.stage])}<small>{h.by} · {date(h.at)}</small></div></li>)}</ul></aside></div></Page>
  }}</Loaded>
}
