import { randomId, type Order, type Out } from '@sys/core'
import { Area, Badge, Bars, Button, Check, Empty, Icon, LineModal, Loaded, Modal, NumField, Pick, SupplierOrders, TextField, TextPair, useAction, useApi, useApp, useLoad, type LineDraft } from '@sys/ui'
import { useState } from 'react'
import type { SmartMethods } from '../system'
import { PHASE, PHASES, type Phase } from '../system/catalog'
import type { LineInput } from '../system/input'
import type { Task } from '../system/records'
import { DeviceArt } from './art'
import { newInput, today, useCatalog, usePhases } from './line'

export type Project = Out<SmartMethods['project.get']>
type Change = Project['changes'][number]
type Tab = 'tasks' | 'changes' | 'devices' | 'buy' | 'money'
export const STEP = { paid: [{ ar: 'اندفعت', en: 'Paid' }, 'good'], due: [{ ar: 'مستحقة', en: 'Due now' }, 'warn'], later: [{ ar: 'بعدين', en: 'Later' }, 'mute'] } as const
export const CHANGE = { draft: [{ ar: 'مسودة', en: 'Draft' }, 'mute'], sent: [{ ar: 'ناطر الزبون', en: 'Waiting for customer' }, 'warn'], approved: [{ ar: 'موافق عليه', en: 'Approved' }, 'good'], declined: [{ ar: 'مرفوض', en: 'Declined' }, 'bad'] } as const

/** Everything after the customer signs: tasks and time, changes, installed equipment, supplier orders and money. */
export function ProjectPanel({ order, onChanged }: { order: Order; onChanged(): void }) {
  const { t, has } = useApp()
  const api = useApi<SmartMethods>()
  const data = useLoad(() => api('project.get', { id: order.id }), [order])
  const [tab, setTab] = useState<Tab>('tasks')
  const reload = async () => { await data.reload() }
  const both = async () => { onChanged(); await data.reload() }
  return <Loaded from={data}>{p => {
    const waiting = p.changes.filter(c => c.status === 'sent').length
    const tabs: [Tab, string, boolean][] = [['tasks', t('المهام والوقت', 'Tasks and time'), true], ['changes', `${t('التعديلات', 'Changes')}${waiting ? ` (${waiting})` : ''}`, has('sales')], ['devices', t('الأجهزة المركّبة', 'Installed equipment'), true], ['buy', t('المشتريات', 'Purchasing'), has('orders')], ['money', t('الدفعات والربح', 'Payments and profit'), has('sales')]]
    return <><div className="chips ptabs" role="tablist">{tabs.filter(x => x[2]).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div>
      {tab === 'tasks' && <><Tasks order={order} p={p} reload={reload} /><TimePanel order={order} p={p} reload={reload} /></>}
      {tab === 'changes' && <Changes order={order} p={p} reload={reload} both={both} />}
      {tab === 'devices' && <Devices order={order} p={p} reload={reload} />}
      {tab === 'buy' && <Buying id={order.id} order={order} />}
      {tab === 'money' && <Money order={order} p={p} />}</>
  }}</Loaded>
}
function Buying({ id, order }: { id: string; order: Order }) {
  const api = useApi<SmartMethods>()
  const data = useLoad(() => api('orders.get', { id }), [order])
  return <Loaded from={data}>{d => <SupplierOrders orderId={id} purchases={d.purchases} onChanged={data.reload} />}</Loaded>
}

type TaskForm = Pick<Task, 'title' | 'phase' | 'room' | 'hours' | 'userId' | 'due' | 'note'> & { id?: string }
function Tasks({ order, p, reload }: { order: Order; p: Project; reload(): Promise<void> }) {
  const { t, tx, has, date } = useApp()
  const api = useApi<SmartMethods>()
  const { busy, act } = useAction()
  const team = useLoad(() => api('team.list', {}), [])
  const phases = usePhases()
  const [f, set] = useState<TaskForm | null>(null)
  const edit = has('orders')
  const name = (id: string | null) => team.data?.find(u => u.id === id)?.name
  return <section className="panel"><div className="row between"><h2>{t('المهام', 'Tasks')} {p.progress !== null && <Badge tone={p.progress === 100 ? 'good' : 'info'}>{p.progress}%</Badge>}</h2>{edit && <div className="row"><Button small disabled={busy} onClick={() => act(async () => { await api('tasks.plan', { orderId: order.id }); await reload() })}>{t('جهّز المهام من العرض', 'Plan tasks from the quote')}</Button><Button small onClick={() => set({ title: { ar: '', en: '' }, phase: 'install', room: '', hours: 1, userId: null, due: '', note: '' })}><Icon name="plus" />{t('مهمة', 'Task')}</Button></div>}</div>
    {p.progress !== null && <div className="progress"><b style={{ width: `${p.progress}%` }} /></div>}
    {p.tasks.length ? <ul className="tasks">{p.tasks.map(x => <li key={x.id} className={x.done ? 'done' : ''}><input type="checkbox" aria-label={`${t('خلصت', 'Done')}: ${tx(x.title)}`} checked={x.done} disabled={!edit || busy} onChange={e => act(async () => { await api('tasks.done', { id: x.id, done: e.target.checked }); await reload() })} />
      <div>{tx(x.title)}<small>{[`${x.hours} ${t('ساعة', 'h')}`, x.done ? `${x.doneBy} · ${date(x.doneAt)}` : name(x.userId) ?? t('بلا شخص', 'Nobody yet'), !x.done && x.due && date(x.due), x.note].filter(Boolean).join(' · ')}</small></div>{!x.done && x.due && x.due < today() && <Badge tone="bad">{t('متأخرة', 'Late')}</Badge>}{edit && <Button small kind="quiet" onClick={() => set({ id: x.id, title: x.title, phase: x.phase, room: x.room, hours: x.hours, userId: x.userId, due: x.due, note: x.note })}>{t('تعديل', 'Edit')}</Button>}</li>)}</ul>
      : <Empty>{t('لسا ما في مهام. فيك تجهّزها من ساعات العرض بكبسة.', 'No tasks yet. Plan them from the hours in the quote.')}</Empty>}
    {f && <Modal title={t('مهمة', 'Task')} onClose={() => set(null)}><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('tasks.save', { ...f, orderId: order.id }); set(null); await reload() }, t('انحفظ', 'Saved')) }}><div className="grid2"><TextPair label={t('المهمة', 'Task')} value={f.title} onChange={title => set({ ...f, title })} /><Pick label={t('نوع العمل', 'Kind of work')} value={f.phase} onChange={(phase: Phase) => set({ ...f, phase })} items={phases} /><TextField label={t('الغرفة', 'Room')} value={f.room} onChange={room => set({ ...f, room })} /><NumField label={t('الساعات', 'Hours')} value={f.hours} onChange={hours => set({ ...f, hours })} />
      <Pick label={t('الموظف', 'Team member')} value={f.userId ?? ''} onChange={id => set({ ...f, userId: id || null })} items={[{ id: '', label: t('بلا شخص', 'Nobody yet') }, ...(team.data ?? []).filter(u => u.active).map(u => ({ id: u.id, label: u.name }))]} /><TextField label={t('لازم تخلص', 'Due')} type="date" value={f.due} onChange={due => set({ ...f, due })} /><Area label={t('ملاحظة', 'Note')} rows={2} value={f.note} onChange={note => set({ ...f, note })} /></div>
      <footer className="row end">{f.id && <Button kind="danger" disabled={busy} onClick={() => act(async () => { await api('tasks.remove', { id: f.id! }); set(null); await reload() })}>{t('حذف', 'Remove')}</Button>}<Button onClick={() => set(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>}
  </section>
}

const hm = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
/** The signed-in person's clock. It runs on one project at a time. */
export function Clock({ orderId, onChanged }: { orderId?: string; onChanged(): unknown }) {
  const { t, tx } = useApp()
  const api = useApi<SmartMethods>()
  const { busy, act } = useAction()
  const phases = usePhases()
  const now = useLoad(() => api('time.now', {}), [])
  const [phase, setPhase] = useState<Phase>('install')
  const [note, setNote] = useState('')
  const run = (fn: () => Promise<unknown>) => act(async () => { await fn(); setNote(''); await now.reload(); await onChanged() })
  if (!now.data && !orderId) return null
  return <div className={`clock ${now.data ? 'on' : ''}`}>{now.data ? <><div><b>{t('العداد شغّال', 'Clock running')}</b><small>{t('من', 'Since')} <span dir="ltr">{hm(now.data.started)}</span> · {tx(PHASE[now.data.phase])} · <a href={`#app-order-${now.data.orderId}`}>{now.data.number}</a></small></div><input aria-label={t('شو عملت؟', 'What did you do?')} placeholder={t('شو عملت؟', 'What did you do?')} value={note} onChange={e => setNote(e.target.value)} /><Button kind="main" disabled={busy} onClick={() => run(() => api('time.stop', { note }))}>{t('وقّف العداد', 'Stop the clock')}</Button></>
    : <><select aria-label={t('نوع العمل', 'Kind of work')} value={phase} onChange={e => setPhase(e.target.value as Phase)}>{phases.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select><Button kind="main" disabled={busy} onClick={() => run(() => api('time.start', { orderId: orderId!, phase }))}>{t('ابدأ الشغل', 'Start work')}</Button></>}</div>
}
const minutesText = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
function TimePanel({ order, p, reload }: { order: Order; p: Project; reload(): Promise<void> }) {
  const { t, tx, has, date, me } = useApp()
  const api = useApi<SmartMethods>()
  const { busy, act } = useAction()
  const phases = usePhases()
  const [f, set] = useState<{ phase: Phase; day: string; hours: number; note: string } | null>(null)
  return <section className="panel"><div className="row between"><h2>{t('الوقت', 'Time')}</h2>{has('orders') && <Button small onClick={() => set({ phase: 'install', day: today(), hours: 1, note: '' })}>{t('سجّل وقت سابق', 'Add past time')}</Button>}</div>
    {has('orders') && <Clock orderId={order.id} onChanged={reload} />}
    <table className="mini"><thead><tr><th>{t('نوع العمل', 'Kind of work')}</th><th>{t('انباع', 'Sold')}</th><th>{t('انصرف', 'Spent')}</th><th>{t('الباقي', 'Left')}</th></tr></thead><tbody>{PHASES.map(k => { const left = Math.round((p.sold[k] - p.spent[k]) * 10) / 10; return <tr key={k}><td>{tx(PHASE[k])}</td><td>{Math.round(p.sold[k] * 10) / 10}</td><td>{Math.round(p.spent[k] * 10) / 10}</td><td className={left < 0 ? 'over' : ''} dir="ltr">{left}</td></tr> })}</tbody></table>
    {p.time.length > 0 && <details><summary>{t('سجل الوقت', 'Time log')} ({p.time.length})</summary><ul className="feed">{p.time.map(x => <li key={x.id}><b dir="ltr">{x.started ? '…' : minutesText(x.mins)}</b><div>{x.name}، {tx(PHASE[x.phase])}<small>{[date(x.day), x.note].filter(Boolean).join(' · ')}</small></div>{!x.started && has('orders') && (x.userId === me.user!.id || has('sales.all')) && <Button small kind="danger" disabled={busy} onClick={() => act(async () => { await api('time.remove', { id: x.id }); await reload() })}>{t('حذف', 'Remove')}</Button>}</li>)}</ul></details>}
    {f && <Modal title={t('سجّل وقت سابق', 'Add past time')} onClose={() => set(null)}><form onSubmit={e => { e.preventDefault(); const { hours, ...r } = f; void act(async () => { await api('time.add', { ...r, orderId: order.id, mins: Math.round(hours * 60) }); set(null); await reload() }, t('انحفظ', 'Saved')) }}><div className="grid2"><Pick label={t('نوع العمل', 'Kind of work')} value={f.phase} onChange={(phase: Phase) => set({ ...f, phase })} items={phases} /><TextField label={t('اليوم', 'Day')} type="date" max={today()} value={f.day} onChange={day => set({ ...f, day })} required /><NumField label={t('الساعات', 'Hours')} value={f.hours} onChange={hours => set({ ...f, hours })} /><Area label={t('شو عملت؟', 'What did you do?')} rows={2} value={f.note} onChange={note => set({ ...f, note })} /></div><footer className="row end"><Button onClick={() => set(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy || f.hours <= 0}>{t('حفظ', 'Save')}</Button></footer></form></Modal>}
  </section>
}

function Changes({ order, p, reload, both }: { order: Order; p: Project; reload(): Promise<void>; both(): Promise<void> }) {
  const { t, tx, money } = useApp()
  const api = useApi<SmartMethods>()
  const { busy, act } = useAction()
  const [f, set] = useState<{ name: string; options: string[] } | null>(null)
  const closed = order.stage === 'installed'
  return <section className="panel"><div className="row between"><h2>{t('تعديلات بعد التوقيع', 'Changes after signing')}</h2>{!closed && <Button small onClick={() => set({ name: '', options: [] })}><Icon name="plus" />{t('تعديل جديد', 'New change')}</Button>}</div>
    {p.changes.length ? p.changes.map(c => <ChangeCard key={c.id} c={c} order={order} reload={reload} both={both} />) : <Empty>{t('العرض الموقّع ما بيتعدل. أي زيادة أو تبديل بينعمل هون وبيوقّع عليه الزبون.', 'A signed quote never changes. Additions and swaps go here, and the customer signs them.')}</Empty>}
    {f && <Modal title={t('تعديل جديد', 'New change')} onClose={() => set(null)}><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('changes.create', { orderId: order.id, ...f }); set(null); await reload() }) }}><TextField label={t('شو التعديل؟', 'What is changing?')} value={f.name} onChange={name => set({ ...f, name })} required />
      {p.options.length > 0 && <fieldset><legend>{t('خيارات تركها الزبون بالعرض', 'Options the customer left out of the quote')}</legend>{p.options.map(o => <Check key={o.id} label={`${o.room ? `${o.room}: ` : ''}${tx(o.title)}${o.qty > 1 ? ` × ${o.qty}` : ''} · ${money(o.price * o.qty, order.currency)}`} value={f.options.includes(o.id)} onChange={on => set({ ...f, options: on ? [...f.options, o.id] : f.options.filter(x => x !== o.id) })} />)}</fieldset>}
      <footer className="row end"><Button onClick={() => set(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('افتح التعديل', 'Open change')}</Button></footer></form></Modal>}
  </section>
}
export const signed = (n: number, money: (n: number, c?: string) => string, cur: string) => <span dir="ltr">{n > 0 ? '+' : ''}{money(n, cur)}</span>
function ChangeCard({ c, order, reload, both }: { c: Change; order: Order; reload(): Promise<void>; both(): Promise<void> }) {
  const { t, tx, money, ui, call, has } = useApp()
  const api = useApi<SmartMethods>()
  const { busy, act } = useAction()
  const cur = order.currency
  const draft = c.status === 'draft'
  const [line, setLine] = useState<LineDraft | null>(null)
  const [head, setHead] = useState<{ name: string; note: string; feePct: number } | null>(null)
  const [by, setBy] = useState<string | null>(null)
  const [back, setBack] = useState('')
  const lines = c.lines.map(({ calc: _, ...l }) => l as LineDraft)
  const save = (x: { lines?: LineDraft[]; returns?: { lineId: string; qty: number }[]; name?: string; note?: string; feePct?: number }) => act(async () => {
    await api('changes.save', { id: c.id, name: x.name ?? c.name, note: x.note ?? c.note, feePct: x.feePct ?? c.feePct, lines: (x.lines ?? lines) as (LineDraft & { input: LineInput })[], returns: x.returns ?? c.returns.map(({ lineId, qty }) => ({ lineId, qty })) })
    await reload()
  })
  const returns = c.returns.map(({ lineId, qty }) => ({ lineId, qty }))
  const can = order.lines.filter(l => l.status === 'included' && !returns.some(r => r.lineId === l.id))
  return <article className="change"><div className="row between"><h3>{c.number} · {c.name} <Badge tone={CHANGE[c.status][1]}>{tx(CHANGE[c.status][0])}</Badge></h3><strong>{signed(c.delta, money, cur)}</strong></div>
    {c.note && <p className="muted">{c.note}</p>}
    <ul className="feed">{c.lines.map(l => <li key={l.id}><b className="plus">+</b><div>{l.room && <><bdi>{l.room}</bdi>: </>}<bdi>{tx(l.calc.title)}</bdi>{l.qty > 1 && ` × ${l.qty}`}{l.calc.problems.map((x, i) => <small key={i} className="problem">{tx(x)}</small>)}</div><span>{money(l.calc.unitPrice * l.qty, cur)}</span>{draft && <><Button small kind="quiet" onClick={() => setLine(lines.find(x => x.id === l.id)!)}>{t('تعديل', 'Edit')}</Button><Button small kind="danger" disabled={busy} onClick={() => save({ lines: lines.filter(x => x.id !== l.id) })}>{t('حذف', 'Remove')}</Button></>}</li>)}
      {c.returned.map(r => <li key={r.lineId}><b className="minus">−</b><div>{r.room && <><bdi>{r.room}</bdi>: </>}<bdi>{tx(r.title)}</bdi><small>{t('بيرجع وبينحسب للزبون', 'Goes back, credited to the customer')}</small></div>{draft ? <input type="number" className="short" min="1" max={order.lines.find(l => l.id === r.lineId)?.qty ?? r.qty} aria-label={t('العدد', 'Quantity')} value={r.qty} onChange={e => save({ returns: returns.map(x => (x.lineId === r.lineId ? { ...x, qty: Math.max(1, Math.round(Number(e.target.value))) } : x)) })} /> : <span>× {r.qty}</span>}{draft && <Button small kind="danger" disabled={busy} onClick={() => save({ returns: returns.filter(x => x.lineId !== r.lineId) })}>{t('حذف', 'Remove')}</Button>}</li>)}</ul>
    {c.stale && <p className="problem">{t('المشروع تغيّر من بعد ما انعمل هالتعديل. راجع القطع الراجعة.', 'The project has changed since. Check the returned items.')}</p>}
    {(c.credit > 0 || c.cost !== null) && <p className="muted">{c.credit > 0 && <>{t('رصيد الراجع', 'Credit for returns')} {money(c.credit, cur)}، {t('رسم الإرجاع', 'restocking fee')} {money(c.fee, cur)}. </>}{has('costs') && c.cost !== null && <>{t('فرق الكلفة', 'Cost change')} {signed(c.cost, money, cur)}.</>}</p>}
    {draft && <div className="row"><Button small onClick={() => act(async () => setLine({ id: randomId(), room: '', qty: 1, status: 'included', note: '', input: await newInput(call) }))}><Icon name="plus" />{t('زيد بند', 'Add a line')}</Button>{can.length > 0 && <select aria-label={t('قطعة راجعة', 'Item going back')} value={back} onChange={e => { setBack(''); void save({ returns: [...returns, { lineId: e.target.value, qty: 1 }] }) }}><option value="">{t('رجّع بند من المشروع…', 'Take back a project item…')}</option>{can.map(l => <option key={l.id} value={l.id}>{l.room && `${l.room}: `}{tx(l.calc.title)}</option>)}</select>}<Button small onClick={() => setHead({ name: c.name, note: c.note, feePct: c.feePct })}>{t('الاسم ورسم الإرجاع', 'Name and restocking fee')}</Button></div>}
    <div className="row end">{draft && <Button small kind="danger" disabled={busy} onClick={() => act(async () => { await api('changes.remove', { id: c.id }); await reload() })}>{t('احذف التعديل', 'Delete change')}</Button>}{draft && <Button small kind="main" disabled={busy || (!c.lines.length && !c.returns.length)} onClick={() => act(async () => { await api('changes.send', { id: c.id }); await reload() }, t('صار التعديل بصفحة الزبون', 'The change is on the customer’s page'))}>{t('ابعته للزبون', 'Send to customer')}</Button>}
      {c.status === 'sent' && <><Button small disabled={busy} onClick={() => act(async () => { await api('changes.recall', { id: c.id }); await reload() })}>{t('رجّعه مسودة', 'Take back to edit')}</Button><Button small kind="main" onClick={() => setBy('')}>{t('الزبون وافق شفهي', 'Agreed in person')}</Button></>}</div>
    {c.signedBy && <p className="muted">{c.status === 'approved' ? t('وافق', 'Approved by') : t('رفض', 'Declined by')} {c.signedBy}{c.reason && ` · ${c.reason}`}</p>}
    {line && <LineModal line={line} currency={cur} rooms={[...new Set(order.lines.map(l => l.room))].filter(Boolean)} onClose={() => setLine(null)} onSave={async l => { if (await save({ lines: lines.some(x => x.id === l.id) ? lines.map(x => (x.id === l.id ? l : x)) : [...lines, l] })) setLine(null) }} />}
    {head && <Modal title={c.number} onClose={() => setHead(null)}><form onSubmit={async e => { e.preventDefault(); if (await save(head)) setHead(null) }}><TextField label={t('شو التعديل؟', 'What is changing?')} value={head.name} onChange={name => setHead({ ...head, name })} required /><Area label={t('ملاحظة للزبون', 'Note to the customer')} value={head.note} onChange={note => setHead({ ...head, note })} /><NumField label={t('رسم الإرجاع من رصيد القطع الراجعة', 'Restocking fee, from the credit')} suffix="%" value={head.feePct} onChange={feePct => setHead({ ...head, feePct })} /><footer className="row end"><Button onClick={() => setHead(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>}
    {by !== null && <Modal title={t('موافقة الزبون', 'Customer approval')} onClose={() => setBy(null)}><TextField label={t('اسم الشخص اللي وافق', 'Name of the person who agreed')} value={by} onChange={setBy} /><footer className="row end"><Button onClick={() => setBy(null)}>{t('إلغاء', 'Cancel')}</Button><Button kind="main" disabled={busy || !by.trim()} onClick={() => act(async () => { await api('changes.approve', { id: c.id, by }); setBy(null); await both() }, t('دخل التعديل بالمشروع', 'The change is now part of the project'))}>{t('سجّل الموافقة', 'Record approval')}</Button></footer></Modal>}
  </article>
}

type DeviceRow = Project['devices'][number]
function Devices({ order, p, reload }: { order: Order; p: Project; reload(): Promise<void> }) {
  const { t, tx, has, date } = useApp()
  const api = useApi<SmartMethods>()
  const cat = useCatalog()
  const { busy, act } = useAction()
  const [f, set] = useState<DeviceRow | null>(null)
  const [ask, setAsk] = useState<{ deviceId: string | null; text: string } | null>(null)
  const color = (d: DeviceRow) => cat.data?.trades.find(x => x.id === cat.data!.items.find(i => i.id === d.itemId)?.tradeId)?.color ?? '#6a7d7b'
  const done = p.devices.filter(d => d.installedAt).length
  return <section className="panel"><div className="row between"><h2>{t('الأجهزة', 'Equipment')} {p.devices.length > 0 && <Badge tone={done === p.devices.length ? 'good' : 'info'}>{t(`تركّب ${done} من ${p.devices.length}`, `${done} of ${p.devices.length} installed`)}</Badge>}</h2><div className="row">{has('orders') && <Button small disabled={busy} onClick={() => act(async () => { await api('devices.sync', { orderId: order.id }); await reload() })}>{t('جهّز القائمة من المشروع', 'Build list from the project')}</Button>}<Button small onClick={() => setAsk({ deviceId: null, text: '' })}>{t('طلب صيانة', 'Service request')}</Button></div></div>
    {p.plan && <p className="muted">{t('باقة الصيانة', 'Service plan')}: {tx(p.plan.name)}{p.plan.until ? ` · ${t('لغاية', 'until')} ${date(p.plan.until)}` : ` · ${t('بتبدأ من التسليم', 'starts at handover')}`}</p>}
    {p.devices.length ? <ul className="itemlist">{p.devices.map(d => <li key={d.id}><DeviceArt look={d.look} color={color(d)} /><div><b>{tx(d.name)}</b><small>{d.room} · <span dir="ltr">{d.model}</span></small></div><span className="figures"><b dir="ltr">{d.serial || '–'}</b><small>{d.until ? `${t('كفالة لغاية', 'Warranty until')} ${date(d.until)}` : t('لسا ما تركّب', 'Not installed yet')}</small></span>{has('orders') && <Button small onClick={() => set(d)}>{d.installedAt ? t('تعديل', 'Edit') : t('ركّبته', 'Installed it')}</Button>}</li>)}</ul> : <Empty>{t('القائمة بتتجهز من بنود المشروع، ومنحط الرقم التسلسلي عند التركيب.', 'The list comes from the project. Add serial numbers as you install.')}</Empty>}
    {f && <Modal title={tx(f.name)} onClose={() => set(null)}><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('devices.save', { id: f.id, serial: f.serial, room: f.room, note: f.note, installedAt: f.installedAt || today() }); set(null); await reload() }, t('انحفظ', 'Saved')) }}><div className="grid2"><TextField label={t('الرقم التسلسلي', 'Serial number')} dir="ltr" value={f.serial} onChange={serial => set({ ...f, serial })} /><TextField label={t('الغرفة', 'Room')} value={f.room} onChange={room => set({ ...f, room })} /><TextField label={t('تاريخ التركيب', 'Installed on')} type="date" value={f.installedAt || today()} onChange={installedAt => set({ ...f, installedAt })} required /><Area label={t('ملاحظة', 'Note')} rows={2} value={f.note} onChange={note => set({ ...f, note })} /></div><footer className="row end"><Button onClick={() => set(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>}
    {ask && <Modal title={t('طلب صيانة', 'Service request')} onClose={() => setAsk(null)}><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('tickets.create', { orderId: order.id, ...ask }); setAsk(null) }, t('انفتح الطلب', 'Request opened')) }}><Pick label={t('الجهاز', 'Item')} value={ask.deviceId ?? ''} onChange={id => setAsk({ ...ask, deviceId: id || null })} items={[{ id: '', label: t('شي عام', 'Something general') }, ...p.devices.filter(d => d.installedAt).map(d => ({ id: d.id, label: `${d.room}: ${tx(d.name)}` }))]} /><Area label={t('شو المشكلة؟', 'What is wrong?')} value={ask.text} onChange={text => setAsk({ ...ask, text })} /><footer className="row end"><Button onClick={() => setAsk(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy || !ask.text.trim()}>{t('افتح الطلب', 'Open request')}</Button></footer></form></Modal>}
  </section>
}

function Money({ order, p }: { order: Order; p: Project }) {
  const { t, tx, money } = useApp()
  const cat = useCatalog()
  const cur = order.currency
  const x = p.profit
  const [by, setBy] = useState<'rooms' | 'trades' | 'kinds'>('trades')
  const kinds: Record<string, { ar: string; en: string }> = { ...PHASE, equipment: { ar: 'أجهزة', en: 'Equipment' }, extra: { ar: 'إضافات', en: 'Extras' }, plan: { ar: 'باقة صيانة', en: 'Service plan' }, other: { ar: 'بنود حرة', en: 'Free lines' } }
  const label = (k: string) => by === 'rooms' ? k || t('بلا غرفة', 'No room') : by === 'kinds' ? tx(kinds[k]) : tx(cat.data?.trades.find(y => y.id === k)?.name) || (k === 'plan' ? tx(kinds.plan) : t('بلا قسم', 'No system'))
  return <><section className="panel"><h2>{t('جدول الدفعات', 'Payment schedule')}</h2><ul className="feed">{p.steps.map((s, i) => <li key={i}><b>{money(s.amount, cur)}</b><div>{tx(s.name)}</div><Badge tone={STEP[s.state][1]}>{tx(STEP[s.state][0])}</Badge></li>)}</ul></section>
    {x && <section className="panel"><h2>{t('ربح المشروع', 'Project profit')}</h2><div className="kpis"><div><strong>{money(x.net, cur)}</strong><span>{t('البيع قبل الضريبة', 'Sales before tax')}</span></div><div><strong>{money(x.cost, cur)}</strong><span>{t('الكلفة المخططة', 'Planned cost')}</span></div><div><strong>{money(x.margin, cur)}</strong><span>{t('الربح المخطط', 'Planned profit')} {x.net > 0 && `${Math.round((x.margin / x.net) * 100)}%`}</span></div><div><strong className={x.spentLabour > x.plannedLabour ? 'over' : ''}>{money(x.spentLabour, cur)}</strong><span>{t(`كلفة العمل الفعلية من ${money(x.plannedLabour, cur)}`, `Labour spent, of ${money(x.plannedLabour, cur)}`)}</span></div></div>
      <div className="chips">{([['trades', t('حسب القسم', 'By system')], ['rooms', t('حسب الغرفة', 'By room')], ['kinds', t('حسب النوع', 'By kind')]] as const).map(([id, l]) => <button key={id} type="button" aria-pressed={by === id} onClick={() => setBy(id)}>{l}</button>)}</div>
      <table className="mini"><thead><tr><th /><th>{t('البيع', 'Sales')}</th><th>{t('الكلفة', 'Cost')}</th><th>{t('الربح', 'Profit')}</th></tr></thead><tbody>{x[by].map(g => <tr key={g.key}><td>{label(g.key)}</td><td>{money(g.price, cur)}</td><td>{money(g.cost, cur)}</td><td>{money(g.price - g.cost, cur)}</td></tr>)}</tbody></table>
      <Bars rows={x[by].map(g => ({ label: label(g.key), value: Math.max(0, g.price - g.cost), text: g.price > 0 ? `${Math.round((1 - g.cost / g.price) * 100)}%` : '–' }))} />{x.discount > 0 && <p className="muted">{t('المجموعات قبل خصم', 'Groups are before the discount of')} {money(x.discount, cur)}.</p>}</section>}</>
}
