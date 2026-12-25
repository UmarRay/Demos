import type { Text } from '@sys/core'
import { Area, Button, Check, Modal, MoneyField, NumField, Pick, TextField, useApp } from '@sys/ui'
import { useState } from 'react'
import type { Catalog } from '../system/catalog'
import type { Brief } from '../system/input'
import { ColorField, LogoField, SizeFields } from './fields'

const T = (ar: string, en: string): Text => ({ ar, en })
export const GOAL: Record<Brief['goals'][number], Text> = { leads: T('زبائن جداد', 'New leads'), launch: T('إطلاق منتج', 'Product launch'), awareness: T('انتشار الاسم', 'Brand awareness'), sales: T('بيع بالمعرض', 'Selling at the show'), meetings: T('اجتماعات', 'Meetings') }
export const NEED: Record<Brief['needs'][number], Text> = { reception: T('استقبال', 'Reception'), meeting: T('غرفة اجتماع', 'Meeting room'), screens: T('شاشات', 'Screens'), products: T('عرض منتجات', 'Product display'), hospitality: T('ضيافة', 'Hospitality'), lounge: T('جلسة', 'Lounge'), storage: T('مخزن', 'Storage') }
export const DELIVER: Record<Brief['deliverables'][number], Text> = { views: T('صور من عدة زوايا', 'Pictures from several sides'), walk: T('فيديو جولة', 'Walk-through video'), plan: T('مخطط أرضي', 'Floor plan'), spec: T('مواصفات فنية', 'Technical specification'), cad: T('ملفات CAD', 'CAD files') }

export function Ticks<K extends string>({ title, all, value, onChange }: { title: string; all: Record<K, Text>; value: K[]; onChange(v: K[]): void }) {
  const { tx } = useApp()
  return <fieldset><legend>{title}</legend><div className="row">{(Object.keys(all) as K[]).map(k => <Check key={k} label={tx(all[k])} value={value.includes(k)} onChange={on => onChange(on ? [...value, k] : value.filter(x => x !== k))} />)}</div></fieldset>
}
export function BriefForm({ cat, name: first, brief, busy, onSave, onClose }: { cat: Catalog; name: string; brief: Brief; busy: boolean; onSave(name: string, b: Brief): void; onClose(): void }) {
  const { t, tx } = useApp()
  const [name, setName] = useState(first)
  const [b, set] = useState(brief)
  const up = (p: Partial<Brief>) => set({ ...b, ...p })
  return <Modal wide title={t('بريف المشروع', 'Project brief')} onClose={onClose}><form onSubmit={e => { e.preventDefault(); onSave(name, b) }}>
    <h3>{t('المعرض', 'The show')}</h3><div className="grid3">
      <TextField label={t('اسم المشروع', 'Project name')} value={name} maxLength={200} onChange={setName} required /><TextField label={t('اسم المعرض', 'Show name')} value={b.event} maxLength={200} onChange={event => up({ event })} /><TextField label={t('المكان والقاعة', 'Venue and hall')} value={b.venue} maxLength={200} onChange={venue => up({ venue })} />
      <TextField label={t('أول يوم', 'First day')} type="date" value={b.from} onChange={from => up({ from })} /><TextField label={t('آخر يوم', 'Last day')} type="date" min={b.from} value={b.to} onChange={to => up({ to })} /><TextField label={t('يوم تسليم الستاند', 'Handover day')} type="date" value={b.handover} onChange={handover => up({ handover })} /><TextField label={t('موعد تسليم التصميم', 'Design needed by')} type="date" value={b.due} onChange={due => up({ due })} /></div>
    <h3>{t('المساحة والبناء', 'Space and build')}</h3><SizeFields value={b} onChange={up} />
    <Pick label={t('نوع البناء', 'Build type')} value={b.buildId} onChange={buildId => up({ buildId })} items={[{ id: '', label: t('حسب الأنسب', 'Whatever suits best') }, ...cat.builds.filter(x => x.active || x.id === b.buildId).map(x => ({ id: x.id, label: tx(x.name) }))]} />
    <h3>{t('الهوية', 'Brand')}</h3><div className="grid2"><TextField label={t('الاسم على الستاند', 'Name on the stand')} maxLength={40} value={b.brand} onChange={brand => up({ brand })} /><div className="row"><LogoField value={b.logo} onChange={logo => up({ logo })} /><ColorField label={t('أساسي', 'Main')} value={b.main} onChange={main => up({ main })} /><ColorField label={t('تاني', 'Second')} value={b.accent} onChange={accent => up({ accent })} /></div></div>
    <Ticks title={t('الأهداف', 'Goals')} all={GOAL} value={b.goals} onChange={goals => up({ goals })} /><Ticks title={t('شو لازم يكون بالستاند', 'What the stand needs')} all={NEED} value={b.needs} onChange={needs => up({ needs })} /><Ticks title={t('شو منسلّم للزبون', 'What we hand over')} all={DELIVER} value={b.deliverables} onChange={deliverables => up({ deliverables })} />
    <div className="grid3"><TextField label={t('الجمهور', 'Audience')} value={b.audience} maxLength={200} onChange={audience => up({ audience })} /><NumField label={t('فريق الزبون بالستاند', 'Their team on the stand')} suffix={t('شخص', 'people')} value={b.staff} onChange={n => up({ staff: Math.max(0, Math.min(200, Math.round(n))) })} /><MoneyField label={t('الميزانية', 'Budget')} hint={t('صفر إذا ما ذكرها', 'Zero if not mentioned')} value={b.budget} onChange={n => up({ budget: Math.max(0, n) })} /></div>
    <Area label={t('ملاحظات', 'Notes')} value={b.notes} onChange={notes => up({ notes })} />
    <footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('احفظ البريف', 'Save brief')}</Button></footer>
  </form></Modal>
}
