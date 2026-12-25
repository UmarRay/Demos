import { Badge, Button, CopyLink, Empty, NumField, Pick, TextField, go, useAction, useApi, useApp } from '@sys/ui'
import { dayOf } from '@sys/core'
import { useState } from 'react'
import type { CameraMethods } from '../system'
import { SHARE_MODES, type Comment, type Floor, type Share } from '../system/survey'
import type { Loaded as Data } from './editor'

export function CommentList({ list, floors, act }: { list: Comment[]; floors: Floor[]; act?(c: Comment): React.ReactNode }) {
  const { t, date } = useApp()
  if (!list.length) return <Empty>{t('لسا ما في ملاحظات', 'No notes yet')}</Empty>
  return <ul className="feed notes">{list.map(c => <li key={c.id} className={c.done ? 'done' : ''}><div><p>{c.text}</p><small>{c.by}{c.guest && ` (${t('ضيف', 'guest')})`} · {floors.find(f => f.id === c.floorId)?.name} · {date(c.at)}</small></div>{act?.(c)}</li>)}</ul>
}
export function CommentsPanel({ data, floors, reload, onShow }: { data: Data; floors: Floor[]; reload(): Promise<void>; onShow?(floorId: string): void }) {
  const { t } = useApp()
  const api = useApi<CameraMethods>()
  const { busy, act } = useAction()
  const [text, setText] = useState('')
  const { id } = data.survey
  return <section className="panel"><h2>{t('ملاحظات عالمخطط', 'Notes on the plan')}</h2>
    <CommentList list={[...data.comments].sort((a, b) => Number(a.done) - Number(b.done) || b.at.localeCompare(a.at))} floors={floors} act={c => <>{onShow && c.x !== null && !c.done && <Button small onClick={() => onShow(c.floorId)}>{t('ورجيني', 'Show')}</Button>}<Button small disabled={busy} onClick={() => act(async () => { await api('surveys.resolve', { id, commentId: c.id, done: !c.done }); await reload() })}>{c.done ? t('رجّع افتحها', 'Reopen') : t('انحلّت', 'Resolve')}</Button></>} />
    <form className="row" onSubmit={e => { e.preventDefault(); void act(async () => { await api('surveys.comment', { id, floorId: floors[0].id, x: null, y: null, text }); setText(''); await reload() }) }}><input aria-label={t('ملاحظة عامة', 'General note')} placeholder={t('ملاحظة عامة عالموقع', 'A general note about the site')} value={text} onChange={e => setText(e.target.value)} required maxLength={1000} /><Button type="submit" disabled={busy}>{t('ضيف', 'Add')}</Button></form></section>
}
export function SharesPanel({ data, reload }: { data: Data; reload(): Promise<void> }) {
  const { t, date, me, installed } = useApp()
  const api = useApi<CameraMethods>()
  const { busy, act } = useAction()
  const [f, set] = useState({ name: '', mode: 'comment' as Share['mode'], days: 30 })
  const { id } = data.survey
  const names: Record<Share['mode'], string> = { view: t('مشاهدة بس', 'View only'), comment: t('مشاهدة وملاحظات', 'View and leave notes'), work: t('تسجيل التركيب', 'Record installation') }
  const about: Record<Share['mode'], string> = { view: t('بيشوف المخطط بلا أسعار.', 'Sees the plan, without prices.'), comment: t('بيشوف المخطط وبيحط ملاحظات عليه.', 'Sees the plan and pins notes on it.'), work: t('لفريق خارجي: بيشوف ملاحظات الفريق وبيسجّل حالة كل جهاز.', 'For outside crews: sees team notes and records the state of each device.') }
  const today = dayOf(new Date())
  return <section className="panel"><h2>{t('روابط الضيوف', 'Guest links')}</h2><p className="muted">{t('أي حدا معه الرابط بيقدر يفتحه لحد ما يخلص، بلا حساب.', 'Anyone with the link can open it until it expires. No account needed.')}</p>
    {data.shares.length > 0 && <ul className="feed">{data.shares.map(x => <li key={x.id}><div>{x.name}<small>{names[x.mode]} · {t('لغاية', 'until')} {date(x.expires)} · {x.openedAt ? `${t('انفتح', 'opened')} ${date(x.openedAt)}` : t('لسا ما انفتح', 'not opened yet')}</small></div>
      {x.expires < today ? <Badge tone="bad">{t('خلص', 'Expired')}</Badge> : installed ? <CopyLink hash={`site-${me.company!.slug}-plan-${x.id}`} label={t('انسخ الرابط', 'Copy link')} /> : <Button small onClick={() => go(`site-${me.company!.slug}-plan-${x.id}`)}>{t('افتحه', 'Open it')}</Button>}
      <Button small kind="danger" disabled={busy} onClick={() => act(async () => { await api('shares.remove', { id, shareId: x.id }); await reload() }, t('توقف الرابط', 'Link switched off'))}>{t('وقّفه', 'Switch off')}</Button></li>)}</ul>}
    <form onSubmit={e => { e.preventDefault(); void act(async () => { await api('shares.add', { id, ...f }); set({ ...f, name: '' }); await reload() }, t('صار الرابط جاهز', 'The link is ready')) }}><h3>{t('رابط جديد', 'New link')}</h3><div className="grid2"><TextField label={t('لمين؟', 'Who is it for?')} value={f.name} onChange={name => set({ ...f, name })} required maxLength={100} /><Pick label={t('شو بيقدر يعمل', 'What they can do')} value={f.mode} onChange={mode => set({ ...f, mode })} items={SHARE_MODES.map(m => ({ id: m, label: names[m] }))} hint={about[f.mode]} />
      <NumField label={t('كم يوم بيشتغل', 'Days it works')} value={f.days} onChange={n => set({ ...f, days: Math.min(365, Math.max(1, Math.round(n))) })} /></div><Button type="submit" kind="main" disabled={busy || !f.name.trim()}>{t('اعمل الرابط', 'Create the link')}</Button></form></section>
}
