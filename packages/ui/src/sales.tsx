import { STAGES, VISIT_KINDS, VISIT_STATUS, dayOf, addDays, randomId, versionTotals, type Appointment, type Calc, type Customer, type Discount, type Line, type LineStatus, type Quote, type Stage, type Totals } from '@sys/core'
import { useEffect, useState, type ReactNode } from 'react'
import { Area, Badge, Button, CopyLink, Empty, Icon, Loaded, Modal, NumField, NumberBox, Page, Pick, Rows, TextField, go, linkTo, useAction, useApi, useApp, useLoad } from './kit'
import { LINE, ORDER, QUOTE, SOURCE, STAGE, UNIT_OF, VISIT, VISIT_STATE } from './labels'

export const StateBadge = ({ map, k }: { map: Record<string, [{ ar: string; en: string }, any]>; k: string }) => { const { tx } = useApp(); return <Badge tone={map[k][1]}>{tx(map[k][0])}</Badge> }
export const waLink = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`

// ---------- today ----------
export function Today() {
  const { t, me, has, money, date } = useApp()
  const api = useApi()
  const today = dayOf(new Date())
  const visits = useLoad(() => api('visits.list', { from: today, to: dayOf(addDays(new Date(), 7)) }), [])
  const quotes = useLoad(() => has('sales') ? api('quotes.list', {}) : Promise.resolve([]), [])
  const orders = useLoad(() => api('orders.list', {}), [])
  const waiting = (quotes.data ?? []).filter(q => q.state === 'sent' || q.state === 'viewed')
  const late = (orders.data ?? []).filter(o => o.stage !== 'installed')
  return <Page title={t(`أهلين ${me.user!.name}`, `Hello ${me.user!.name}`)} sub={date(today)} actions={has('sales') && <Button kind="main" onClick={() => go('app-customers-new')}><Icon name="plus" />{t('زبون جديد', 'New customer')}</Button>}>
    <div className="split">
      <section className="panel"><h2>{t('المواعيد الجاية', 'Coming visits')}</h2><Loaded from={visits}>{list => {
        const open = list.filter(v => v.status !== 'cancelled' && v.status !== 'done')
        return open.length ? <ul className="feed">{open.map(v => <li key={v.id}>
          <b dir="ltr">{v.start.slice(11)}</b><div>{has('sales') ? <a href={`#app-customer-${v.customerId}`}>{v.customer}</a> : v.customer}<small>{[v.start.slice(0, 10) === today ? t('اليوم', 'Today') : date(v.start.slice(0, 10)), v.address, v.note].filter(Boolean).join(' · ')}</small></div>
          <StateBadge map={VISIT_STATE} k={v.status} /></li>)}</ul> : <Empty>{t('ما في مواعيد بالأسبوع الجاي', 'No visits in the next week')}</Empty>
      }}</Loaded></section>
      {has('sales') && <section className="panel"><h2>{t('عروض ناطرة جواب', 'Quotes waiting for an answer')}</h2><Loaded from={quotes}>{() => waiting.length ? <ul className="feed">{waiting.map(q => <li key={q.id}>
        <b>{money(q.total, q.currency)}</b><div><a href={`#app-quote-${q.id}`}>{q.customer}</a><small>{q.number} · {t('لغاية', 'until')} {date(q.validUntil)}</small></div>
        {q.waiting ? <Badge tone="bad">{t('سأل سؤال', 'Asked a question')}</Badge> : <StateBadge map={QUOTE} k={q.state} />}</li>)}</ul> : <Empty>{t('كل العروض انحسمت', 'Every quote has an answer')}</Empty>}</Loaded></section>}
      <section className="panel"><h2>{t('طلبات شغّالة', 'Orders in progress')}</h2><Loaded from={orders}>{() => late.length ? <ul className="feed">{late.map(o => <li key={o.id}>
        <b>{o.number}</b><div><a href={`#app-order-${o.id}`}>{o.customer}</a><small>{t('التسليم', 'Due')} {date(o.due)}</small></div>
        <Badge tone={o.due < today ? 'bad' : 'info'}>{o.due < today ? t('متأخر', 'Late') : t(ORDER[o.stage].ar, ORDER[o.stage].en)}</Badge></li>)}</ul> : <Empty>{t('ما في طلبات مفتوحة', 'No open orders')}</Empty>}</Loaded></section>
    </div>
  </Page>
}

// ---------- customers ----------
export function CustomerForm({ value, onSaved, onClose }: { value?: Customer; onSaved(c: Customer): void; onClose(): void }) {
  const { t, tx, has } = useApp()
  const api = useApi()
  const { busy, act } = useAction()
  const team = useLoad(() => api('team.list', {}), [])
  const [f, set] = useState({ name: value?.name ?? '', phone: value?.phone ?? '', email: value?.email ?? '', address: value?.address ?? '', source: value?.source ?? 'showroom', stage: value?.stage ?? ('lead' as Stage), ownerId: value?.ownerId ?? '' })
  const up = (p: Partial<typeof f>) => set({ ...f, ...p })
  return <Modal title={value ? t('تعديل الزبون', 'Edit customer') : t('زبون جديد', 'New customer')} onClose={onClose}>
    <form onSubmit={e => { e.preventDefault(); void act(async () => onSaved(await api('customers.save', { ...f, id: value?.id, ownerId: f.ownerId || undefined })), t('انحفظ', 'Saved')) }}>
      <div className="grid2">
        <TextField label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} required autoFocus />
        <TextField label={t('الهاتف', 'Phone')} type="tel" dir="ltr" value={f.phone} onChange={phone => up({ phone })} />
        <TextField label={t('الإيميل', 'Email')} type="email" dir="ltr" value={f.email} onChange={email => up({ email })} />
        <TextField label={t('العنوان', 'Address')} value={f.address} onChange={address => up({ address })} />
        <Pick label={t('كيف وصلنا', 'Source')} value={f.source} onChange={source => up({ source })} items={Object.entries(SOURCE).map(([id, l]) => ({ id, label: tx(l) }))} />
        <Pick label={t('المرحلة', 'Stage')} value={f.stage} onChange={stage => up({ stage })} items={STAGES.map(id => ({ id, label: tx(STAGE[id][0]) }))} />
        {has('sales.all') && <Pick label={t('المسؤول', 'Salesperson')} value={f.ownerId} onChange={ownerId => up({ ownerId })} items={[{ id: '', label: t('بلا مسؤول', 'Nobody yet') }, ...(team.data ?? []).filter(u => u.active && u.role !== 'workshop').map(u => ({ id: u.id, label: u.name }))]} />}
      </div>
      <footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer>
    </form>
  </Modal>
}

export function Customers({ start }: { start?: string }) {
  const { t, tx, date } = useApp()
  const api = useApi()
  const list = useLoad(() => api('customers.list', {}), [])
  const [q, setQ] = useState('')
  const [stage, setStage] = useState<Stage | 'all'>('all')
  return <Page title={t('الزبائن', 'Customers')} actions={<Button kind="main" onClick={() => go('app-customers-new')}><Icon name="plus" />{t('زبون جديد', 'New customer')}</Button>}>
    <div className="filters"><input type="search" aria-label={t('بحث', 'Search')} placeholder={t('دوّر بالاسم أو الهاتف', 'Search name or phone')} value={q} onChange={e => setQ(e.target.value)} />
      <div className="chips">{(['all', ...STAGES] as const).map(s => <button key={s} type="button" aria-pressed={stage === s} onClick={() => setStage(s)}>{s === 'all' ? t('الكل', 'All') : tx(STAGE[s][0])}</button>)}</div></div>
    <Loaded from={list}>{all => <Rows rows={all.filter(c => (stage === 'all' || c.stage === stage) && `${c.name} ${c.phone}`.toLowerCase().includes(q.toLowerCase()))}
      head={[t('الاسم', 'Name'), t('الهاتف', 'Phone'), t('المصدر', 'Source'), t('من تاريخ', 'Since'), t('المرحلة', 'Stage')]} open={c => `app-customer-${c.id}`}
      cells={c => [c.name, <span dir="ltr">{c.phone}</span>, tx(SOURCE[c.source]) || c.source, date(c.createdAt), <StateBadge map={STAGE} k={c.stage} />]}
      empty={<Empty>{t('ما في زبائن بهالبحث', 'No customers match')}</Empty>} />}</Loaded>
    {start === 'new' && <CustomerForm onClose={() => go('app-customers')} onSaved={c => go(`app-customer-${c.id}`)} />}
  </Page>
}

export function CustomerPage({ id }: { id: string }) {
  const { t, tx, date, money } = useApp()
  const api = useApi()
  const data = useLoad(() => api('customers.get', { id }), [id])
  const { busy, act } = useAction()
  const [note, setNote] = useState('')
  const [open, setOpen] = useState<'edit' | 'visit' | null>(null)
  return <Loaded from={data}>{({ customer: c, quotes, orders, visits }) => <Page title={c.name} sub={<StateBadge map={STAGE} k={c.stage} />} actions={<>
    <Button onClick={() => setOpen('edit')}>{t('تعديل', 'Edit')}</Button><Button onClick={() => setOpen('visit')}>{t('موعد جديد', 'New visit')}</Button>
    <Button kind="main" disabled={busy} onClick={() => act(async () => go(`app-quote-${(await api('quotes.create', { customerId: id })).id}`))}><Icon name="plus" />{t('عرض سعر', 'New quote')}</Button></>}>
    <div className="split">
      <section className="panel"><h2>{t('بيانات التواصل', 'Contact')}</h2><dl className="facts">
        <dt>{t('الهاتف', 'Phone')}</dt><dd dir="ltr">{c.phone || '–'}</dd><dt>{t('الإيميل', 'Email')}</dt><dd dir="ltr">{c.email || '–'}</dd><dt>{t('العنوان', 'Address')}</dt><dd>{c.address || '–'}</dd><dt>{t('المصدر', 'Source')}</dt><dd>{tx(SOURCE[c.source]) || c.source}</dd></dl>
        {c.phone && <a className="btn plain" target="_blank" rel="noreferrer" href={waLink(c.phone, '')}>{t('افتح واتساب', 'Open WhatsApp')}</a>}</section>
      <section className="panel"><h2>{t('العروض', 'Quotes')}</h2>{quotes.length ? <ul className="feed">{quotes.map(q => <li key={q.id}><b>{money(q.total, q.currency)}</b><div><a href={`#app-quote-${q.id}`}>{q.number}</a><small>{date(q.createdAt)}</small></div><StateBadge map={QUOTE} k={q.state} /></li>)}</ul> : <Empty>{t('لسا ما في عروض', 'No quotes yet')}</Empty>}</section>
      <section className="panel"><h2>{t('المواعيد والطلبات', 'Visits and orders')}</h2>{visits.length + orders.length ? <ul className="feed">
        {orders.map(o => <li key={o.id}><b>{o.number}</b><div><a href={`#app-order-${o.id}`}>{tx(ORDER[o.stage])}</a><small>{t('التسليم', 'Due')} {date(o.due)}</small></div></li>)}
        {visits.map(v => <li key={v.id}><b dir="ltr">{v.start.slice(11)}</b><div>{tx(VISIT[v.kind])}<small>{date(v.start.slice(0, 10))}</small></div><StateBadge map={VISIT_STATE} k={v.status} /></li>)}</ul> : <Empty>{t('لسا ما في شي', 'Nothing yet')}</Empty>}</section>
      <section className="panel"><h2>{t('ملاحظات', 'Notes')}</h2>
        <form className="row" onSubmit={e => { e.preventDefault(); void act(async () => { await api('customers.note', { id, text: note }); setNote(''); await data.reload() }) }}><input aria-label={t('ملاحظة جديدة', 'New note')} placeholder={t('اكتب ملاحظة', 'Write a note')} value={note} onChange={e => setNote(e.target.value)} required /><Button type="submit" disabled={busy}>{t('ضيف', 'Add')}</Button></form>
        <ul className="feed">{c.notes.map((n, i) => <li key={i}><div>{n.text}<small>{n.by} · {date(n.at)}</small></div></li>)}</ul></section>
    </div>
    {open === 'edit' && <CustomerForm value={c} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); void data.reload() }} />}
    {open === 'visit' && <VisitForm customerId={id} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); void data.reload() }} />}
  </Page>}</Loaded>
}

// ---------- calendar ----------
export function VisitForm({ value, customerId, day, onSaved, onClose }: { value?: Appointment; customerId?: string; day?: string; onSaved(): void; onClose(): void }) {
  const { t, tx, settings, me } = useApp()
  const api = useApi()
  const { busy, act } = useAction()
  const team = useLoad(() => api('team.list', {}), [])
  const people = useLoad(() => api('customers.list', {}), [])
  const [f, set] = useState({
    customerId: value?.customerId ?? customerId ?? '', userId: value ? value.userId ?? '' : me.user!.id, kind: value?.kind ?? ('measure' as Appointment['kind']), status: value?.status ?? ('confirmed' as Appointment['status']),
    date: value?.start.slice(0, 10) ?? day ?? dayOf(addDays(new Date(), 1)), time: value?.start.slice(11) ?? '10:00', mins: value?.mins ?? settings!.visitMins, note: value?.note ?? '',
  })
  const up = (p: Partial<typeof f>) => set({ ...f, ...p })
  return <Modal title={value ? t('تعديل الموعد', 'Edit visit') : t('موعد جديد', 'New visit')} onClose={onClose}>
    <form onSubmit={e => { e.preventDefault(); const { date, time, userId, ...r } = f; void act(async () => { await api('visits.save', { ...r, id: value?.id, userId: userId || null, start: `${date}T${time}` }); onSaved() }, t('انحفظ', 'Saved')) }}>
      <div className="grid2">
        <Pick label={t('الزبون', 'Customer')} value={f.customerId} onChange={customerId => up({ customerId })} items={[{ id: '', label: t('اختار', 'Choose') }, ...(people.data ?? []).map(c => ({ id: c.id, label: c.name }))]} />
        <Pick label={t('الموظف', 'Team member')} value={f.userId} onChange={userId => up({ userId })} items={[{ id: '', label: t('لسا ما تحدد', 'Not assigned') }, ...(team.data ?? []).filter(u => u.active).map(u => ({ id: u.id, label: u.name }))]} />
        <Pick label={t('النوع', 'Type')} value={f.kind} onChange={kind => up({ kind })} items={VISIT_KINDS.map(id => ({ id, label: tx(VISIT[id]) }))} />
        <Pick label={t('الحالة', 'Status')} value={f.status} onChange={status => up({ status })} items={VISIT_STATUS.map(id => ({ id, label: tx(VISIT_STATE[id][0]) }))} />
        <TextField label={t('اليوم', 'Day')} type="date" value={f.date} onChange={date => up({ date })} required />
        <TextField label={t('الساعة', 'Time')} type="time" value={f.time} onChange={time => up({ time })} required />
        <NumField label={t('المدة', 'Length')} suffix={t('دقيقة', 'min')} value={f.mins} onChange={mins => up({ mins })} />
        <Area label={t('ملاحظة', 'Note')} value={f.note} onChange={note => up({ note })} rows={2} />
      </div>
      <footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy || !f.customerId}>{t('حفظ', 'Save')}</Button></footer>
    </form>
  </Modal>
}
export function Calendar() {
  const { t, tx, lang, has } = useApp()
  const api = useApi()
  const [week, setWeek] = useState(0)
  const [edit, setEdit] = useState<{ value?: Appointment; day?: string } | null>(null)
  const first = addDays(new Date(), week * 7)
  const days = Array.from({ length: 7 }, (_, i) => addDays(first, i))
  const list = useLoad(() => api('visits.list', { from: dayOf(days[0]), to: dayOf(days[6]) }), [week])
  const team = useLoad(() => api('team.list', {}), [])
  const fmt = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { weekday: 'long', day: 'numeric', month: 'short' })
  return <Page title={t('المواعيد', 'Calendar')} actions={<>
    <Button onClick={() => setWeek(week - 1)}>{t('قبل', 'Earlier')}</Button>{week !== 0 && <Button onClick={() => setWeek(0)}>{t('اليوم', 'Today')}</Button>}<Button onClick={() => setWeek(week + 1)}>{t('بعد', 'Later')}</Button>
    {has('sales') && <Button kind="main" onClick={() => setEdit({})}><Icon name="plus" />{t('موعد', 'Visit')}</Button>}</>}>
    <Loaded from={list}>{all => <div className="week">{days.map(d => {
      const day = dayOf(d)
      return <section key={day} className={day === dayOf(new Date()) ? 'now' : ''}><h2>{fmt.format(d)}</h2>
        {all.filter(v => v.start.startsWith(day)).map(v => <button key={v.id} type="button" className={`visit ${v.status}`} disabled={!has('sales')} onClick={() => setEdit({ value: v })}>
          <b dir="ltr">{v.start.slice(11)}</b> {tx(VISIT[v.kind])}<span>{v.customer}</span><small>{team.data?.find(u => u.id === v.userId)?.name ?? t('بدو موظف', 'Needs a person')} · {tx(VISIT_STATE[v.status][0])}</small></button>)}
        {has('sales') && <button type="button" className="addvisit" aria-label={`${t('موعد جديد', 'New visit')} ${fmt.format(d)}`} onClick={() => setEdit({ day })}><Icon name="plus" /></button>}
      </section>
    })}</div>}</Loaded>
    {edit && <VisitForm {...edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void list.reload() }} />}
  </Page>
}

// ---------- quotes ----------
export function Quotes() {
  const { t, tx, money, date } = useApp()
  const api = useApi()
  const list = useLoad(() => api('quotes.list', {}), [])
  const [f, setF] = useState('all')
  return <Page title={t('عروض السعر', 'Quotes')} sub={t('لعرض جديد، افتح صفحة الزبون.', 'Open a customer to start a new quote.')} actions={<Button kind="main" onClick={() => go('app-customers')}>{t('اختار زبون', 'Choose a customer')}</Button>}>
    <div className="filters"><div className="chips">{['all', 'draft', 'sent', 'viewed', 'approved', 'declined', 'expired'].map(s => <button key={s} type="button" aria-pressed={f === s} onClick={() => setF(s)}>{s === 'all' ? t('الكل', 'All') : tx(QUOTE[s as 'draft'][0])}</button>)}</div></div>
    <Loaded from={list}>{all => <Rows rows={all.filter(q => f === 'all' || q.state === f)} head={[t('الرقم', 'Number'), t('الزبون', 'Customer'), t('التاريخ', 'Date'), t('المجموع', 'Total'), t('الحالة', 'Status')]} open={q => `app-quote-${q.id}`}
      cells={q => [q.number, q.customer, date(q.createdAt), money(q.total, q.currency), <StateBadge map={QUOTE} k={q.state} />]} empty={<Empty>{t('ما في عروض بهالحالة', 'No quotes with this status')}</Empty>} />}</Loaded>
  </Page>
}

export function TotalsBox({ totals: x, currency, taxName, taxPct, inclusive, children }: { totals: Totals; currency: string; taxName: string; taxPct: number; inclusive: boolean; children?: ReactNode }) {
  const { t, money } = useApp()
  return <dl className="totals">
    <dt>{t('المجموع قبل الخصم', 'Subtotal')}</dt><dd>{money(x.subtotal, currency)}</dd>
    {x.discount > 0 && <><dt>{t('خصم', 'Discount')}</dt><dd>{money(-x.discount, currency)}</dd></>}
    {taxPct > 0 && <><dt>{taxName} {taxPct}%{inclusive && ` (${t('ضمن السعر', 'included')})`}</dt><dd>{money(x.tax, currency)}</dd></>}
    <dt className="big">{t('المجموع', 'Total')}</dt><dd className="big">{money(x.total, currency)}</dd>{children}
  </dl>
}
const Breakdown = ({ calc, currency }: { calc: Calc; currency: string }) => {
  const { t, tx, money, has } = useApp()
  return <table className="mini"><thead><tr><th>{t('الحساب', 'How it adds up')}</th><th>{t('الكمية', 'Qty')}</th><th>{t('السعر', 'Amount')}</th>{has('costs') && <th>{t('الكلفة', 'Cost')}</th>}</tr></thead>
    <tbody>{calc.breakdown.map((r, i) => <tr key={i}><td>{tx(r.label)}</td><td>{r.qty} {tx(UNIT_OF[r.unit])}</td><td>{money(r.amount, currency)}</td>{has('costs') && <td>{money(r.cost, currency)}</td>}</tr>)}</tbody></table>
}

/** A line as the browser edits it: the server adds the price. */
export type LineDraft = Omit<Line, 'calc'>
type Draft = LineDraft
export function LineModal({ line, currency, rooms, onSave, onClose }: { line: Draft; currency: string; rooms: string[]; onSave(l: Draft): Promise<unknown>; onClose(): void }) {
  const { t, tx, ui, money, say } = useApp()
  const api = useApi()
  const [f, set] = useState(line)
  const [calc, setCalc] = useState<{ ok?: Calc; error?: unknown }>({})
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    api('quotes.price', { input: f.input }).then(ok => { if (live) setCalc({ ok }) }, error => { if (live) setCalc({ error }) })
    return () => { live = false }
  }, [f.input]) // eslint-disable-line
  const c = calc.ok
  return <Modal wide title={t('بند العرض', 'Quote line')} onClose={onClose}>
    <div className="editor">
      <div>
        <div className="grid2">
          <Field2 label={t('الغرفة', 'Room')} list={rooms} value={f.room} onChange={room => set({ ...f, room })} />
          <NumField label={t('العدد', 'Quantity')} value={f.qty} onChange={qty => set({ ...f, qty: Math.max(1, Math.round(qty)) })} />
        </div>
        <ui.LineEditor value={f.input} onChange={input => set(x => ({ ...x, input }))} />
        <div className="grid2">
          <Pick label={t('حالة البند', 'Line status')} value={f.status} onChange={(status: LineStatus) => set({ ...f, status })} items={(Object.keys(LINE) as LineStatus[]).map(id => ({ id, label: tx(LINE[id]) }))} />
          <TextField label={t('ملاحظة للورشة', 'Note for the workshop')} value={f.note} onChange={note => set({ ...f, note })} />
        </div>
      </div>
      <aside>
        <ui.LinePicture input={f.input} />
        <p className="price">{c ? money(c.unitPrice * f.qty, currency) : '…'}</p>
        {calc.error !== undefined && <p className="problem">{say(calc.error)}</p>}
        {c?.problems.map((p, i) => <p key={i} className="problem">{tx(p)}</p>)}
        {c && c.breakdown.length > 0 && <Breakdown calc={c} currency={currency} />}
      </aside>
    </div>
    <footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button kind="main" disabled={busy || !c} onClick={async () => { setBusy(true); await onSave(f); setBusy(false) }}>{t('احفظ البند', 'Save line')}</Button></footer>
  </Modal>
}
function Field2({ label, list, value, onChange }: { label: string; list: string[]; value: string; onChange(v: string): void }) {
  return <div className="field"><label htmlFor="line-room">{label}</label><input id="line-room" list="line-rooms" value={value} onChange={e => onChange(e.target.value)} /><datalist id="line-rooms">{list.map(r => <option key={r} value={r} />)}</datalist></div>
}

export function QuotePage({ id }: { id: string }) {
  const { t, tx, ui, money, date, has, me, lang, call, installed } = useApp()
  const api = useApi()
  const data = useLoad(() => api('quotes.get', { id }), [id])
  const { busy, act } = useAction()
  const [edit, setEdit] = useState<Draft | null>(null)
  const [shown, setShown] = useState<number | null>(null)
  const [approve, setApprove] = useState<{ by: string; picked: string[] } | null>(null)
  const [reply, setReply] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  return <Loaded from={data}>{({ quote, customer, state, orderId }) => {
    const last = quote.versions.at(-1)!
    const v = quote.versions.find(x => x.n === shown) ?? last
    const editable = v === last && v.status !== 'approved' && has('sales')
    const cur = v.rules.currency
    const totals = versionTotals(v)
    const toDraft = ({ calc: _, ...l }: Line): Draft => l
    const put = (quote: Quote) => { setShown(null); data.set({ quote, customer, orderId, state }); void data.reload() }
    const save = (lines: Draft[], extra: { discount?: Discount; note?: string; reprice?: boolean } = {}) =>
      act(async () => put(await api('quotes.save', { id, n: last.n, lines, note: extra.note ?? last.note, discount: extra.discount ?? last.discount, reprice: extra.reprice ?? false })))
    const lines = last.lines.map(toDraft)
    const rooms = [...new Set(v.lines.map(l => l.room))]
    const link = linkTo(`q-${quote.token}`)
    const message = lang === 'ar' ? `أهلين ${customer.name}، هاد عرض السعر ${quote.number} من ${tx(me.company!.name)}: ${link}` : `Hi ${customer.name}, here is your quote ${quote.number} from ${tx(me.company!.name)}: ${link}`
    return <Page title={<>{quote.number} <StateBadge map={QUOTE} k={v === last ? state : v.status} /></>} sub={<a href={`#app-customer-${customer.id}`}>{customer.name}</a>} actions={<>
      {orderId && <Button kind="main" onClick={() => go(`app-order-${orderId}`)}>{t('افتح الطلب', 'Open order')}</Button>}
      {last.status !== 'draft' && <>{installed && <CopyLink hash={`q-${quote.token}`} label={t('انسخ رابط الزبون', 'Copy customer link')} />}<Button onClick={() => go(`q-${quote.token}`)}>{t('شوفه متل الزبون', 'View as customer')}</Button></>}
      <Button onClick={() => go(`print-quote-${id}`)}>{installed ? t('طباعة أو PDF', 'Print or PDF') : t('نسخة الطباعة', 'Print view')}</Button>
      {last.status === 'draft' && <Button kind="main" disabled={busy} onClick={() => act(async () => put(await api('quotes.send', { id })), installed ? t('صار العرض جاهز، ابعت الرابط للزبون', 'Quote is live. Share the link') : t('صار العرض جاهز، شوفه متل الزبون', 'Quote is live. View it as the customer'))}>{t('جهّز رابط الزبون', 'Publish to customer')}</Button>}
    </>}>
      {quote.versions.length > 1 && <div className="chips versions">{quote.versions.map(x => <button key={x.n} type="button" aria-pressed={x === v} onClick={() => setShown(x.n)}>{t('نسخة', 'Version')} {x.n} · {tx(QUOTE[x.status][0])}</button>)}</div>}
      {last.status === 'sent' && <div className="notice"><p>{last.viewedAt ? t(`الزبون فتح العرض ${last.views} مرات، أول مرة ${date(last.viewedAt)}.`, `Opened ${last.views} times, first on ${date(last.viewedAt)}.`) : t('الزبون لسا ما فتح العرض.', 'The customer has not opened it yet.')} {t('أي تعديل هلأ بيعمل نسخة جديدة.', 'Any change now starts a new version.')}</p>
        <div className="row">{installed && customer.phone && <a className="btn plain small" target="_blank" rel="noreferrer" href={waLink(customer.phone, message)}>{t('ابعته واتساب', 'Send on WhatsApp')}</a>}<Button small onClick={() => setApprove({ by: customer.name, picked: [] })}>{t('الزبون وافق شفهي', 'Agreed in person')}</Button></div></div>}
      {last.status === 'declined' && <div className="notice"><p>{t('سبب الرفض:', 'Reason:')} {last.reason || t('ما ذكر سبب', 'none given')}</p></div>}
      <div className="builder">
        <div>
          {ui.panels?.quote && <ui.panels.quote quote={quote} editable={editable} onChanged={() => { setShown(null); void data.reload() }} />}
          {rooms.map(room => <section key={room} className="panel"><h2>{room || t('بلا غرفة', 'No room')}</h2>
            {v.lines.filter(l => l.room === room).map(l => <article key={l.id} className={`line ${l.status}`}>
              <ui.LinePicture input={l.input} />
              <div><h3>{tx(l.calc.title)}{l.qty > 1 && ` × ${l.qty}`} {l.status !== 'included' && <Badge tone="mute">{tx(LINE[l.status])}</Badge>}</h3>
                <p>{l.calc.specs.filter(s => !s.staff).slice(0, 4).map(s => tx(s.value)).join(' · ')}</p>{l.note && <p><i>{l.note}</i></p>}
                {l.calc.problems.map((p, i) => <p key={i} className="problem">{tx(p)}</p>)}
                {open === l.id && <Breakdown calc={l.calc} currency={cur} />}
                <div className="row"><Button small kind="quiet" aria-expanded={open === l.id} onClick={() => setOpen(open === l.id ? null : l.id)}>{t('الحسبة', 'Price details')}</Button>
                  {editable && <><Button small kind="quiet" onClick={() => setEdit(toDraft(l))}>{t('تعديل', 'Edit')}</Button>
                    <Button small kind="quiet" disabled={busy} onClick={() => save(lines.flatMap(x => x.id === l.id ? [x, { ...x, id: randomId() }] : [x]))}>{t('نسخ', 'Duplicate')}</Button>
                    <Button small kind="danger" disabled={busy} onClick={() => save(lines.filter(x => x.id !== l.id))}>{t('حذف', 'Remove')}</Button></>}</div>
              </div><strong>{money(l.calc.unitPrice * l.qty, cur)}</strong></article>)}
          </section>)}
          {!v.lines.length && <Empty>{t('ضيف أول شباك وبيطلع السعر فوراً.', 'Add the first window and the price shows right away.')}</Empty>}
          {editable && <Button kind="main" className="full" onClick={() => act(async () => setEdit({ id: randomId(), room: rooms.at(-1) ?? '', qty: 1, status: 'included', note: '', input: await ui.newInput(call, { customerId: customer.id, lines: last.lines }) }))}><Icon name="plus" />{t('ضيف بند', 'Add a line')}</Button>}
          <section className="panel"><h2>{t('المحادثة مع الزبون', 'Messages with the customer')}</h2>
            {quote.messages.length ? <ul className="chat">{quote.messages.map((m, i) => <li key={i} className={m.from}>{m.text}<small>{m.by} · {date(m.at)}</small></li>)}</ul> : <p className="muted">{t('أسئلة الزبون من صفحة العرض بتوصل لهون.', 'Questions asked on the quote page arrive here.')}</p>}
            {last.status !== 'draft' && <form className="row" onSubmit={e => { e.preventDefault(); void act(async () => { put(await api('quotes.reply', { id, text: reply })); setReply('') }) }}><input aria-label={t('رد', 'Reply')} placeholder={t('اكتب ردك', 'Write a reply')} value={reply} onChange={e => setReply(e.target.value)} required /><Button type="submit" disabled={busy}>{t('رد', 'Reply')}</Button></form>}</section>
        </div>
        <aside className="panel sticky"><h2>{t('الملخص', 'Summary')}</h2>
          <TotalsBox totals={totals} currency={cur} taxName={tx(v.rules.taxName)} taxPct={v.rules.taxPct} inclusive={v.rules.taxInclusive}>
            <dt>{t('الدفعة الأولى', 'Deposit')} {v.rules.depositPct}%</dt><dd>{money(totals.deposit, cur)}</dd>
            {has('costs') && <><dt>{t('الكلفة', 'Cost')}</dt><dd>{money(totals.cost, cur)}</dd><dt>{t('الربح', 'Margin')}</dt><dd>{money(totals.margin, cur)} ({totals.marginPct.toFixed(0)}%)</dd></>}
          </TotalsBox>
          {v.lines.some(l => l.status === 'optional') && v.status !== 'approved' && <p className="muted">{t('البنود الاختيارية مو محسوبة لحد ما يختارها الزبون.', 'Optional lines count once the customer picks them.')}</p>}
          {editable && <SummaryForm key={`${last.n}-${last.status}`} discount={last.discount} note={last.note} currency={cur} max={me.user!.maxDiscountPct} busy={busy} onSave={x => save(lines, x)} />}
          {editable && v.lines.length > 0 && <Button className="full" disabled={busy} onClick={() => save(lines, { reprice: true })}>{t('حدّث على أسعار اليوم', 'Update to today’s prices')}</Button>}
          <Button className="full" disabled={busy} onClick={() => act(async () => go(`app-quote-${(await api('quotes.create', { customerId: customer.id, copyOf: id })).id}`))}>{t('عرض جديد من هاد', 'Copy to a new quote')}</Button>
        </aside>
      </div>
      {edit && <LineModal line={edit} currency={cur} rooms={rooms.filter(Boolean)} onClose={() => setEdit(null)} onSave={async l => { if (await save(lines.some(x => x.id === l.id) ? lines.map(x => (x.id === l.id ? l : x)) : [...lines, l])) setEdit(null) }} />}
      {approve && <Modal title={t('موافقة الزبون', 'Customer approval')} onClose={() => setApprove(null)}>
        <TextField label={t('اسم الشخص اللي وافق', 'Name of the person who agreed')} value={approve.by} onChange={by => setApprove({ ...approve, by })} />
        {last.lines.filter(l => l.status === 'optional').map(l => <label key={l.id} className="check"><input type="checkbox" checked={approve.picked.includes(l.id)} onChange={e => setApprove({ ...approve, picked: e.target.checked ? [...approve.picked, l.id] : approve.picked.filter(p => p !== l.id) })} /><span>{tx(l.calc.title)} · {money(l.calc.unitPrice * l.qty, cur)}</span></label>)}
        <footer className="row end"><Button onClick={() => setApprove(null)}>{t('إلغاء', 'Cancel')}</Button><Button kind="main" disabled={busy || !approve.by.trim()} onClick={() => act(async () => go(`app-order-${(await api('quotes.approve', { id, ...approve })).orderId}`))}>{t('سجّل الموافقة وافتح طلب', 'Record approval and open order')}</Button></footer>
      </Modal>}
    </Page>
  }}</Loaded>
}
function SummaryForm({ discount, note, currency, max, busy, onSave }: { discount: Discount; note: string; currency: string; max: number; busy: boolean; onSave(x: { discount: Discount; note: string }): unknown }) {
  const { t } = useApp()
  const digits = 10 ** (new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2)
  const [kind, setKind] = useState(discount.kind)
  const [value, setValue] = useState(discount.kind === 'pct' ? discount.value : discount.value / digits)
  const [text, setText] = useState(note)
  return <form onSubmit={e => { e.preventDefault(); onSave({ note: text, discount: { kind, value: kind === 'pct' ? value : Math.round(value * digits) } }) }}>
    <div className="field"><label htmlFor="discount">{t(`الخصم (حدّك ${max}%)`, `Discount (your limit is ${max}%)`)}</label><div className="row"><NumberBox id="discount" value={value} onChange={n => setValue(n ?? 0)} />
      <select aria-label={t('نوع الخصم', 'Discount type')} value={kind} onChange={e => setKind(e.target.value as Discount['kind'])}><option value="pct">%</option><option value="amount">{currency}</option></select></div></div>
    <Area label={t('ملاحظة للزبون', 'Note to the customer')} value={text} onChange={setText} rows={2} />
    <Button type="submit" className="full" disabled={busy}>{t('طبّق الخصم والملاحظة', 'Apply discount and note')}</Button>
  </form>
}
