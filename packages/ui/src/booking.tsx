import { addDays, dayOf } from '@sys/core'
import { useState } from 'react'
import { Area, Button, Loaded, TextField, useAction, useApi, useApp, useLoad } from './kit'

export interface VisitorRequest { name: string; phone: string; email: string; address: string; note: string; visit: string | null }
/** Picks a free visit time and sends a visitor's request, with the lines they priced. A system with a request of its own passes send. */
export function Booking({ slug, shop, lines, onDone, send }: { slug: string; shop: { daysOff: number[] }; lines: { room: string; qty: number; input: unknown }[]; onDone(): void; send?(r: VisitorRequest): Promise<unknown> }) {
  const { t, lang, date: show } = useApp()
  const api = useApi()
  const { busy, act } = useAction()
  const days = Array.from({ length: 14 }, (_, i) => addDays(new Date(), i + 1)).filter(d => !shop.daysOff.includes(d.getDay())).slice(0, 8)
  const [day, setDay] = useState(dayOf(days[0]))
  const [time, setTime] = useState('')
  const slots = useLoad(() => api('site.slots', { slug, date: day }), [slug, day])
  const [f, set] = useState({ name: '', phone: '', email: '', address: '', note: '' })
  const [done, setDone] = useState<string | null>(null)
  const fmt = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { weekday: 'short', day: 'numeric', month: 'short' })
  if (done !== null) return <div className="thanks" role="status"><h2>{t('وصلنا طلبك', 'We have your request')}</h2><p>{done ? `${t('منشوفك', 'See you on')} ${show(done.slice(0, 10))} ${t('الساعة', 'at')} ${done.slice(11)}. ` : ''}{t('رح نتواصل معك للتأكيد.', 'We will contact you to confirm.')}</p><Button onClick={() => setDone(null)}>{t('طلب جديد', 'New request')}</Button></div>
  return <form className="bookform" onSubmit={e => { e.preventDefault(); void act(async () => {
    const visit = time ? `${day}T${time}` : null
    await (send ? send({ ...f, visit }) : api('site.request', { slug, ...f, visit, windows: lines })).catch(err => { setTime(''); void slots.reload(); throw err })
    setDone(visit ?? ''); set({ name: '', phone: '', email: '', address: '', note: '' }); setTime(''); void slots.reload(); onDone()
  }) }}><h2>{t('احجز زيارة قياس', 'Book a measuring visit')}</h2>
    <div className="chips" role="group" aria-label={t('اليوم', 'Day')}>{days.map(d => <button key={dayOf(d)} type="button" aria-pressed={day === dayOf(d)} onClick={() => { setDay(dayOf(d)); setTime('') }}>{fmt.format(d)}</button>)}</div>
    <Loaded from={slots}>{free => free.length ? <div className="chips" role="group" aria-label={t('الساعة', 'Time')}>{free.map(s => <button key={s} type="button" dir="ltr" aria-pressed={time === s} onClick={() => setTime(time === s ? '' : s)}>{s}</button>)}</div> : <p>{t('هاليوم مليان، جرّب يوم تاني.', 'This day is full. Try another.')}</p>}</Loaded>
    <div className="grid2"><TextField label={t('الاسم', 'Name')} autoComplete="name" value={f.name} onChange={name => set({ ...f, name })} required maxLength={100} /><TextField label={t('الهاتف', 'Phone')} type="tel" dir="ltr" autoComplete="tel" pattern="[+0-9][0-9 \(\)\-]{5,24}" value={f.phone} onChange={phone => set({ ...f, phone })} required /><TextField label={t('الإيميل (اختياري)', 'Email (optional)')} type="email" dir="ltr" autoComplete="email" value={f.email} onChange={email => set({ ...f, email })} /><TextField label={t('العنوان', 'Address')} autoComplete="street-address" value={f.address} onChange={address => set({ ...f, address })} maxLength={200} /><Area label={t('ملاحظات', 'Notes')} rows={2} value={f.note} onChange={note => set({ ...f, note })} /></div>
    <Button type="submit" kind="main" disabled={busy || (!time && !lines.length)}>{time ? t('احجز الموعد', 'Book the visit') : t('ابعت الطلب بلا موعد', 'Send without a visit')}</Button></form>
}
