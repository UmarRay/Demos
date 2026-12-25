import type { Out } from '@sys/core'
import { Area, Badge, Button, Pick, Signature, TextField, VISIT, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import type { SmartMethods } from '../system'
import { PHASE } from '../system/catalog'
import { DeviceArt } from './art'
import { CHANGE, STEP, signed } from './project'
import { TICKET } from './service'

type Data = NonNullable<Out<SmartMethods['site.project']>>
/** On the customer's private page once a project exists: what needs a signature, progress, payments, equipment and service. */
export function PortalPanel({ token, onChanged }: { token: string; onChanged(): void }) {
  const { t, tx, date, money } = useApp()
  const api = useApi<SmartMethods>()
  const data = useLoad(() => api('site.project', { token }), [token])
  const d = data.data
  if (!d) return null
  const reload = async () => { await data.reload(); onChanged() }
  const waiting = d.changes.filter(c => c.status === 'sent'), old = d.changes.filter(c => c.status !== 'sent')
  return <>
    {waiting.map(c => <ChangeCard key={c.id} c={c} d={d} token={token} reload={reload} />)}
    {(d.progress !== null || d.visits.length > 0) && d.stage !== 'installed' && <section><h2>{t('شو صار بالمشروع', 'How it is going')}</h2>{d.progress !== null && <><div className="progress big"><b style={{ width: `${d.progress}%` }} /></div><p>{t(`خلص ${d.progress}% من الشغل`, `${d.progress}% of the work is done`)}</p><ul className="phases">{d.phases.map(p => <li key={p.phase}><b>{tx(PHASE[p.phase])}</b><span>{t(`${p.done} من ${p.all}`, `${p.done} of ${p.all}`)}</span></li>)}</ul></>}</section>}
    {d.visits.length > 0 && <section><h2>{t('زياراتنا الجاية', 'Our next visits')}</h2><ul className="feed">{d.visits.map(v => <li key={v.id}><b dir="ltr">{v.start.slice(11)}</b><div>{tx(VISIT[v.kind])}<small>{date(v.start.slice(0, 10))}</small></div></li>)}</ul></section>}
    <section><h2>{t('الدفعات', 'Payments')}</h2><ul className="feed">{d.steps.map((s, i) => <li key={i}><b>{money(s.amount, d.currency)}</b><div>{tx(s.name)}</div><Badge tone={STEP[s.state][1]}>{tx(STEP[s.state][0])}</Badge></li>)}</ul></section>
    {(d.devices.length > 0 || d.stage === 'installed') && <Equipment d={d} token={token} reload={data.reload} />}
    {old.length > 0 && <section><details><summary>{t('تعديلات سابقة', 'Earlier changes')} ({old.length})</summary><ul className="feed">{old.map(c => <li key={c.id}><b>{c.number}</b><div>{c.name}<small>{c.signedBy} · {date(c.decidedAt)}</small></div>{signed(c.delta, money, d.currency)}<Badge tone={CHANGE[c.status][1]}>{tx(CHANGE[c.status][0])}</Badge></li>)}</ul></details></section>}
  </>
}
function ChangeCard({ c, d, token, reload }: { c: Data['changes'][number]; d: Data; token: string; reload(): Promise<void> }) {
  const { t, tx, money } = useApp()
  const api = useApi<SmartMethods>()
  const { busy, act } = useAction()
  const [name, setName] = useState('')
  const [sig, setSig] = useState<string>()
  const [no, setNo] = useState<string | null>(null)
  const decide = (approve: boolean) => act(async () => { await api('site.changeDecide', { token, id: c.id, approve, delta: c.delta, name, reason: no ?? '', signature: approve ? sig : undefined }); await reload() }, approve ? t('شكراً، دخل التعديل بمشروعك', 'Thank you, the change is now in your project') : t('وصلنا جوابك', 'We have your answer'))
  return <section className="decide askchange"><h2>{t('تعديل ناطر موافقتك', 'A change needs your approval')}</h2><h3>{c.name}</h3>{c.note && <p>{c.note}</p>}
    <ul className="feed">{c.lines.map(l => <li key={l.id}><b className="plus">+</b><div>{l.room && <><bdi>{l.room}</bdi>: </>}<bdi>{tx(l.title)}</bdi>{l.qty > 1 && ` × ${l.qty}`}</div><span>{money(l.unitPrice * l.qty, d.currency)}</span></li>)}{c.returned.map((r, i) => <li key={i}><b className="minus">−</b><div>{r.room && <><bdi>{r.room}</bdi>: </>}<bdi>{tx(r.title)}</bdi>{r.qty > 1 && ` × ${r.qty}`}<small>{t('منرجّعه', 'We take it back')}</small></div></li>)}</ul>
    {c.credit > 0 && <p className="muted">{t('رصيد الراجع', 'Credit for returns')} {money(c.credit, d.currency)}{c.fee > 0 && <> · {t('رسم الإرجاع', 'restocking fee')} {money(c.fee, d.currency)}</>}</p>}
    <p className="delta"><span>{t('الفرق على مجموع مشروعك، مع الضريبة', 'Difference on your project total, with tax')}</span><strong>{signed(c.delta, money, d.currency)}</strong></p>
    {c.stale ? <p className="problem">{t('هالتعديل بدو تحديث من عنا، رح نتواصل معك.', 'We need to update this change and will contact you.')}</p> : <><TextField label={t('اسمك الكامل', 'Your full name')} autoComplete="name" value={name} onChange={setName} /><Signature onChange={setSig} />
      <div className="row"><Button kind="main" disabled={busy || !name.trim() || !sig} onClick={() => decide(true)}>{t('وافق على التعديل', 'Approve the change')}</Button><Button kind="quiet" onClick={() => setNo('')}>{t('ما بدي ياه', 'No thanks')}</Button></div>
      {no !== null && <><Area label={t('ليش؟ (اختياري)', 'Why? (optional)')} rows={2} value={no} onChange={setNo} /><Button kind="danger" disabled={busy} onClick={() => decide(false)}>{t('ارفض التعديل', 'Decline the change')}</Button></>}</>}</section>
}
function Equipment({ d, token, reload }: { d: Data; token: string; reload(): Promise<void> }) {
  const { t, tx, date } = useApp()
  const api = useApi<SmartMethods>()
  const { busy, act } = useAction()
  const [ask, setAsk] = useState<{ deviceId: string; text: string } | null>(null)
  const [reply, setReply] = useState<Record<string, string>>({})
  const now = new Date().toISOString().slice(0, 10)
  return <><section><div className="row between"><h2>{t('الصيانة', 'Service')}</h2><Button kind="main" onClick={() => setAsk({ deviceId: '', text: '' })}>{t('عندي مشكلة', 'I need help')}</Button></div>{d.plan && <p>{t('باقتك', 'Your plan')}: <b>{tx(d.plan.name)}</b>{d.plan.until && ` · ${t('لغاية', 'until')} ${date(d.plan.until)}`}</p>}
    {ask && <form className="decide" onSubmit={e => { e.preventDefault(); void act(async () => { await api('site.ticket', { token, deviceId: ask.deviceId || null, text: ask.text }); setAsk(null); await reload() }, t('وصل طلبك', 'We have your request')) }}><Pick label={t('أي جهاز؟', 'Which item?')} value={ask.deviceId} onChange={deviceId => setAsk({ ...ask, deviceId })} items={[{ id: '', label: t('مو متأكد', 'Not sure') }, ...d.devices.map(x => ({ id: x.id, label: `${x.room}: ${tx(x.name)}` }))]} /><Area label={t('شو المشكلة؟', 'What is wrong?')} value={ask.text} onChange={text => setAsk({ ...ask, text })} /><div className="row"><Button type="submit" kind="main" disabled={busy || !ask.text.trim()}>{t('ابعت الطلب', 'Send request')}</Button><Button kind="quiet" onClick={() => setAsk(null)}>{t('إلغاء', 'Cancel')}</Button></div></form>}
    {d.tickets.map(x => <article key={x.id} className="change"><h3>{x.number} <Badge tone={TICKET[x.status][1]}>{tx(TICKET[x.status][0])}</Badge></h3><ul className="chat">{x.messages.map((m, i) => <li key={i} className={m.from === 'customer' ? 'staff' : 'customer'}>{m.text}<small>{m.by} · {date(m.at)}</small></li>)}</ul><form className="row" onSubmit={e => { e.preventDefault(); void act(async () => { await api('site.ticketReply', { token, id: x.id, text: reply[x.id] }); setReply({ ...reply, [x.id]: '' }); await reload() }) }}><input aria-label={`${t('رد على', 'Reply to')} ${x.number}`} placeholder={t('اكتب رد', 'Write a reply')} value={reply[x.id] ?? ''} onChange={e => setReply({ ...reply, [x.id]: e.target.value })} required maxLength={1000} /><Button type="submit" disabled={busy}>{t('ابعت', 'Send')}</Button></form></article>)}</section>
    {d.devices.length > 0 && <section><h2>{t('أجهزتك', 'Your equipment')}</h2><ul className="itemlist">{d.devices.map(x => <li key={x.id}><DeviceArt look={x.look} color="#1c7c7a" /><div><b>{tx(x.name)}</b><small>{x.room} · <span dir="ltr">{x.model} {x.serial}</span></small></div>{x.until && <Badge tone={x.until >= now ? 'good' : 'mute'}>{x.until >= now ? `${t('كفالة لغاية', 'Warranty until')} ${date(x.until)}` : t('خلصت الكفالة', 'Warranty ended')}</Badge>}</li>)}</ul></section>}</>
}
