import { Bars, Badge, Button, Empty, Loaded, NumField, Page, Rows, TextField, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import type { Out } from '@sys/core'
import type { StandMethods } from '../system'
import { COSTS, PACK, PLANS, type PlanId } from '../system/project'

const ACT = { ideas: { ar: 'أفكار من البريف', en: 'Ideas from a brief' }, refine: { ar: 'تعديل بالكلام', en: 'Change by words' }, photo: { ar: 'صورة واقعية', en: 'Realistic picture' }, pack: { ar: 'شراء رصيد', en: 'Credits bought' } }
const PLAN = { solo: { ar: 'فردي', en: 'Solo' }, team: { ar: 'فريق', en: 'Team' }, house: { ar: 'شركة', en: 'Company' } }
type All = Out<StandMethods['credits.all']>
export function CreditsPage() {
  const { t, tx, date } = useApp()
  const api = useApi<StandMethods>()
  const data = useLoad(() => api('credits.all', {}), [])
  return <Page title={t('رصيد التصميم', 'Design credits')} sub={t(`كل فكرة أو تعديل بالكلام بياخد ${COSTS.ideas}، وكل صورة واقعية ${COSTS.photo}.`, `Each idea or typed change uses ${COSTS.ideas}. Each realistic picture uses ${COSTS.photo}.`)}>
    <Loaded from={data}>{d => <>
      <div className="kpis"><div><strong>{d.left}</strong><span>{t('رصيد باقي', 'Credits left')}</span></div><div><strong>{d.monthly} / {d.monthlyGrant}</strong><span>{t('باقي من رصيد هالشهر', 'Left from this month’s plan')}</span></div><div><strong>{d.bought}</strong><span>{t('رصيد إضافي، ما بينتهي', 'Extra credits, never expire')}</span></div></div>
      <div className="split">
        <section className="panel"><h2>{t('مين استعمل هالشهر', 'Used this month')}</h2><Bars rows={d.people.map(p => ({ label: p.name, value: p.used, text: p.cap === null ? String(p.used) : `${p.used} / ${p.cap}` }))} /></section>
        <Rules key={JSON.stringify(d.studio)} d={d} reload={data.reload} />
        <Plans d={d} reload={data.reload} />
        <section className="panel"><h2>{t('خدمة الذكاء الاصطناعي', 'AI service')}</h2><ul className="feed">
          <li><div>{t('توليد الأفكار والتعديل بالكلام', 'Ideas and typed changes')}<small>{d.ai ? d.provider : t('مولّد تجريبي بقواعد ثابتة، بلا كلفة', 'Demo generator with fixed rules, costs nothing')}</small></div><Badge tone={d.ai ? 'good' : 'warn'}>{d.ai ? t('موصول', 'Connected') : t('بديل تجريبي', 'Demo stand-in')}</Badge></li>
          <li><div>{t('صور واقعية', 'Realistic pictures')}<small>{t('بتنوصل من السيرفر لما ينختار مزوّد ومين بيدفعله', 'Connected on the server once a provider, and who pays for it, is chosen')}</small></div><Badge tone={d.photo ? 'good' : 'mute'}>{d.photo ? t('موصول', 'Connected') : t('مو موصول', 'Not connected')}</Badge></li></ul></section>
      </div>
      <section className="panel" style={{ marginTop: 16 }}><h2>{t('الحركات', 'History')}</h2><Rows rows={d.moves} head={[t('شو صار', 'What'), t('المشروع', 'Project'), t('مين', 'Who'), t('إيمتى', 'When'), t('الرصيد', 'Credits')]} cells={x => [tx(ACT[x.action]), x.project, x.by, date(x.at), <span dir="ltr">{x.kind === 'buy' ? `+${x.fromBought}` : `−${x.fromMonthly + x.fromBought}`}</span>]} empty={<Empty>{t('لسا ما انصرف شي.', 'Nothing used yet.')}</Empty>} /></section>
    </>}</Loaded>
  </Page>
}
function Rules({ d, reload }: { d: All; reload(): void }) {
  const { t, has } = useApp()
  const api = useApi<StandMethods>()
  const { busy, act } = useAction()
  const [mark, setMark] = useState(d.studio.watermark)
  const [caps, setCaps] = useState(d.studio.caps)
  if (!has('admin')) return null
  return <section className="panel"><h2>{t('حدود الفريق والعلامة المائية', 'Team limits and watermark')}</h2><form onSubmit={e => { e.preventDefault(); void act(async () => { await api('credits.save', { watermark: mark, caps }); reload() }, t('انحفظ', 'Saved')) }}>
    <div className="grid2">{d.people.map(p => p.id in caps ? <div key={p.id}><NumField label={p.name} suffix={t('بالشهر', 'a month')} value={caps[p.id]} onChange={n => setCaps({ ...caps, [p.id]: Math.max(0, Math.round(n)) })} /><Button small kind="quiet" onClick={() => { const { [p.id]: _, ...rest } = caps; setCaps(rest) }}>{t('شيل الحد', 'Remove limit')}</Button></div>
      : <div key={p.id} className="field"><span className="lbl">{p.name}</span><Button small onClick={() => setCaps({ ...caps, [p.id]: 50 })}>{t('حط حد شهري', 'Set a monthly limit')}</Button></div>)}</div>
    <TextField label={t('العلامة على صور الأفكار', 'Mark on idea pictures')} hint={t('بتظهر على صفحة الزبون والصور المنزّلة. فضّيها لتشيلها.', 'Shows on the customer’s page and saved pictures. Leave empty for none.')} maxLength={60} value={mark} onChange={setMark} />
    <Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></form></section>
}
function Plans({ d, reload }: { d: All; reload(): void }) {
  const { t, tx, me, has } = useApp()
  const api = useApi<StandMethods>()
  const { busy, act } = useAction()
  const buy = (what: PlanId | 'pack') => act(async () => { await api('credits.buyDemo', { what }); reload() }, t('تم', 'Done'))
  return <section className="panel"><h2>{t('الخطة', 'Plan')}</h2><ul className="feed">{(Object.keys(PLANS) as PlanId[]).map(p => <li key={p}><div>{tx(PLAN[p])}<small>{t(`${PLANS[p]} رصيد كل شهر`, `${PLANS[p]} credits a month`)}</small></div>{d.studio.plan === p ? <Badge tone="good">{t('خطتك', 'Your plan')}</Badge> : me.demo && has('admin') && <Button small disabled={busy} onClick={() => buy(p)}>{t('حوّل لها', 'Switch')}</Button>}</li>)}</ul>
    {me.demo && has('admin') ? <><Button disabled={busy} onClick={() => buy('pack')}>{t(`زيد ${PACK} رصيد`, `Add ${PACK} credits`)}</Button><p className="muted">{t('تجريبي: ما في دفع ولا مبلغ حقيقي.', 'Demo: no payment and no real money.')}</p></> : <p className="muted">{t('تغيير الخطة والشراء بيشتغلوا لما ينوصل الدفع.', 'Changing plan and buying work once payment is connected.')}</p>}</section>
}
