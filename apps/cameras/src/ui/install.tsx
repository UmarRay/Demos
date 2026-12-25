import { addDays, dayOf } from '@sys/core'
import { Area, Badge, Button, Modal, Pick, Rows, TextField, useAction, useApi, useApp } from '@sys/ui'
import { useState } from 'react'
import type { CameraMethods } from '../system'
import type { Catalog } from '../system/catalog'
import { INSTALL, type Device, type Floor, type Install, type InstallStatus } from '../system/survey'
import type { Loaded as Data } from './editor'
import { INSTALL_COLOR, PlanViewer } from './plan'

export const INSTALL_TEXT: Record<InstallStatus, [{ ar: string; en: string }, 'mute' | 'warn' | 'info' | 'good' | 'bad']> = {
  planned: [{ ar: 'بالانتظار', en: 'Waiting' }, 'mute'], cabled: [{ ar: 'تمدّد الكابل', en: 'Cable run' }, 'warn'], mounted: [{ ar: 'تركّب', en: 'Mounted' }, 'info'], live: [{ ar: 'شغّال', en: 'Working' }, 'good'], issue: [{ ar: 'في مشكلة', en: 'Problem' }, 'bad'],
}
/** The day the maker's warranty ends, counted from the day the device went live. */
export function warrantyEnd(day: string, months: number) {
  if (!day || !months) return ''
  const [y, m, d] = day.split('-').map(Number), end = new Date(y, m - 1 + months, 1), last = new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate()
  return dayOf(new Date(end.getFullYear(), end.getMonth(), Math.min(d, last)))
}
export type Record1 = Omit<Install, 'id' | 'companyId' | 'surveyId' | 'by' | 'at'>
/** Everything an installer does on one job, for the staff app and for a guest crew. */
export function Installing({ floors, images, cat, installs, busy, save }: { floors: Floor[]; images: Record<string, string>; cat: Catalog; installs: Install[]; busy: boolean; save(r: Record1): Promise<boolean> }) {
  const { t, tx, date } = useApp()
  const [open, setOpen] = useState<Record1 | null>(null)
  const [only, setOnly] = useState<InstallStatus | 'all'>('all')
  const all = floors.flatMap(f => f.devices.filter(d => !d.existing).map(d => ({ d, floor: f, p: cat.products.find(p => p.id === d.productId), i: installs.find(x => x.deviceId === d.id) })))
  const of = (d: Device, i?: Install): Record1 => ({ deviceId: d.id, status: i?.status ?? 'planned', serial: i?.serial ?? '', ip: i?.ip ?? '', installedAt: i?.installedAt ?? '', note: i?.note ?? '' })
  const n = (s: InstallStatus) => all.filter(x => (x.i?.status ?? 'planned') === s).length
  const row = open && all.find(x => x.d.id === open.deviceId)
  const soon = dayOf(addDays(new Date(), 60))
  return <>
    <section className="panel"><div className="row between"><h2>{t(`${n('live')} من ${all.length} جهاز شغّال`, `${n('live')} of ${all.length} devices working`)}</h2></div>
      <div className="progress" role="img" aria-label={t(`${n('live')} من ${all.length} شغّال`, `${n('live')} of ${all.length} working`)}>{(['live', 'mounted', 'cabled', 'issue'] as const).map(s => <i key={s} style={{ flexGrow: n(s), background: INSTALL_COLOR[s] }} />)}<i style={{ flexGrow: n('planned') }} /></div>
      <div className="chips">{(['all', ...INSTALL] as const).map(s => <button key={s} type="button" aria-pressed={only === s} onClick={() => setOnly(s)}>{s !== 'all' && <i className="dot" style={{ background: INSTALL_COLOR[s] }} />}{s === 'all' ? t('الكل', 'All') : tx(INSTALL_TEXT[s][0])} {s === 'all' ? all.length : n(s)}</button>)}</div>
      <p className="hint">{t('اضغط جهاز عالمخطط أو من القائمة لتسجّل شو انعمل.', 'Tap a device on the plan or in the list to record what was done.')}</p>
      <PlanViewer floors={floors} images={images} cat={cat} installs={installs} selected={open && { kind: 'device', id: open.deviceId }} onPick={x => { const hit = x?.kind === 'device' && all.find(y => y.d.id === x.id); if (hit) setOpen(of(hit.d, hit.i)) }} /></section>
    <section className="panel"><h2>{t('قائمة الأجهزة', 'Device list')}</h2><Rows rows={all.filter(x => only === 'all' || (x.i?.status ?? 'planned') === only)} head={[t('الرمز', 'Label'), t('الجهاز', 'Device'), t('الحالة', 'Status'), t('الرقم التسلسلي', 'Serial'), t('العنوان على الشبكة', 'Network address'), t('الكفالة لغاية', 'Warranty until'), '']} empty={<p className="muted">{t('ما في أجهزة بهالحالة', 'No devices in this state')}</p>}
      cells={({ d, floor, p, i }) => { const end = warrantyEnd(i?.installedAt ?? '', p?.warrantyMonths ?? 0); return [<b>{d.label}</b>, <>{tx(p?.name)}<small>{[floor.name, d.note, i?.note].filter(Boolean).join(' · ')}</small></>, <Badge tone={INSTALL_TEXT[i?.status ?? 'planned'][1]}>{tx(INSTALL_TEXT[i?.status ?? 'planned'][0])}</Badge>, <span dir="ltr">{i?.serial || '–'}</span>, <span dir="ltr">{i?.ip || '–'}</span>, end ? <span className={end < soon ? 'problem' : ''}>{date(end)}</span> : '–', <Button small onClick={() => setOpen(of(d, i))}>{t('سجّل', 'Record')}</Button>] }} /></section>
    {open && row && <Modal title={`${row.d.label} · ${tx(row.p?.name)}`} onClose={() => setOpen(null)}><form onSubmit={async e => { e.preventDefault(); if (await save(open)) setOpen(null) }}>
      {row.d.note && <p className="notice">{row.d.note}</p>}
      <dl className="facts"><dt>{t('ارتفاع التركيب', 'Mounting height')}</dt><dd dir="ltr">{(row.d.height / 1000).toFixed(2)} m</dd>{row.p?.cover && row.d.fov < 360 && <><dt>{t('الاتجاه وزاوية العدسة', 'Direction and lens angle')}</dt><dd dir="ltr">{row.d.angle}° / {row.d.fov}°</dd></>}{Object.entries(row.d.accessories).length > 0 && <><dt>{t('الملحقات', 'Accessories')}</dt><dd>{Object.entries(row.d.accessories).map(([id, q]) => { const a = cat.products.find(p => p.id === id); return a && `${tx(a.name)} × ${q}` }).filter(Boolean).join(t('، ', ', ')) || '–'}</dd></>}</dl>
      <Pick label={t('الحالة', 'Status')} value={open.status} onChange={status => setOpen({ ...open, status })} items={INSTALL.map(id => ({ id, label: tx(INSTALL_TEXT[id][0]) }))} />
      <div className="grid2"><TextField label={t('الرقم التسلسلي', 'Serial number')} dir="ltr" value={open.serial} maxLength={80} onChange={serial => setOpen({ ...open, serial })} /><TextField label={t('العنوان على الشبكة', 'Network address')} dir="ltr" value={open.ip} maxLength={60} onChange={ip => setOpen({ ...open, ip })} /><TextField label={t('يوم التشغيل', 'Day it went live')} type="date" value={open.installedAt} onChange={installedAt => setOpen({ ...open, installedAt })} hint={t('منه بتبلش الكفالة', 'The warranty starts here')} /></div>
      <Area label={t('ملاحظة', 'Note')} rows={2} value={open.note} onChange={note => setOpen({ ...open, note: note.slice(0, 500) })} />
      <footer className="row end"><Button onClick={() => setOpen(null)}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>}</>
}
export function InstallTab({ data, cat, floors, before, reload }: { data: Data; cat: Catalog; floors: Floor[]; before(): Promise<boolean>; reload(): Promise<void> }) {
  const { t } = useApp()
  const api = useApi<CameraMethods>()
  const { busy, act } = useAction()
  return <Installing floors={floors} images={data.images} cat={cat} installs={data.installs} busy={busy} save={r => act(async () => { await before(); await api('surveys.install', { id: data.survey.id, ...r }); await reload() }, t('انحفظ', 'Saved'))} />
}
