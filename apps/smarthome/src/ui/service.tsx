import { randomId, type Out } from '@sys/core'
import { Badge, Button, Empty, Icon, Loaded, Modal, NumField, Page, Pick, TextField, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import type { SmartMethods } from '../system'
import { DeviceArt } from './art'
import { today, useCatalog } from './line'
import { Clock } from './project'

export const TICKET = { open: [{ ar: 'جديد', en: 'New' }, 'warn'], scheduled: [{ ar: 'إله موعد', en: 'Scheduled' }, 'info'], done: [{ ar: 'خلص', en: 'Done' }, 'good'] } as const
type Ticket = Out<SmartMethods['tickets.list']>[number]
export function ServicePage() {
  const { t, tx } = useApp()
  const api = useApi<SmartMethods>()
  const list = useLoad(() => api('tickets.list', {}), [])
  const [f, setF] = useState<'live' | 'done'>('live')
  return <Page title={t('الصيانة', 'Service')} sub={t('طلبات الزبائن بعد التركيب.', 'Customer requests after installation.')}><div className="filters"><div className="chips">{([['live', t('مفتوحة', 'Open')], ['done', t('خلصت', 'Done')]] as const).map(([id, l]) => <button key={id} type="button" aria-pressed={f === id} onClick={() => setF(id)}>{l}</button>)}</div></div>
    <Loaded from={list}>{all => { const shown = all.filter(x => (x.status === 'done') === (f === 'done')); return shown.length ? <div className="split">{shown.map(x => <TicketCard key={x.id} x={x} reload={list.reload} />)}</div> : <Empty>{t('ما في طلبات هون.', 'Nothing here.')}</Empty> }}</Loaded>
    </Page>
}
function TicketCard({ x, reload }: { x: Ticket; reload(): Promise<void> }) {
  const { t, tx, has, date } = useApp()
  const api = useApi<SmartMethods>()
  const { busy, act } = useAction()
  const team = useLoad(() => api('team.list', {}), [])
  const [text, setText] = useState('')
  const [visit, setVisit] = useState<{ userId: string; day: string; time: string } | null>(null)
  const save = (p: Partial<Pick2>) => act(async () => { await api('tickets.save', { id: x.id, status: x.status, userId: x.userId, visitId: x.visitId, ...p }); await reload() }, t('انحفظ', 'Saved'))
  const people = (team.data ?? []).filter(u => u.active).map(u => ({ id: u.id, label: u.name }))
  return <section className="panel"><div className="row between"><h2>{x.number} <Badge tone={TICKET[x.status][1]}>{tx(TICKET[x.status][0])}</Badge></h2><Badge tone={x.covered ? 'good' : 'mute'}>{x.covered ? t('ضمن الكفالة أو الباقة', 'Covered') : t('برا الكفالة', 'Not covered')}</Badge></div>
    <p><b>{x.customer}</b> · <a href={`#app-order-${x.orderId}`}>{x.order}</a></p><p className="muted">{x.address}{x.phone && <> · <span dir="ltr">{x.phone}</span></>}</p>{x.device && <p>{x.device.room}: {tx(x.device.name)} <small dir="ltr">{x.device.model} {x.device.serial}</small></p>}
    <ul className="chat">{x.messages.map((m, i) => <li key={i} className={m.from}>{m.text}<small>{m.by} · {date(m.at)}</small></li>)}</ul>
    <form className="row" onSubmit={e => { e.preventDefault(); void act(async () => { await api('tickets.reply', { id: x.id, text }); setText(''); await reload() }) }}><input aria-label={t('رد', 'Reply')} placeholder={t('رد بيشوفه الزبون', 'A reply the customer sees')} value={text} onChange={e => setText(e.target.value)} required /><Button type="submit" disabled={busy}>{t('رد', 'Reply')}</Button></form>
    <Pick label={t('المسؤول', 'Assigned to')} value={x.userId ?? ''} onChange={id => save({ userId: id || null })} items={[{ id: '', label: t('بلا شخص', 'Nobody yet') }, ...people]} />
    <div className="row end">{x.status !== 'done' && has('sales') && !x.visitId && <Button small onClick={() => setVisit({ userId: x.userId ?? '', day: today(), time: '10:00' })}>{t('حدد موعد', 'Schedule a visit')}</Button>}<Button small kind={x.status === 'done' ? 'plain' : 'main'} disabled={busy} onClick={() => save({ status: x.status === 'done' ? 'open' : 'done' })}>{x.status === 'done' ? t('افتحه من جديد', 'Open again') : t('خلصنا الطلب', 'Mark done')}</Button></div>
    {visit && <Modal title={t('موعد صيانة', 'Service visit')} onClose={() => setVisit(null)}><form onSubmit={e => { e.preventDefault(); void act(async () => { const v = await api('visits.save', { customerId: x.customerId, userId: visit.userId || null, kind: 'visit', start: `${visit.day}T${visit.time}`, mins: 60, status: 'confirmed', note: `${x.number}: ${x.messages[0].text}`.slice(0, 500) }); await api('tickets.save', { id: x.id, status: 'scheduled', userId: visit.userId || null, visitId: v.id }); setVisit(null); await reload() }, t('انحجز الموعد', 'Visit booked')) }}><div className="grid2"><Pick label={t('الفني', 'Technician')} value={visit.userId} onChange={userId => setVisit({ ...visit, userId })} items={[{ id: '', label: t('بلا شخص', 'Nobody yet') }, ...people]} /><TextField label={t('اليوم', 'Day')} type="date" min={today()} value={visit.day} onChange={day => setVisit({ ...visit, day })} required /><TextField label={t('الساعة', 'Time')} type="time" value={visit.time} onChange={time => setVisit({ ...visit, time })} required /></div><footer className="row end"><Button onClick={() => setVisit(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('احجز', 'Book')}</Button></footer></form></Modal>}
  </section>
}
type Pick2 = { status: Ticket['status']; userId: string | null; visitId: string | null }

/** A technician's own list across all projects, with the clock. */
export function MyWorkPage() {
  const { t, tx, date, has } = useApp()
  const api = useApi<SmartMethods>()
  const list = useLoad(() => api('tasks.mine', {}), [])
  const { busy, act } = useAction()
  return <Page title={t('شغل اليوم', 'My work')} sub={has('sales.all') ? t('كل المهام الموزعة على الفريق.', 'Every task given to the team.') : t('المهام اللي عليك، الأقرب أول.', 'Tasks assigned to you, soonest first.')}><Clock onChanged={list.reload} />
    <Loaded from={list}>{all => all.length ? <ul className="tasks panel">{all.map(x => <li key={x.id}><input type="checkbox" aria-label={`${t('خلصت', 'Done')}: ${tx(x.title)}`} checked={false} disabled={busy} onChange={() => act(async () => { await api('tasks.done', { id: x.id, done: true }); await list.reload() }, t('يعطيك العافية', 'Well done'))} /><div>{tx(x.title)}<small>{[x.customer, x.address, x.due && date(x.due)].filter(Boolean).join(' · ')}</small></div>{x.due && x.due < today() && <Badge tone="bad">{t('متأخرة', 'Late')}</Badge>}<a href={`#app-order-${x.orderId}`}>{x.number}</a></li>)}</ul> : <Empty>{t('ما عليك مهام مفتوحة.', 'No open tasks for you.')}</Empty>}</Loaded></Page>
}

export function StockPage() {
  const { t, tx, date } = useApp()
  const api = useApi<SmartMethods>()
  const cat = useCatalog()
  const data = useLoad(() => api('stock.list', {}), [])
  const { busy, act } = useAction()
  const [f, set] = useState<{ itemId: string; place: string; dir: 'in' | 'out'; qty: number; orderId: string; note: string } | null>(null)
  const id = useState(randomId)[0]
  return <Page title={t('المستودع', 'Stock')} sub={t('شو عنا بالمستودع وبسيارات الفنيين.', 'What is in the warehouse and in the vans.')} actions={<Button kind="main" disabled={!cat.data?.items.length} onClick={() => set({ itemId: cat.data!.items[0].id, place: data.data?.stock[0]?.place ?? '', dir: 'in', qty: 1, orderId: '', note: '' })}><Icon name="plus" />{t('حركة', 'Movement')}</Button>}>
    <Loaded from={data}>{d => <>{[...new Set(d.stock.map(s => s.place))].map(place => <section key={place} className="panel"><h2>{place}</h2><ul className="itemlist">{d.stock.filter(s => s.place === place).map(s => <li key={s.id}><DeviceArt look={s.look} color={cat.data?.trades.find(x => x.id === cat.data!.items.find(i => i.id === s.itemId)?.tradeId)?.color ?? '#6a7d7b'} /><div><b>{tx(s.name)}</b><small dir="ltr">{s.model}</small></div>{s.qty < s.min && <Badge tone="bad">{t('ناقص', 'Low')}</Badge>}<span className="figures"><b>{s.qty}</b><small>{t('الحد الأدنى', 'Minimum')} {s.min}</small></span><Button small onClick={() => set({ itemId: s.itemId, place, dir: 'out', qty: 1, orderId: '', note: '' })}>{t('طالع', 'Take out')}</Button><MinButton value={s.min} onSave={min => act(async () => { await api('stock.min', { id: s.id, min }); await data.reload() })} /></li>)}</ul></section>)}
      {!d.stock.length && <Empty>{t('سجّل أول حركة لتبدأ.', 'Record the first movement to start.')}</Empty>}
      {d.moves.length > 0 && <section className="panel"><h2>{t('آخر الحركات', 'Latest movements')}</h2><ul className="feed">{d.moves.map(m => <li key={m.id}><b dir="ltr">{m.change > 0 ? '+' : ''}{m.change}</b><div>{tx(m.name)}<small>{[m.place, m.order, m.note, m.by, date(m.at)].filter(Boolean).join(' · ')}</small></div></li>)}</ul></section>}
      {f && cat.data && <Modal title={t('حركة مستودع', 'Stock movement')} onClose={() => set(null)}><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('stock.move', { itemId: f.itemId, place: f.place, change: f.dir === 'in' ? f.qty : -f.qty, orderId: f.orderId || null, note: f.note }); set(null); await data.reload() }, t('انحفظ', 'Saved')) }}><div className="grid2"><Pick label={t('الجهاز', 'Item')} value={f.itemId} onChange={itemId => set({ ...f, itemId })} items={cat.data.items.map(i => ({ id: i.id, label: `${tx(i.name)} · ${i.sku}` }))} /><Pick label={t('الحركة', 'Direction')} value={f.dir} onChange={dir => set({ ...f, dir })} items={[{ id: 'in', label: t('داخل', 'In') }, { id: 'out', label: t('طالع', 'Out') }]} /><TextField label={t('المكان', 'Place')} list={id} value={f.place} onChange={place => set({ ...f, place })} required /><datalist id={id}>{[...new Set(d.stock.map(s => s.place))].map(p => <option key={p} value={p} />)}</datalist><NumField label={t('العدد', 'Quantity')} value={f.qty} onChange={n => set({ ...f, qty: Math.max(1, Math.round(n)) })} /><Pick label={t('لأي مشروع؟', 'For a project?')} value={f.orderId} onChange={orderId => set({ ...f, orderId })} items={[{ id: '', label: t('بلا مشروع', 'No project') }, ...d.orders.map(o => ({ id: o.id, label: o.number }))]} /><TextField label={t('ملاحظة', 'Note')} value={f.note} onChange={note => set({ ...f, note })} /></div><footer className="row end"><Button onClick={() => set(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>}</>}</Loaded>
  </Page>
}
function MinButton({ value, onSave }: { value: number; onSave(n: number): Promise<unknown> }) {
  const { t } = useApp()
  const [n, set] = useState<number | null>(null)
  return <><Button small kind="quiet" onClick={() => set(value)}>{t('الحد', 'Minimum')}</Button>{n !== null && <Modal title={t('الحد الأدنى', 'Minimum')} onClose={() => set(null)}><form onSubmit={async e => { e.preventDefault(); if (await onSave(n)) set(null) }}><NumField label={t('نبّهنا لما يصير أقل من', 'Warn when fewer than')} value={n} onChange={x => set(Math.max(0, Math.round(x)))} /><footer className="row end"><Button type="submit" kind="main">{t('حفظ', 'Save')}</Button></footer></form></Modal>}</>
}
