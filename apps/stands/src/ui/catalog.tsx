import { randomId, type Supplier } from '@sys/core'
import { Badge, Button, Check, Empty, Icon, LengthField, Loaded, Modal, MoneyField, NumField, Page, Pick, Rows, TextPair, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState, type ReactNode } from 'react'
import type { StandMethods } from '../system'
import { ROLES, SHAPES, TAGS, type Build, type Choice, type GroupRole, type Item, type OptionGroup, type Per, type Shape } from '../system/catalog'
import { m } from '../system/engine'
import { defaultDesign } from '../system/generate'
import { forgetCatalog, useCatalog } from './fields'
import { Snap } from './stage'
import { modelOf } from './three/model'

const EMPTY = { ar: '', en: '' }
const T = (ar: string, en: string) => ({ ar, en })
type Draft<X> = Omit<X, 'id' | 'companyId'> & { id?: string }
const SHAPE: Record<Shape, { ar: string; en: string }> = {
  meeting: T('غرفة اجتماع', 'Meeting room'), storage: T('مخزن', 'Storage'), reception: T('كاونتر استقبال', 'Reception counter'), bar: T('بار ضيافة', 'Bar'), screen: T('شاشة', 'Screen'), shelf: T('رفوف', 'Shelves'),
  lightbox: T('لوحة مضوّية', 'Lit panel'), podium: T('منصة منتج', 'Podium'), vitrine: T('فيترين', 'Showcase'), table: T('طاولة', 'Table'), lounge: T('جلسة', 'Lounge'), plant: T('نبتة', 'Plant'),
}
const ROLE_OF: Record<GroupRole, { ar: string; en: string }> = { floor: T('الأرضية', 'The floor'), finish: T('تشطيب الجدران', 'Wall finish'), light: T('الإضاءة', 'Lighting'), service: T('خدمة، ما بتغيّر الرسم', 'A service, does not change the drawing') }
const TAG: Record<string, { ar: string; en: string }> = {
  carpet: T('موكيت', 'Carpet'), wood: T('خشب', 'Wood'), gloss: T('لماع', 'Gloss'), paint: T('دهان', 'Paint'), timber: T('ألواح خشب', 'Timber'), fabric: T('قماش', 'Fabric'), metal: T('معدن', 'Metal'), soft: T('دافية', 'Warm'), bright: T('قوية', 'Bright'), drama: T('مسرحية', 'Dramatic'),
}

function useEditor() {
  const api = useApi<StandMethods>()
  const { t } = useApp()
  const cat = useCatalog()
  const suppliers = useLoad(() => api('suppliers.list', {}), [])
  const { busy, act } = useAction()
  return { api, cat, suppliers: suppliers.data ?? [], busy, save: (fn: () => Promise<unknown>) => act(async () => { await fn(); forgetCatalog(); await cat.reload() }, t('انحفظ', 'Saved')) }
}
const SupplierPick = ({ value, onChange, all }: { value: string; onChange(v: string): void; all: Supplier[] }) => { const { t } = useApp(); return <Pick label={t('المورد', 'Supplier')} value={value} onChange={onChange} items={all.map(s => ({ id: s.id, label: s.name }))} /> }
function Form({ title, busy, onClose, onSave, children }: { title: string; busy: boolean; onClose(): void; onSave(): void; children: ReactNode }) {
  const { t } = useApp()
  return <Modal wide title={title} onClose={onClose}><form onSubmit={e => { e.preventDefault(); onSave() }}>{children}<footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>
}
const Flags = ({ v, up }: { v: { active: boolean; isPublic: boolean }; up(p: object): void }) => { const { t } = useApp(); return <div className="row"><Check label={t('فعّال', 'Active')} value={v.active} onChange={active => up({ active })} /><Check label={t('ظاهر بالموقع العام', 'Shown on the public site')} value={v.isPublic} onChange={isPublic => up({ isPublic })} /></div> }
const NoSupplier = () => { const { t } = useApp(); return <Empty>{t('ضيف مورد أول من صفحة الموردين.', 'Add a supplier first, on the Suppliers page.')}</Empty> }

export function BuildsPage() {
  const { t, tx, money } = useApp()
  const { api, cat, suppliers, busy, save } = useEditor()
  const [f, set] = useState<Draft<Build> | null>(null)
  const up = (p: Partial<Build>) => set({ ...f!, ...p })
  const blank = (): Draft<Build> => ({ name: EMPTY, about: EMPTY, supplierId: suppliers[0].id, active: true, isPublic: true, perM2: 0, costPerM2: 0, minM2: 9, stdH: 3000, maxH: 4000, stepPct: 5 })
  return <Page title={t('أنواع البناء', 'Build types')} sub={t('أساس السعر: المساحة × سعر المتر. العروض المحفوظة ما بتتغير.', 'The base of the price: floor area × rate. Saved quotes do not change.')} actions={<Button kind="main" disabled={!suppliers.length} onClick={() => set(blank())}><Icon name="plus" />{t('نوع بناء', 'Build type')}</Button>}>
    <Loaded from={cat}>{c => c.builds.length ? <div className="cards">{c.builds.map((b, n) => <article key={b.id} className={`card ${b.active ? '' : 'off'}`}><Snap model={modelOf(c, { ...defaultDesign(c, { buildId: b.id, height: b.stdH, brand: '' }), look: (['block', 'portal', 'curve', 'slat', 'arch'] as const)[n % 5] })} />
      <div><h2>{tx(b.name)} {!b.active && <Badge tone="mute">{t('موقوف', 'Off')}</Badge>}</h2><p>{tx(b.about)}</p><p><b>{money(b.perM2)}</b> {t('للمتر المربع', 'per m²')}</p><small>{t(`لحد ${m(b.stdH)} م ارتفاع، وأقصى شي ${m(b.maxH)} م`, `Up to ${m(b.stdH)} m high, ${m(b.maxH)} m at most`)}</small><Button small onClick={() => set(b)}>{t('تعديل', 'Edit')}</Button></div></article>)}</div> : suppliers.length ? <Empty>{t('ضيف أول نوع بناء.', 'Add your first build type.')}</Empty> : <NoSupplier />}</Loaded>
    {f && <Form title={tx(f.name) || t('نوع بناء جديد', 'New build type')} busy={busy} onClose={() => set(null)} onSave={async () => { if (await save(() => api('builds.save', f))) set(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextPair label={t('وصف قصير', 'Short description')} value={f.about} onChange={about => up({ about })} /><SupplierPick all={suppliers} value={f.supplierId} onChange={supplierId => up({ supplierId })} /><NumField label={t('أقل مساحة محسوبة', 'Minimum billed area')} suffix="m²" value={f.minM2} onChange={minM2 => up({ minM2 })} />
        <MoneyField label={t('سعر المتر المربع', 'Price per m²')} value={f.perM2} onChange={perM2 => up({ perM2 })} /><MoneyField label={t('كلفة المتر المربع', 'Cost per m²')} value={f.costPerM2} onChange={costPerM2 => up({ costPerM2 })} /><LengthField label={t('الارتفاع المشمول بالسعر', 'Height included')} value={f.stdH} onChange={stdH => up({ stdH })} /><LengthField label={t('أقصى ارتفاع', 'Highest possible')} value={f.maxH} onChange={maxH => up({ maxH })} />
        <NumField label={t('زيادة كل نصف متر ارتفاع', 'Added for each extra half metre')} suffix="%" value={f.stepPct} onChange={stepPct => up({ stepPct })} /></div><Flags v={f} up={up} /></Form>}
  </Page>
}

export function ItemsPage() {
  const { t, tx, money, has } = useApp()
  const { api, cat, suppliers, busy, save } = useEditor()
  const [f, set] = useState<Draft<Item> | null>(null)
  const up = (p: Partial<Item>) => set({ ...f!, ...p })
  const blank = (): Draft<Item> => ({ name: EMPTY, shape: 'table', supplierId: suppliers[0].id, active: true, isPublic: true, w: 1000, d: 1000, h: 1000, price: 0, cost: 0, watts: 0 })
  return <Page title={t('الأثاث والمعدات', 'Furniture and equipment')} sub={t('كل قطعة إلها مقاس حقيقي، فالنظام بيعرف إذا بتساع.', 'Every piece has its real size, so the system knows whether it fits.')} actions={<Button kind="main" disabled={!suppliers.length} onClick={() => set(blank())}><Icon name="plus" />{t('قطعة', 'Piece')}</Button>}>
    <Loaded from={cat}>{c => <Rows rows={c.items} head={[t('القطعة', 'Piece'), t('النوع', 'Type'), t('المقاس (م)', 'Size (m)'), t('السعر', 'Price'), ...(has('costs') ? [t('الكلفة', 'Cost')] : []), t('الحالة', 'Status'), '']}
      cells={i => [tx(i.name), tx(SHAPE[i.shape]), <span dir="ltr">{m(i.w)} × {m(i.d)} × {m(i.h)}</span>, money(i.price), ...(has('costs') ? [money(i.cost)] : []), <Badge tone={i.active ? 'good' : 'mute'}>{!i.active ? t('موقوف', 'Off') : i.isPublic ? t('فعّال', 'Active') : t('للموظفين بس', 'Staff only')}</Badge>, <Button small onClick={() => set(i)}>{t('تعديل', 'Edit')}</Button>]} empty={suppliers.length ? <Empty>{t('ضيف أول قطعة.', 'Add your first piece.')}</Empty> : <NoSupplier />} />}</Loaded>
    {f && <Form title={tx(f.name) || t('قطعة جديدة', 'New piece')} busy={busy} onClose={() => set(null)} onSave={async () => { if (await save(() => api('items.save', f))) set(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><Pick label={t('كيف بتنرسم', 'Drawn as')} value={f.shape} onChange={shape => up({ shape })} items={SHAPES.map(id => ({ id, label: tx(SHAPE[id]) }))} /><SupplierPick all={suppliers} value={f.supplierId} onChange={supplierId => up({ supplierId })} />
        <LengthField label={t('العرض', 'Width')} value={f.w} onChange={w => up({ w })} /><LengthField label={t('العمق', 'Depth')} value={f.d} onChange={d => up({ d })} /><LengthField label={t('الارتفاع', 'Height')} value={f.h} onChange={h => up({ h })} /><NumField label={t('الكهربا', 'Power')} suffix="W" value={f.watts} onChange={n => up({ watts: Math.round(n) })} />
        <MoneyField label={t('السعر', 'Price')} value={f.price} onChange={price => up({ price })} /><MoneyField label={t('الكلفة', 'Cost')} value={f.cost} onChange={cost => up({ cost })} /></div><Flags v={f} up={up} /></Form>}
  </Page>
}

export function OptionsPage() {
  const { t, tx, money } = useApp()
  const { api, cat, suppliers, busy, save } = useEditor()
  const [f, set] = useState<Draft<OptionGroup> | null>(null)
  const up = (p: Partial<OptionGroup>) => set({ ...f!, ...p })
  const per: Record<Per, string> = { stand: t('للستاند', 'per stand'), m2: t('لمتر الأرض', 'per m² of floor'), wallM2: t('لمتر الجدار', 'per m² of wall'), pct: t('% من السعر', '% of the price') }
  const choice = (role: GroupRole): Choice => ({ id: randomId(), name: EMPTY, price: 0, cost: 0, per: role === 'finish' ? 'wallM2' : role === 'service' ? 'stand' : 'm2', tag: TAGS[role][0] })
  const amount = (label: ReactNode, pct: boolean, value: number, on: (n: number) => void) => pct ? <NumField label={label} suffix="%" value={value} onChange={n => on(Math.max(0, Math.round(n)))} /> : <MoneyField label={label} value={value} onChange={n => on(Math.max(0, n))} />
  return <Page title={t('التشطيب والخدمات', 'Finishes and services')} sub={t('الأرضية والإضاءة والنقل والتركيب والفك.', 'Floors, lighting, transport, installation and dismantling.')} actions={<Button kind="main" onClick={() => set({ name: EMPTY, role: 'service', supplierId: '', required: false, choices: [choice('service')] })}><Icon name="plus" />{t('مجموعة', 'Group')}</Button>}>
    <Loaded from={cat}>{c => <div className="split">{c.options.map(o => <section key={o.id} className="panel"><div className="row between"><h2>{tx(o.name)}</h2><Button small onClick={() => set(o)}>{t('تعديل', 'Edit')}</Button></div><small>{o.required ? t('إجباري', 'Required') : t('اختياري', 'Optional')}</small><ul className="feed">{o.choices.map(x => <li key={x.id}><div>{tx(x.name)}</div><b>{x.per === 'pct' ? `${x.price}%` : x.price ? `${money(x.price)} ${per[x.per]}` : t('بلا زيادة', 'No extra')}</b></li>)}</ul></section>)}</div>}</Loaded>
    {f && <Form title={tx(f.name) || t('مجموعة جديدة', 'New group')} busy={busy} onClose={() => set(null)} onSave={async () => { if (await save(() => api('options.save', f))) set(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><Pick label={t('شو بتغيّر بالرسم', 'What it changes in the drawing')} value={f.role} onChange={role => up({ role, choices: f.choices.map(x => ({ ...x, tag: TAGS[role][0] })) })} items={ROLES.map(id => ({ id, label: tx(ROLE_OF[id]) }))} />
        <Pick label={t('المورد', 'Supplier')} value={f.supplierId} onChange={supplierId => up({ supplierId })} items={[{ id: '', label: t('فريقنا', 'Our own crew') }, ...suppliers.map(s => ({ id: s.id, label: s.name }))]} /></div><Check label={t('لازم ينختار واحد', 'One choice is required')} value={f.required} onChange={required => up({ required })} />
      {f.choices.map((x, i) => { const ch = (p: Partial<Choice>) => up({ choices: f.choices.map((y, k) => (k === i ? { ...y, ...p } : y)) }); return <div key={x.id} className="grid2 chrow"><TextPair label={t('الخيار', 'Choice')} value={x.name} onChange={name => ch({ name })} /><Pick label={t('كيف بينحسب', 'Charged')} value={x.per} onChange={p => ch({ per: p, price: 0, cost: 0 })} items={(Object.keys(per) as Per[]).map(id => ({ id, label: per[id] }))} />
        {f.role !== 'service' && <Pick label={t('شكله بالرسم', 'Look in the drawing')} value={x.tag} onChange={tag => ch({ tag })} items={TAGS[f.role].map(id => ({ id: id as string, label: tx(TAG[id]) }))} />}{amount(t('السعر', 'Price'), x.per === 'pct', x.price, price => ch({ price }))}{amount(t('الكلفة', 'Cost'), x.per === 'pct', x.cost, cost => ch({ cost }))}{f.choices.length > 1 && <Button small kind="danger" onClick={() => up({ choices: f.choices.filter((_, k) => k !== i) })}>{t('حذف', 'Remove')}</Button>}</div> })}
      <Button small onClick={() => up({ choices: [...f.choices, choice(f.role)] })}>{t('زيد خيار', 'Add choice')}</Button></Form>}
  </Page>
}
