import { randomId, type Supplier, type Text } from '@sys/core'
import { Badge, Button, Check, Empty, Icon, LengthField, Loaded, Modal, MoneyField, NumField, Page, Pick, TextPair, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useMemo, useState, type ReactNode } from 'react'
import type { CounterMethods } from '../system'
import { RATE_KEYS, type Catalog, type Color, type EdgeProfile, type Extra, type Fixture, type FixtureKind, type Look, type Material, type PriceList, type Profile, type RateKey, type Rates, type Template } from '../system/catalog'
import { defaultInput } from '../system/engine'
import type { CounterInput } from '../system/input'
import { Board } from './board'
import { CounterPicture, ProfileArt, useStone } from './line'
import { Swatch, forgetCatalog, useCatalog } from './stone'

const EMPTY: Text = { ar: '', en: '' }
type Draft<T> = Omit<T, 'id' | 'companyId'> & { id?: string }
const LOOKS: Record<Look, Text> = { veined: { ar: 'عروق', en: 'Veined' }, speckled: { ar: 'منقّط', en: 'Speckled' }, cloudy: { ar: 'غيوم', en: 'Cloudy' }, plain: { ar: 'سادة', en: 'Plain' } }
const PROFILES: Record<Profile, Text> = { eased: { ar: 'مستقيمة ناعمة', en: 'Eased' }, bevel: { ar: 'مشطوفة', en: 'Bevelled' }, bullnose: { ar: 'نص دائرة', en: 'Bullnose' }, ogee: { ar: 'مموجة', en: 'Ogee' }, mitre: { ar: 'سماكة مضاعفة', en: 'Mitred' } }
const KINDS: Record<FixtureKind, Text> = { sink: { ar: 'مغسلة', en: 'Sink' }, hob: { ar: 'غاز', en: 'Hob' }, tap: { ar: 'خلاط', en: 'Tap' }, socket: { ar: 'فيش كهربا', en: 'Socket' } }

/** Catalog, suppliers and one save-and-refresh for the screens here. */
function useEditor() {
  const api = useApi<CounterMethods>()
  const { t } = useApp()
  const cat = useCatalog()
  const suppliers = useLoad(() => api('suppliers.list', {}), [])
  const { busy, act } = useAction()
  const save = (fn: () => Promise<unknown>) => act(async () => { await fn(); forgetCatalog(); await cat.reload() }, t('انحفظ', 'Saved'))
  return { api, cat, suppliers: suppliers.data ?? [], busy, save }
}
function Form({ title, wide, busy, onSave, onClose, children }: { title: string; wide?: boolean; busy: boolean; onSave(): Promise<boolean>; onClose(): void; children: ReactNode }) {
  const { t } = useApp()
  return <Modal wide={wide} title={title} onClose={onClose}><form onSubmit={async e => { e.preventDefault(); if (await onSave()) onClose() }}>{children}
    <footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>
}
const SupplierPick = ({ value, onChange, all }: { value: string; onChange(v: string): void; all: Supplier[] }) => { const { t } = useApp(); return <Pick label={t('المورد', 'Supplier')} value={value} onChange={onChange} items={all.map(s => ({ id: s.id, label: s.name }))} /> }
function Flags<T extends { active: boolean; isPublic: boolean }>({ value, up }: { value: T; up(p: { active?: boolean; isPublic?: boolean }): void }) {
  const { t } = useApp()
  return <div className="row"><Check label={t('فعّال', 'Active')} value={value.active} onChange={active => up({ active })} /><Check label={t('ظاهر بالموقع العام', 'Shown on the public site')} value={value.isPublic} onChange={isPublic => up({ isPublic })} /></div>
}
const Remove = ({ onClick, disabled }: { onClick(): void; disabled?: boolean }) => { const { t } = useApp(); return <button type="button" className="iconbtn" aria-label={t('حذف', 'Remove')} disabled={disabled} onClick={onClick}><Icon name="close" /></button> }

/** Crops a photo to the slab's shape and keeps it small enough to store. */
async function slabPhoto(file: File, ratio: number) {
  const img = await createImageBitmap(file), c = document.createElement('canvas')
  c.width = 1400; c.height = Math.round(1400 / ratio)
  const k = Math.max(c.width / img.width, c.height / img.height)
  c.getContext('2d')!.drawImage(img, (c.width - img.width * k) / 2, (c.height - img.height * k) / 2, img.width * k, img.height * k)
  for (let q = 0.85; q > 0.2; q -= 0.15) { const data = c.toDataURL('image/jpeg', q); if (data.length < 480_000) return data }
  return c.toDataURL('image/jpeg', 0.15)
}

export function StonesPage() {
  const { t, tx, date, money } = useApp()
  const { api, cat, suppliers, busy, save } = useEditor()
  const history = useLoad(() => api('prices.history', {}), [])
  const [f, set] = useState<Draft<Material> | null>(null)
  const [bulk, setBulk] = useState<{ materialIds: string[]; pct: number } | null>(null)
  const done = async (fn: () => Promise<unknown>) => { const ok = await save(fn); void history.reload(); return ok }
  const blank = (): Draft<Material> => ({ name: EMPTY, about: EMPTY, supplierId: suppliers[0].id, active: true, isPublic: true, slabW: 3200, slabH: 1600, rotate: true, billing: 'area', wastePct: 10, thicknesses: [{ mm: 20, pct: 0 }], groups: [{ id: randomId(), name: { ar: 'فئة 1', en: 'Group 1' }, perM2: 0, costPerM2: 0 }], fabPerM2: 0, fabCostPerM2: 0, colors: [] })
  return <Page title={t('الأحجار والأسعار', 'Stones and prices')} actions={<><Button disabled={!cat.data?.materials.length} onClick={() => setBulk({ materialIds: [], pct: 5 })}>{t('زيد أو نزّل الأسعار', 'Raise or lower prices')}</Button><Button kind="main" disabled={!suppliers.length} onClick={() => set(blank())}><Icon name="plus" />{t('حجر', 'Stone')}</Button></>}>
    <Loaded from={cat}>{c => c.materials.length ? <div className="stonecards">{c.materials.map(m => <article key={m.id} className={m.active ? '' : 'off'}><div className="strip">{m.colors.slice(0, 6).map(x => <Swatch key={x.id} m={m} c={x} />)}</div>
      <div><h2>{tx(m.name)} {!m.active && <Badge tone="mute">{t('موقوف', 'Off')}</Badge>}</h2><p>{m.colors.length} {t('لون', 'colours')} · {m.thicknesses.map(x => x.mm).join(' / ')} {t('مم', 'mm')} · {m.billing === 'slab' ? t('بالألواح الكاملة', 'by whole slabs') : t('بالمتر المربع', 'by m²')}</p>
        <dl className="facts">{m.groups.map(g => <div key={g.id} className="contents"><dt>{tx(g.name)}</dt><dd>{money(g.perM2)} / m²</dd></div>)}</dl><Button small onClick={() => set(m)}>{t('افتح وعدّل', 'Open and edit')}</Button></div></article>)}</div>
      : <Empty>{suppliers.length ? t('ضيف أول نوع حجر.', 'Add your first stone.') : t('ضيف مورد أول، بعدين الأحجار.', 'Add a supplier first, then stones.')}</Empty>}</Loaded>
    <section className="panel" style={{ marginTop: 16 }}><h2>{t('آخر تعديلات الأسعار', 'Recent price changes')}</h2><Loaded from={history}>{h => h.length ? <ul className="feed">{h.map(x => <li key={x.id}><div>{tx(x.name)}<small>{x.what === 'edit' ? t('تعديل يدوي', 'Manual edit') : <bdi>{x.what}</bdi>} · {x.by} · {date(x.at)}</small></div>{x.undone ? <Badge tone="mute">{t('رجعناه', 'Undone')}</Badge> : <Button small disabled={busy} onClick={() => done(() => api('prices.undo', { id: x.id }))}>{t('تراجع', 'Undo')}</Button>}</li>)}</ul> : <Empty>{t('أي تعديل على الأحجار بينحفظ هون وبتقدر تتراجع عنه.', 'Every change to a stone is kept here and can be undone.')}</Empty>}</Loaded></section>
    {f && <MaterialForm value={f} saved={cat.data?.materials.find(m => m.id === f.id)} set={set} suppliers={suppliers} busy={busy} onSave={() => done(() => api('materials.save', f))}
      onPhoto={(colorId, data) => save(() => api('materials.photo', { materialId: f.id!, colorId, data }))} />}
    {bulk && cat.data && <Form title={t('زيد أو نزّل الأسعار', 'Raise or lower prices')} busy={busy || !bulk.materialIds.length || !bulk.pct} onClose={() => setBulk(null)} onSave={() => done(() => api('materials.adjust', bulk))}>
      <fieldset><legend>{t('أي أحجار؟', 'Which stones?')}</legend><div className="row">{cat.data.materials.map(m => <Check key={m.id} label={tx(m.name)} value={bulk.materialIds.includes(m.id)} onChange={on => setBulk({ ...bulk, materialIds: on ? [...bulk.materialIds, m.id] : bulk.materialIds.filter(x => x !== m.id) })} />)}</div></fieldset>
      <NumField label={t('النسبة (بالناقص للتنزيل)', 'Percent (negative to lower)')} suffix="%" value={bulk.pct} onChange={pct => setBulk({ ...bulk, pct })} />
      <p className="muted">{t('بيتغير سعر البيع بس. الكلفة والعروض المحفوظة ما بتتغير.', 'Only selling prices change. Costs and saved quotes stay as they are.')}</p></Form>}
  </Page>
}

function MaterialForm({ value: f, saved, set, suppliers, busy, onSave, onPhoto }: { value: Draft<Material>; saved?: Material; set(f: Draft<Material> | null): void; suppliers: Supplier[]; busy: boolean; onSave(): Promise<boolean>; onPhoto(colorId: string, data: string | null): Promise<boolean> }) {
  const { t, tx, toast } = useApp()
  const up = (p: Partial<Material>) => set({ ...f, ...p })
  const color = (i: number, p: Partial<Color>) => up({ colors: f.colors.map((x, k) => (k === i ? { ...x, ...p } : x)) })
  const group = (i: number, p: object) => up({ groups: f.groups.map((x, k) => (k === i ? { ...x, ...p } : x)) })
  const asStone = { ...f, id: f.id ?? 'new', companyId: '' } as Material
  return <Form wide title={tx(f.name) || t('حجر جديد', 'New stone')} busy={busy} onSave={onSave} onClose={() => set(null)}>
    <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextPair label={t('وصف قصير', 'Short description')} value={f.about} onChange={about => up({ about })} /><SupplierPick all={suppliers} value={f.supplierId} onChange={supplierId => up({ supplierId })} />
      <Pick label={t('كيف بينحسب الحجر', 'How stone is charged')} value={f.billing} onChange={billing => up({ billing })} items={[{ id: 'area', label: t('بالمتر المربع', 'By m²') }, { id: 'slab', label: t('بعدد الألواح الكاملة', 'By whole slabs') }]} />
      <LengthField label={t('طول اللوح', 'Slab length')} value={f.slabW} onChange={slabW => up({ slabW })} /><LengthField label={t('عرض اللوح', 'Slab height')} value={f.slabH} onChange={slabH => up({ slabH })} />
      <NumField label={t('نسبة الهدر المحسوبة', 'Waste added')} suffix="%" value={f.wastePct} onChange={wastePct => up({ wastePct })} /><MoneyField label={t('أجر التصنيع للمتر المربع', 'Fabrication price per m²')} value={f.fabPerM2} onChange={fabPerM2 => up({ fabPerM2 })} /><MoneyField label={t('كلفة التصنيع للمتر المربع', 'Fabrication cost per m²')} value={f.fabCostPerM2} onChange={fabCostPerM2 => up({ fabCostPerM2 })} /></div>
    <Flags value={f} up={up} /><Check label={t('مسموح تنلف القطع على اللوح (سكّرها إذا العروق لازم تمشي باتجاه واحد)', 'Pieces may be turned on the slab (switch off when veins must run one way)')} value={f.rotate} onChange={rotate => up({ rotate })} />
    <h3>{t('السماكات', 'Thicknesses')}</h3>{f.thicknesses.map((x, i) => { const ch = (p: object) => up({ thicknesses: f.thicknesses.map((y, k) => (k === i ? { ...y, ...p } : y)) }); return <div key={i} className="formrow"><NumField label={t('السماكة', 'Thickness')} suffix={t('مم', 'mm')} value={x.mm} onChange={mm => ch({ mm: Math.round(mm) })} /><NumField label={t('فرق السعر', 'Price difference')} suffix="%" value={x.pct} onChange={pct => ch({ pct })} /><Remove disabled={f.thicknesses.length < 2} onClick={() => up({ thicknesses: f.thicknesses.filter((_, k) => k !== i) })} /></div> })}
    {f.thicknesses.length < 8 && <Button small onClick={() => up({ thicknesses: [...f.thicknesses, { mm: Math.max(...f.thicknesses.map(x => x.mm)) + 10, pct: 0 }] })}>{t('زيد سماكة', 'Add thickness')}</Button>}
    <h3>{t('فئات السعر', 'Price groups')}</h3>{f.groups.map((g, i) => <div key={g.id} className="formrow wide"><TextPair label={t('الاسم', 'Name')} value={g.name} onChange={name => group(i, { name })} /><MoneyField label={t('سعر المتر المربع', 'Price per m²')} value={g.perM2} onChange={perM2 => group(i, { perM2 })} /><MoneyField label={t('كلفة المتر المربع', 'Cost per m²')} value={g.costPerM2} onChange={costPerM2 => group(i, { costPerM2 })} /><Remove disabled={f.groups.length < 2 || f.colors.some(c => c.groupId === g.id)} onClick={() => up({ groups: f.groups.filter((_, k) => k !== i) })} /></div>)}
    <Button small onClick={() => up({ groups: [...f.groups, { id: randomId(), name: { ar: `فئة ${f.groups.length + 1}`, en: `Group ${f.groups.length + 1}` }, perM2: 0, costPerM2: 0 }] })}>{t('زيد فئة', 'Add group')}</Button>
    <h3>{t('الألوان', 'Colours')}</h3><p className="muted">{t('ارفع صورة اللوح كامل لتبين العروق بمكانها على الرسم وعلى القص. بلا صورة منرسم الحجر من لونين.', 'Upload a photo of the whole slab to see its veins on the drawing and the cutting plan. Without one, the stone is drawn from two colours.')}</p>
    {f.colors.map((c, i) => { const kept = saved?.colors.find(x => x.id === c.id); return <div key={c.id} className="colorcard"><Swatch m={asStone} c={{ ...c, photo: !!kept?.photo }} />
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={c.name} onChange={name => color(i, { name })} /><Pick label={t('فئة السعر', 'Price group')} value={c.groupId} onChange={groupId => color(i, { groupId })} items={f.groups.map(g => ({ id: g.id, label: tx(g.name) }))} /><Pick label={t('الشكل', 'Look')} value={c.look} onChange={look => color(i, { look })} items={(Object.keys(LOOKS) as Look[]).map(id => ({ id, label: tx(LOOKS[id]) }))} /></div>
      <div className="row"><input type="color" aria-label={t('لون الأساس', 'Base colour')} value={c.base} onChange={e => color(i, { base: e.target.value })} /><input type="color" aria-label={t('لون العروق', 'Vein colour')} value={c.vein} onChange={e => color(i, { vein: e.target.value })} /><Check label={t('فعّال', 'Active')} value={c.active} onChange={active => color(i, { active })} />
        {kept ? <><label className="btn small">{kept.photo ? t('بدّل الصورة', 'Replace photo') : t('صورة اللوح', 'Slab photo')}<input type="file" accept="image/*" className="hidden" disabled={busy} onChange={async e => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; try { await onPhoto(c.id, await slabPhoto(file, f.slabW / f.slabH)) } catch { toast(t('ما قدرنا نقرا هالصورة', 'We could not read this picture'), true) } }} /></label>{kept.photo && <Button small kind="danger" disabled={busy} onClick={() => onPhoto(c.id, null)}>{t('شيل الصورة', 'Remove photo')}</Button>}</> : <small>{t('احفظ أول لترفع صورة', 'Save first to add a photo')}</small>}
        <Remove onClick={() => up({ colors: f.colors.filter((_, k) => k !== i) })} /></div></div> })}
    <Button small onClick={() => up({ colors: [...f.colors, { id: randomId(), name: EMPTY, groupId: f.groups[0].id, base: '#ece9e4', vein: '#9a9690', look: 'veined', photo: false, active: true }] })}>{t('زيد لون', 'Add colour')}</Button>
  </Form>
}

export function WorkPage() {
  const { t, tx, money } = useApp()
  const { api, cat, suppliers, busy, save } = useEditor()
  const [edge, setEdge] = useState<Draft<EdgeProfile> | null>(null)
  const [fix, setFix] = useState<Draft<Fixture> | null>(null)
  const [extra, setExtra] = useState<Draft<Extra> | null>(null)
  const per: Record<Extra['per'], string> = { job: t('للمشروع', 'per job'), m2: t('للمتر المربع', 'per m²'), m: t('لمتر الحافة', 'per metre of edge') }
  const head = (title: string, add: () => void, disabled?: boolean) => <div className="row between"><h2>{title}</h2><Button small disabled={disabled} onClick={add}><Icon name="plus" />{t('زيد', 'Add')}</Button></div>
  const off = (x: { active: boolean }) => !x.active && <Badge tone="mute">{t('موقوف', 'Off')}</Badge>
  return <Page title={t('الشغل والقطع', 'Work and fittings')} sub={t('حواف وفتحات ومغاسل وخدمات وأجور.', 'Edges, openings, sinks, services and labour rates.')}>
    <Loaded from={cat}>{c => <div className="split">
      <section className="panel">{head(t('أشكال الحواف', 'Edge profiles'), () => setEdge({ name: EMPTY, look: 'eased', perM: 0, costPerM: 0, active: true, isPublic: true }))}<ul className="feed">{c.edges.map(e => <li key={e.id}><ProfileArt look={e.look} /><div>{tx(e.name)} {off(e)}<small>{money(e.perM)} / {t('م', 'm')}</small></div><Button small onClick={() => setEdge(e)}>{t('تعديل', 'Edit')}</Button></li>)}</ul></section>
      <section className="panel">{head(t('مغاسل وفتحات', 'Sinks and openings'), () => setFix({ kind: 'sink', name: EMPTY, w: 500, h: 400, supplierId: suppliers[0].id, cut: 0, cutCost: 0, price: 0, cost: 0, active: true, isPublic: true }), !suppliers.length)}<ul className="feed">{c.fixtures.map(x => <li key={x.id}><div>{tx(x.name)} {off(x)}<small>{tx(KINDS[x.kind])} · {t('القص', 'Cutting')} {money(x.cut)}{x.price > 0 && ` · ${t('القطعة', 'Item')} ${money(x.price)}`}</small></div><Button small onClick={() => setFix(x)}>{t('تعديل', 'Edit')}</Button></li>)}</ul></section>
      <section className="panel">{head(t('خدمات', 'Services'), () => setExtra({ name: EMPTY, per: 'job', price: 0, cost: 0, active: true, isPublic: false, auto: false }))}<ul className="feed">{c.extras.map(x => <li key={x.id}><div>{tx(x.name)} {off(x)}<small>{money(x.price)} {per[x.per]}{x.auto && ` · ${t('بينضاف لحاله', 'added by default')}`}</small></div><Button small onClick={() => setExtra(x)}>{t('تعديل', 'Edit')}</Button></li>)}</ul></section>
      <RatesForm value={c.rates} busy={busy} onSave={r => save(() => api('rates.save', r))} />
    </div>}</Loaded>
    {edge && <Form title={tx(edge.name) || t('حافة جديدة', 'New edge')} busy={busy} onClose={() => setEdge(null)} onSave={() => save(() => api('edges.save', edge))}><div className="grid2"><TextPair label={t('الاسم', 'Name')} value={edge.name} onChange={name => setEdge({ ...edge, name })} /><Pick label={t('الشكل', 'Look')} value={edge.look} onChange={look => setEdge({ ...edge, look })} items={(Object.keys(PROFILES) as Profile[]).map(id => ({ id, label: tx(PROFILES[id]) }))} /><span className="bigprofile"><ProfileArt look={edge.look} /></span><MoneyField label={t('سعر المتر', 'Price per metre')} value={edge.perM} onChange={perM => setEdge({ ...edge, perM })} /><MoneyField label={t('كلفة المتر', 'Cost per metre')} value={edge.costPerM} onChange={costPerM => setEdge({ ...edge, costPerM })} /></div><Flags value={edge} up={p => setEdge({ ...edge, ...p })} /></Form>}
    {fix && <Form title={tx(fix.name) || t('صنف جديد', 'New item')} busy={busy} onClose={() => setFix(null)} onSave={() => save(() => api('fixtures.save', fix))}><div className="grid2"><TextPair label={t('الاسم', 'Name')} value={fix.name} onChange={name => setFix({ ...fix, name })} /><Pick label={t('النوع', 'Kind')} value={fix.kind} onChange={kind => setFix({ ...fix, kind })} items={(Object.keys(KINDS) as FixtureKind[]).map(id => ({ id, label: tx(KINDS[id]) }))} /><SupplierPick all={suppliers} value={fix.supplierId} onChange={supplierId => setFix({ ...fix, supplierId })} />
      <LengthField label={t('عرض الفتحة', 'Opening width')} value={fix.w} onChange={w => setFix({ ...fix, w })} /><LengthField label={t('عمق الفتحة', 'Opening depth')} value={fix.h} onChange={h => setFix({ ...fix, h })} /><MoneyField label={t('سعر القص', 'Cutting price')} value={fix.cut} onChange={cut => setFix({ ...fix, cut })} /><MoneyField label={t('كلفة القص', 'Cutting cost')} value={fix.cutCost} onChange={cutCost => setFix({ ...fix, cutCost })} />
      <MoneyField label={t('سعر القطعة', 'Item price')} hint={t('صفر إذا الزبون دايماً بيجيبها', 'Zero when customers always bring it')} value={fix.price} onChange={price => setFix({ ...fix, price })} /><MoneyField label={t('كلفة القطعة', 'Item cost')} value={fix.cost} onChange={cost => setFix({ ...fix, cost })} /></div><Flags value={fix} up={p => setFix({ ...fix, ...p })} /></Form>}
    {extra && <Form title={tx(extra.name) || t('خدمة جديدة', 'New service')} busy={busy} onClose={() => setExtra(null)} onSave={() => save(() => api('extras.save', extra))}><div className="grid2"><TextPair label={t('الاسم', 'Name')} value={extra.name} onChange={name => setExtra({ ...extra, name })} /><Pick label={t('كيف بتنحسب', 'Charged')} value={extra.per} onChange={x => setExtra({ ...extra, per: x })} items={(Object.keys(per) as Extra['per'][]).map(id => ({ id, label: per[id] }))} /><MoneyField label={t('السعر', 'Price')} value={extra.price} onChange={price => setExtra({ ...extra, price })} /><MoneyField label={t('الكلفة', 'Cost')} value={extra.cost} onChange={cost => setExtra({ ...extra, cost })} /></div><Check label={t('بتنضاف لحالها على كل رسم جديد', 'Added to every new drawing')} value={extra.auto} onChange={auto => setExtra({ ...extra, auto })} /><Flags value={extra} up={p => setExtra({ ...extra, ...p })} /></Form>}
  </Page>
}

const RATE_NAMES: Record<RateKey, Text> = {
  install: { ar: 'التركيب للمتر المربع', en: 'Installation, per m²' }, splash: { ar: 'تركيب الظهرية للمتر', en: 'Splash work, per metre' }, fall: { ar: 'شغل الشلال للمتر', en: 'Waterfall work, per metre' }, seam: { ar: 'الوصلة', en: 'Seam, each' },
  round: { ar: 'الزاوية المدورة', en: 'Rounded corner, each' }, clip: { ar: 'الزاوية المشطوفة', en: 'Clipped corner, each' }, bump: { ar: 'البروز المستقيم', en: 'Straight bump-out, each' }, curve: { ar: 'البروز المقوس', en: 'Curved bump-out, each' },
}
function RatesForm({ value, busy, onSave }: { value: Rates; busy: boolean; onSave(r: Rates): unknown }) {
  const { t, tx } = useApp()
  const [f, set] = useState(value)
  const item = (k: RateKey, p: object) => set({ ...f, items: { ...f.items, [k]: { ...f.items[k], ...p } } })
  return <section className="panel"><h2>{t('أجور الشغل والقص', 'Labour and cutting rates')}</h2><form onSubmit={e => { e.preventDefault(); onSave(f) }}>
    {RATE_KEYS.map(k => <div key={k} className="raterow"><b>{tx(RATE_NAMES[k])}</b><MoneyField label={t('السعر', 'Price')} value={f.items[k].price} onChange={price => item(k, { price })} /><MoneyField label={t('الكلفة', 'Cost')} value={f.items[k].cost} onChange={cost => item(k, { cost })} /></div>)}
    <div className="grid2"><NumField label={t('أقل مساحة محسوبة', 'Smallest billed area')} suffix="m²" value={f.minM2} onChange={minM2 => set({ ...f, minM2 })} /><NumField label={t('تدوير المساحة لفوق كل', 'Round areas up to every')} suffix="m²" value={f.stepM2} onChange={stepM2 => set({ ...f, stepM2 })} /><LengthField unit="mm" label={t('عرض قص المنشار', 'Saw gap')} value={f.gap} onChange={gap => set({ ...f, gap })} /><LengthField unit="mm" label={t('حرف اللوح المهدور', 'Unusable slab rim')} value={f.trim} onChange={trim => set({ ...f, trim })} /></div>
    <Button type="submit" kind="main" disabled={busy}>{t('حفظ الأجور', 'Save rates')}</Button></form></section>
}

export function ListsPage() {
  const { t, tx, money } = useApp()
  const { api, cat, busy, save } = useEditor()
  const customers = useLoad(() => api('customers.list', {}), [])
  const [f, set] = useState<Draft<PriceList> | null>(null)
  const [find, setFind] = useState('')
  const up = (p: Partial<PriceList>) => set({ ...f!, ...p })
  const pct = (n: number) => <bdi>{n > 0 ? '+' : ''}{n}%</bdi>
  const people = (customers.data ?? []).filter(c => f && (f.customerIds.includes(c.id) || (find.trim() && `${c.name} ${c.phone}`.toLowerCase().includes(find.trim().toLowerCase())))).slice(0, 60)
  return <Page title={t('قوائم الأسعار', 'Price lists')} sub={t('سعر خاص للمقاولين أو معارض المطابخ. العرض الجديد بياخد قائمة الزبون لحاله.', 'Special prices for builders or kitchen showrooms. A new quote uses the customer’s own list.')} actions={<Button kind="main" onClick={() => { setFind(''); set({ name: EMPTY, active: true, stonePct: 0, workPct: 0, itemsPct: 0, groupPrices: {}, customerIds: [] }) }}><Icon name="plus" />{t('قائمة', 'Price list')}</Button>}>
    <Loaded from={cat}>{c => c.lists.length ? <div className="split">{c.lists.map(l => <section key={l.id} className="panel"><div className="row between"><h2>{tx(l.name)} {!l.active && <Badge tone="mute">{t('موقوف', 'Off')}</Badge>}</h2><Button small onClick={() => { setFind(''); set(l) }}>{t('تعديل', 'Edit')}</Button></div>
      <dl className="facts"><dt>{t('الحجر', 'Stone')}</dt><dd>{pct(l.stonePct)}</dd><dt>{t('الشغل', 'Work')}</dt><dd>{pct(l.workPct)}</dd><dt>{t('القطع', 'Fittings')}</dt><dd>{pct(l.itemsPct)}</dd><dt>{t('أسعار ثابتة', 'Fixed prices')}</dt><dd>{Object.keys(l.groupPrices).length}</dd><dt>{t('الزبائن', 'Customers')}</dt><dd>{l.customerIds.length}</dd></dl></section>)}</div> : <Empty>{t('كل الزبائن على الأسعار الأساسية.', 'Every customer pays the base prices.')}</Empty>}</Loaded>
    {f && cat.data && <Form wide title={tx(f.name) || t('قائمة جديدة', 'New price list')} busy={busy} onClose={() => set(null)} onSave={() => save(() => api('lists.save', f))}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><NumField label={t('فرق سعر الحجر', 'Stone price difference')} suffix="%" value={f.stonePct} onChange={stonePct => up({ stonePct })} /><NumField label={t('فرق سعر الشغل', 'Work price difference')} suffix="%" value={f.workPct} onChange={workPct => up({ workPct })} /><NumField label={t('فرق سعر القطع', 'Fittings price difference')} suffix="%" value={f.itemsPct} onChange={itemsPct => up({ itemsPct })} /></div>
      <Check label={t('فعّالة', 'Active')} value={f.active} onChange={active => up({ active })} />
      <h3>{t('سعر ثابت لفئات محددة', 'Fixed price for some groups')}</h3><p className="muted">{t('الفئة اللي إلها سعر ثابت ما بتاخد نسبة الحجر.', 'A group with a fixed price ignores the stone percentage.')}</p>
      {cat.data.materials.flatMap(m => m.groups.map(g => { const fixed = f.groupPrices[g.id]; return <div key={g.id} className="raterow"><Check label={`${tx(m.name)}: ${tx(g.name)} (${money(g.perM2)})`} value={fixed !== undefined} onChange={on => { const next = { ...f.groupPrices }; if (on) next[g.id] = g.perM2; else delete next[g.id]; up({ groupPrices: next }) }} />{fixed !== undefined && <MoneyField label={t('سعر المتر المربع', 'Price per m²')} value={fixed} onChange={n => up({ groupPrices: { ...f.groupPrices, [g.id]: n } })} />}</div> }))}
      <h3>{t('زبائن هالقائمة', 'Customers on this list')}</h3><input type="search" aria-label={t('دوّر على زبون', 'Find a customer')} placeholder={t('دوّر على زبون لتضيفه', 'Find a customer to add')} value={find} onChange={e => setFind(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} />
      {people.map(p => <Check key={p.id} label={p.name} value={f.customerIds.includes(p.id)} onChange={on => up({ customerIds: on ? [...f.customerIds, p.id] : f.customerIds.filter(x => x !== p.id) })} />)}
    </Form>}
  </Page>
}

export function TemplatesPage() {
  const { t, tx, settings } = useApp()
  const { api, cat, busy, save } = useEditor()
  const [f, set] = useState<Draft<Template> | null>(null)
  return <Page title={t('أشكال جاهزة', 'Ready shapes')} sub={t('رسومات بيبدأ منها البائع والزبون على الموقع.', 'Drawings that sellers, and visitors on the site, can start from.')} actions={<Button kind="main" disabled={!cat.data} onClick={() => set({ name: EMPTY, isPublic: true, pieces: defaultInput(cat.data!)?.pieces ?? [] })}><Icon name="plus" />{t('شكل', 'Shape')}</Button>}>
    <Loaded from={cat}>{c => <div className="stonecards">{c.templates.map(x => { const i = defaultInput(c, x.pieces); return <article key={x.id}><div className="pic">{i && <CounterPicture input={i} cat={c} />}</div><div><h2>{tx(x.name)}</h2><small>{x.isPublic ? t('ظاهر بالموقع', 'On the public site') : t('للموظفين بس', 'Staff only')}</small><div className="row"><Button small onClick={() => set(x)}>{t('تعديل', 'Edit')}</Button><Button small kind="danger" disabled={busy} onClick={() => save(() => api('templates.remove', { id: x.id }))}>{t('حذف', 'Delete')}</Button></div></div></article> })}</div>}</Loaded>
    {f && cat.data && <Form wide title={tx(f.name) || t('شكل جديد', 'New shape')} busy={busy || !f.pieces.length} onClose={() => set(null)} onSave={() => save(() => api('templates.save', f))}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => set({ ...f, name })} /></div><Check label={t('ظاهر بالموقع العام', 'Shown on the public site')} value={f.isPublic} onChange={isPublic => set({ ...f, isPublic })} />
      <TemplateBoard cat={cat.data} pieces={f.pieces} unit={settings!.unit} onChange={pieces => set({ ...f, pieces })} /></Form>}
  </Page>
}
function TemplateBoard({ cat, pieces, unit, onChange }: { cat: Catalog; pieces: Template['pieces']; unit: 'cm' | 'm' | 'mm' | 'in'; onChange(p: Template['pieces']): void }) {
  const { t } = useApp()
  const input = useMemo<CounterInput | null>(() => { const i = defaultInput(cat); return i && { ...i, pieces } }, [cat, pieces])
  const s = useStone(cat, input ?? { materialId: '', colorId: '', pieces, layout: {} })
  return input ? <Board input={input} cat={cat} material={s.material as Material} color={s.color} photo={s.photo} unit={unit} onChange={i => onChange(i.pieces)} /> : <Empty>{t('ضيف حجر أول.', 'Add a stone first.')}</Empty>
}
