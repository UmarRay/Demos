import { randomId, type Text } from '@sys/core'
import { Badge, Button, Check, Empty, Icon, Loaded, Modal, MoneyField, NumField, Page, Pick, Rows, TextField, TextPair, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState, type ReactNode } from 'react'
import type { WindowMethods } from '../system'
import { KITS, ROLES, type Catalog, type Color, type Extra, type Glass, type HardwareSet, type Kit, type Part, type Per, type Profile, type ProfileSystem } from '../system/catalog'
import { KIT_NAMES } from '../system/engine'
import { ShapeIcon } from './designer'
import { forgetCatalog, useCatalog } from './line'

const EMPTY = { ar: '', en: '' }
const T = (ar: string, en: string): Text => ({ ar, en })
type Draft<X> = Omit<X, 'id' | 'companyId'> & { id?: string }
const PARTS: Record<Part, Text> = {
  frame: T('الحلق', 'Frame'), sash: T('الدرفة', 'Sash'), mullion: T('القاطع', 'Mullion'), bead: T('بيش الزجاج', 'Glazing bead'), doorSash: T('درفة الباب', 'Door sash'), meeting: T('لاقطة الدرفتين', 'Meeting profile'), threshold: T('عتبة الباب', 'Door threshold'), steel: T('حديد التقوية', 'Steel reinforcement'),
}
const NEEDED: Part[] = ['frame', 'sash', 'mullion', 'bead']

/** Catalog, suppliers and one save-and-refresh for the catalog and price screens. */
export function useEditor() {
  const api = useApi<WindowMethods>()
  const { t } = useApp()
  const cat = useCatalog()
  const suppliers = useLoad(() => api('suppliers.list', {}), []).data ?? []
  const { busy, act } = useAction()
  const refresh = async () => { forgetCatalog(); await cat.reload() }
  return { api, cat, suppliers, busy, act, refresh, save: (fn: () => Promise<unknown>) => act(async () => { await fn(); await refresh() }, t('انحفظ', 'Saved')) }
}
type Editor = ReturnType<typeof useEditor>
const Int = ({ onChange, ...p }: { label: string; value: number; onChange(n: number): void; suffix?: string; hint?: ReactNode }) => { const { t } = useApp(); return <NumField suffix={t('مم', 'mm')} {...p} onChange={n => onChange(Math.round(n))} /> }
const Form = ({ title, busy, onClose, onSave, children }: { title: string; busy: boolean; onClose(): void; onSave(): Promise<boolean>; children: ReactNode }) => {
  const { t } = useApp()
  return <Modal wide title={title} onClose={onClose}><form onSubmit={async e => { e.preventDefault(); if (await onSave()) onClose() }}>{children}
    <footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>
}
const Supplied = ({ ed, value, onChange }: { ed: Editor; value: string; onChange(v: string): void }) => { const { t } = useApp(); return <Pick label={t('المورد', 'Supplier')} value={value} onChange={onChange} items={ed.suppliers.map(s => ({ id: s.id, label: s.name }))} /> }
const Flags = ({ value: f, up, pub = true }: { value: { active: boolean; isPublic?: boolean }; up(p: object): void; pub?: boolean }) => { const { t } = useApp(); return <div className="row"><Check label={t('فعّال', 'Active')} value={f.active} onChange={active => up({ active })} />{pub && <Check label={t('ظاهر للزبائن والوكلاء', 'Shown to customers and dealers')} value={!!f.isPublic} onChange={isPublic => up({ isPublic })} />}</div> }
const Fits = ({ cat, ids, onChange }: { cat: Catalog; ids: string[]; onChange(ids: string[]): void }) => { const { t, tx } = useApp(); return <fieldset><legend>{t('لأي أنظمة', 'For which systems')}</legend><div className="row">{cat.systems.map(s => <Check key={s.id} label={tx(s.name)} value={ids.includes(s.id)} onChange={on => onChange(on ? [...ids, s.id] : ids.filter(x => x !== s.id))} />)}</div></fieldset> }
const Off = ({ on }: { on: boolean }) => { const { t } = useApp(); return on ? null : <Badge tone="mute">{t('موقوف', 'Off')}</Badge> }

const TABS = [['systems', T('الأنظمة', 'Systems')], ['glass', T('الزجاج والبانيلات', 'Glass and panels')], ['colors', T('الألوان', 'Colours')], ['hardware', T('الإكسسوار', 'Hardware')], ['extras', T('الإضافات', 'Extras')]] as const
export function CatalogPage() {
  const { t, tx } = useApp()
  const ed = useEditor()
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('systems')
  const View = { systems: Systems, glass: GlassTab, colors: Colors, hardware: Hardware, extras: Extras }[tab]
  return <Page title={t('الأنظمة والمواد', 'Systems and materials')} sub={t('حط كلفة المواد عليك، وسعر البيع بيطلع من نسب الربح بصفحة التسعير.', 'Enter what material costs you. Selling prices follow from the markups on the pricing page.')}>
    <div className="chips tabbar" role="group" aria-label={t('أقسام الكتالوج', 'Catalog sections')}>{TABS.map(([id, name]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{tx(name)}</button>)}</div>
    <Loaded from={ed.cat}>{cat => ed.suppliers.length ? <View ed={ed} cat={cat} /> : <Empty>{t('ضيف مورد أول، بعدين المواد.', 'Add a supplier first, then materials.')}</Empty>}</Loaded>
  </Page>
}
const Bar = ({ about, add, label }: { about: string; add(): void; label: string }) => <div className="row between tabhead"><p className="muted">{about}</p><Button kind="main" onClick={add}><Icon name="plus" />{label}</Button></div>

const blankProfile = (): Profile => ({ code: '', name: EMPTY, face: 70, cost: 0, kg: 1 })
const blankSystem = (supplierId: string): Draft<ProfileSystem> => ({
  name: EMPTY, about: EMPTY, material: 'pvc', kind: 'casement', supplierId, active: true, isPublic: true, profiles: { frame: blankProfile(), sash: blankProfile(), mullion: blankProfile(), bead: { ...blankProfile(), face: 20 } },
  depth: 70, uf: 1.3, rwMax: 42, overlap: 8, bite: 14, weld: 3, tenon: 6, bar: 6000, saw: 4, gasket: 0, glassMin: 20, glassMax: 40, minW: 400, maxW: 4000, minH: 400, maxH: 2500, minSashW: 400, maxSashW: 1100, minSashH: 400, maxSashH: 2300,
})
function Systems({ ed, cat }: { ed: Editor; cat: Catalog }) {
  const { t, tx, money } = useApp()
  const [f, set] = useState<Draft<ProfileSystem> | null>(null)
  const up = (p: Partial<ProfileSystem>) => set({ ...f!, ...p })
  const part = (k: Part, p?: Partial<Profile>) => { const all = { ...f!.profiles }; if (p) all[k] = { ...(all[k] ?? blankProfile()), ...p }; else delete (all as Partial<typeof all>)[k]; up({ profiles: all }) }
  const mm = (k: 'depth' | 'overlap' | 'bite' | 'weld' | 'tenon' | 'bar' | 'saw' | 'minW' | 'maxW' | 'minH' | 'maxH' | 'minSashW' | 'maxSashW' | 'minSashH' | 'maxSashH', label: string, hint?: string) => <Int label={label} hint={hint} value={f![k]} onChange={n => up({ [k]: n })} />
  return <><Bar about={t('كل نظام له بروفيلاته وحدوده وقياسات القص.', 'Each system has its own profiles, limits and cutting sizes.')} add={() => set(blankSystem(ed.suppliers[0].id))} label={t('نظام', 'System')} />
    <div className="catgrid">{cat.systems.map(s => <article key={s.id} className={s.active ? '' : 'off'}>{cat.colors.some(c => c.systemIds.includes(s.id)) && <ShapeIcon cat={cat} systemId={s.id} shape={s.kind === 'sliding' ? 'slide2' : 'two'} />}
      <div><h3>{tx(s.name)} <Off on={s.active} /></h3><small>{s.material === 'pvc' ? 'PVC' : t('ألمنيوم', 'Aluminium')} · {t('عمق', 'depth')} {s.depth} {t('مم', 'mm')} · <span dir="ltr">Uf {s.uf}</span></small><small>{tx(s.profiles.frame.name)}: {money(s.profiles.frame.cost)} / {t('م', 'm')}</small><Button small onClick={() => set(s)}>{t('افتح وعدّل', 'Open and edit')}</Button></div></article>)}</div>
    {f && <Form title={tx(f.name) || t('نظام جديد', 'New system')} busy={ed.busy} onClose={() => set(null)} onSave={() => ed.save(() => ed.api('systems.save', f))}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextPair label={t('وصف قصير', 'Short description')} value={f.about} onChange={about => up({ about })} />
        <Pick label={t('المادة', 'Material')} value={f.material} onChange={material => up({ material })} items={[{ id: 'pvc', label: 'PVC' }, { id: 'alu', label: t('ألمنيوم', 'Aluminium') }]} /><Pick label={t('النوع', 'Type')} value={f.kind} onChange={kind => up({ kind })} items={[{ id: 'casement', label: t('مفصلي (فتح وقلب وأبواب)', 'Hinged windows and doors') }, { id: 'sliding', label: t('سحّاب', 'Sliding') }]} /><Supplied ed={ed} value={f.supplierId} onChange={supplierId => up({ supplierId })} /></div>
      <Flags value={f} up={up} />
      <h3>{t('البروفيلات', 'Profiles')}</h3>
      {ROLES.map(k => { const p = f.profiles[k]; return <fieldset key={k} className="part"><legend>{NEEDED.includes(k) ? tx(PARTS[k]) : <Check label={tx(PARTS[k])} value={!!p} onChange={on => part(k, on ? {} : undefined)} />}</legend>
        {p && <div className="grid2 tight"><TextField label={t('الكود', 'Code')} dir="ltr" required maxLength={40} value={p.code} onChange={code => part(k, { code })} /><TextPair label={t('الاسم', 'Name')} value={p.name} onChange={name => part(k, { name })} /><Int label={t('العرض الظاهر', 'Visible width')} value={p.face} onChange={face => part(k, { face })} /><MoneyField label={t('كلفة المتر', 'Cost per metre')} value={p.cost} onChange={cost => part(k, { cost })} /><NumField label={t('وزن المتر', 'Weight per metre')} suffix="kg" value={p.kg} onChange={kg => part(k, { kg })} /></div>}</fieldset> })}
      <h3>{t('الحدود المسموحة', 'Limits')}</h3>
      <div className="grid2 tight">{mm('minW', t('أقل عرض', 'Smallest width'))}{mm('maxW', t('أكبر عرض', 'Largest width'))}{mm('minH', t('أقل ارتفاع', 'Smallest height'))}{mm('maxH', t('أكبر ارتفاع', 'Largest height'))}{mm('minSashW', t('أقل عرض درفة', 'Smallest sash width'))}{mm('maxSashW', t('أكبر عرض درفة', 'Largest sash width'))}{mm('minSashH', t('أقل ارتفاع درفة', 'Smallest sash height'))}{mm('maxSashH', t('أكبر ارتفاع درفة', 'Largest sash height'))}
        <NumField label={t('أقل سماكة زجاج', 'Thinnest glass')} suffix={t('مم', 'mm')} value={f.glassMin} onChange={glassMin => up({ glassMin })} /><NumField label={t('أكبر سماكة زجاج', 'Thickest glass')} suffix={t('مم', 'mm')} value={f.glassMax} onChange={glassMax => up({ glassMax })} /></div>
      <h3>{t('القص والعزل', 'Cutting and insulation')}</h3>
      <div className="grid2 tight">{mm('bar', t('طول البار', 'Stock bar length'))}{mm('saw', t('سماكة المنشار', 'Saw cut'))}{mm('weld', t('زيادة اللحام لكل طرف', 'Weld allowance per end'))}{mm('tenon', t('زيادة القاطع لكل طرف', 'Mullion allowance per end'))}{mm('overlap', t('ركوب الدرفة على الحلق', 'Sash overlap on frame'))}{mm('bite', t('دخول الزجاج بالبروفيل', 'Glass depth in profile'))}{mm('depth', t('عمق البروفيل', 'Profile depth'))}
        <NumField label={t('عزل البروفيل Uf', 'Frame insulation, Uf')} suffix="W/m²K" value={f.uf} onChange={uf => up({ uf })} /><NumField label={t('أعلى عزل صوت', 'Best sound value')} suffix="dB" value={f.rwMax} onChange={rwMax => up({ rwMax })} /><MoneyField label={t('كلفة متر الجلود', 'Gasket cost per metre')} value={f.gasket} onChange={gasket => up({ gasket })} /></div>
    </Form>}</>
}

function GlassTab({ ed, cat }: { ed: Editor; cat: Catalog }) {
  const { t, tx, money } = useApp()
  const [f, set] = useState<Draft<Glass> | null>(null)
  const up = (p: Partial<Glass>) => set({ ...f!, ...p })
  const num = (k: 'mm' | 'kg' | 'ug' | 'psi' | 'rw' | 'maxM2', label: string, suffix: string) => <NumField label={label} suffix={suffix} value={f![k]} onChange={n => up({ [k]: n })} />
  return <><Bar about={t('قيم العزل من شهادة المورد، ومنها بينحسب عزل الشباك كامل.', 'Insulation values come from the supplier’s certificate and feed the whole-window result.')} add={() => set({ code: '', name: EMPTY, kind: 'glass', build: '4-16-4', mm: 24, kg: 20, ug: 1.1, psi: 0.06, rw: 32, cost: 0, maxM2: 4, safety: false, hex: '#bcdde6', supplierId: ed.suppliers[0].id, active: true, isPublic: true })} label={t('زجاج أو بانيل', 'Glass or panel')} />
    <Rows head={[t('الاسم', 'Name'), t('التركيب', 'Build'), t('السماكة', 'Thickness'), 'Ug', 'Rw', t('كلفة المتر المربع', 'Cost per m²'), '']} rows={cat.glass} empty={<Empty>{t('ضيف أول زجاج.', 'Add the first glass.')}</Empty>}
      cells={g => [<><i className="dot" style={{ background: g.hex }} />{tx(g.name)} {g.safety && <Badge tone="good">{t('أمان', 'Safety')}</Badge>} <Off on={g.active} /></>, <span dir="ltr">{g.build}</span>, `${g.mm} ${t('مم', 'mm')}`, g.ug, `${g.rw} dB`, money(g.cost), <Button small onClick={() => set(g)}>{t('تعديل', 'Edit')}</Button>]} />
    {f && <Form title={tx(f.name) || t('زجاج جديد', 'New glass')} busy={ed.busy} onClose={() => set(null)} onSave={() => ed.save(() => ed.api('glass.save', f))}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextField label={t('الكود', 'Code')} dir="ltr" required value={f.code} onChange={code => up({ code })} /><Pick label={t('النوع', 'Type')} value={f.kind} onChange={kind => up({ kind })} items={[{ id: 'glass', label: t('زجاج', 'Glass') }, { id: 'panel', label: t('بانيل', 'Panel') }]} /><TextField label={t('التركيب', 'Build')} dir="ltr" value={f.build} onChange={build => up({ build })} /><Supplied ed={ed} value={f.supplierId} onChange={supplierId => up({ supplierId })} /><MoneyField label={t('كلفة المتر المربع', 'Cost per m²')} value={f.cost} onChange={cost => up({ cost })} />
        {num('mm', t('السماكة', 'Thickness'), t('مم', 'mm'))}{num('kg', t('وزن المتر المربع', 'Weight per m²'), 'kg')}{num('maxM2', t('أكبر لوح', 'Largest pane'), 'm²')}{num('ug', t('عزل الحرارة Ug', 'Insulation, Ug'), 'W/m²K')}{num('psi', t('الجسر الحراري للحافة', 'Edge loss, psi'), 'W/mK')}{num('rw', t('عزل الصوت Rw', 'Sound, Rw'), 'dB')}</div>
      <div className="row"><Check label={t('زجاج أمان، بيصلح للأبواب', 'Safety glass, allowed in doors')} value={f.safety} onChange={safety => up({ safety })} /><label className="check"><input type="color" value={f.hex} onChange={e => up({ hex: e.target.value })} /><span>{t('لونه بالرسم', 'Colour in drawings')}</span></label></div><Flags value={f} up={up} /></Form>}</>
}

function Colors({ ed, cat }: { ed: Editor; cat: Catalog }) {
  const { t, tx } = useApp()
  const [f, set] = useState<Draft<Color> | null>(null)
  const up = (p: Partial<Color>) => set({ ...f!, ...p })
  return <><Bar about={t('الزيادة نسبة على سعر البروفيل، لجهة وحدة أو للجهتين.', 'The surcharge is a percentage on profiles, for one side or both.')} add={() => set({ code: '', name: EMPTY, hex: '#777777', one: 0, both: 0, systemIds: cat.systems.map(s => s.id), active: true })} label={t('لون', 'Colour')} />
    <Rows head={[t('اللون', 'Colour'), t('الكود', 'Code'), t('جهة وحدة', 'One side'), t('الجهتين', 'Both sides'), t('الأنظمة', 'Systems'), '']} rows={cat.colors} empty={<Empty>{t('ضيف أول لون.', 'Add the first colour.')}</Empty>}
      cells={c => [<><i className="dot" style={{ background: c.hex }} />{tx(c.name)} <Off on={c.active} /></>, c.code, `+${c.one}%`, `+${c.both}%`, c.systemIds.map(id => tx(cat.systems.find(s => s.id === id)?.name)).filter(Boolean).join(t('، ', ', ')), <Button small onClick={() => set(c)}>{t('تعديل', 'Edit')}</Button>]} />
    {f && <Form title={tx(f.name) || t('لون جديد', 'New colour')} busy={ed.busy} onClose={() => set(null)} onSave={() => ed.save(() => ed.api('colors.save', f))}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextField label={t('الكود', 'Code')} dir="ltr" required pattern="[^\/\|]+" value={f.code} onChange={code => up({ code })} /><NumField label={t('زيادة جهة وحدة', 'Surcharge, one side')} suffix="%" value={f.one} onChange={one => up({ one })} /><NumField label={t('زيادة الجهتين', 'Surcharge, both sides')} suffix="%" value={f.both} onChange={both => up({ both })} /></div>
      <label className="check"><input type="color" value={f.hex} onChange={e => up({ hex: e.target.value })} /><span>{t('اللون بالرسم', 'Colour in drawings')}</span></label><Fits cat={cat} ids={f.systemIds} onChange={systemIds => up({ systemIds })} /><Flags value={f} up={up} pub={false} /></Form>}</>
}

function Hardware({ ed, cat }: { ed: Editor; cat: Catalog }) {
  const { t, tx, money } = useApp()
  const [f, set] = useState<Draft<HardwareSet> | null>(null)
  const up = (p: Partial<HardwareSet>) => set({ ...f!, ...p })
  const kit = (k: Kit, p?: object) => { const old = f!.kits.find(x => x.kit === k); up({ kits: p ? (old ? f!.kits.map(x => (x === old ? { ...x, ...p } : x)) : [...f!.kits, { kit: k, code: '', cost: 0, maxKg: 100, maxW: 1100, maxH: 2300, ...p }]) : f!.kits.filter(x => x !== old) }) }
  return <><Bar about={t('كل مجموعة فيها طقم لكل طريقة فتح، مع الوزن والمقاس اللي بيحمله.', 'Each set holds one kit per opening type, with the weight and size it carries.')} add={() => set({ name: EMPTY, supplierId: ed.suppliers[0].id, systemIds: [], active: true, isPublic: true, kits: [] })} label={t('مجموعة', 'Set')} />
    <div className="split">{cat.hardware.map(h => <section key={h.id} className="panel"><div className="row between"><h2>{tx(h.name)} <Off on={h.active} /></h2><Button small onClick={() => set(h)}>{t('تعديل', 'Edit')}</Button></div><small>{h.systemIds.map(id => tx(cat.systems.find(s => s.id === id)?.name)).join(t('، ', ', '))}</small><ul className="feed">{h.kits.map(k => <li key={k.kit}><div>{tx(KIT_NAMES[k.kit])}<small><bdi>{k.code}</bdi> · {t('لحد', 'up to')} {k.maxKg} {t('كغ', 'kg')}</small></div><b>{money(k.cost)}</b></li>)}</ul></section>)}</div>
    {f && <Form title={tx(f.name) || t('مجموعة جديدة', 'New set')} busy={ed.busy} onClose={() => set(null)} onSave={() => ed.save(() => ed.api('hardware.save', f))}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><Supplied ed={ed} value={f.supplierId} onChange={supplierId => up({ supplierId })} /></div><Fits cat={cat} ids={f.systemIds} onChange={systemIds => up({ systemIds })} /><Flags value={f} up={up} />
      {KITS.map(k => { const x = f.kits.find(y => y.kit === k); return <fieldset key={k} className="part"><legend><Check label={tx(KIT_NAMES[k])} value={!!x} onChange={on => kit(k, on ? {} : undefined)} /></legend>{x && <div className="grid2 tight"><TextField label={t('الكود', 'Code')} dir="ltr" required value={x.code} onChange={code => kit(k, { code })} /><MoneyField label={t('الكلفة', 'Cost')} value={x.cost} onChange={cost => kit(k, { cost })} /><NumField label={t('أقصى وزن للدرفة', 'Sash weight up to')} suffix="kg" value={x.maxKg} onChange={maxKg => kit(k, { maxKg })} /><Int label={t('أكبر عرض درفة', 'Largest sash width')} value={x.maxW} onChange={maxW => kit(k, { maxW })} /><Int label={t('أكبر ارتفاع درفة', 'Largest sash height')} value={x.maxH} onChange={maxH => kit(k, { maxH })} /></div>}</fieldset> })}</Form>}</>
}

function Extras({ ed, cat }: { ed: Editor; cat: Catalog }) {
  const { t, tx, money } = useApp()
  const [f, set] = useState<Draft<Extra> | null>(null)
  const up = (p: Partial<Extra>) => set({ ...f!, ...p })
  const per: Record<Per, string> = { item: t('للقطعة', 'each'), mWidth: t('لمتر العرض', 'per metre of width'), m2: t('للمتر المربع', 'per m²'), mPerim: t('لمتر المحيط', 'per metre around') }
  const choice = (): Extra['choices'][number] => ({ id: randomId(), code: '', name: EMPTY, cost: 0, per: 'item', min: 0, maxW: 0, box: 0 })
  return <><Bar about={t('أباجور، منخل، حافة، تركيب: أي شي بينضاف على الشباك.', 'Shutters, screens, sills, fitting: anything added to a window.')} add={() => set({ name: EMPTY, supplierId: ed.suppliers[0].id, systemIds: cat.systems.map(s => s.id), required: false, choices: [choice()] })} label={t('إضافة', 'Extra')} />
    <div className="split">{cat.extras.map(o => <section key={o.id} className="panel"><div className="row between"><h2>{tx(o.name)}</h2><Button small onClick={() => set(o)}>{t('تعديل', 'Edit')}</Button></div><small>{o.required ? t('إجباري', 'Required') : t('اختياري', 'Optional')} · {o.systemIds.map(id => tx(cat.systems.find(s => s.id === id)?.name)).join(t('، ', ', '))}</small><ul className="feed">{o.choices.map(c => <li key={c.id}><div>{tx(c.name)}</div><b>{c.cost ? `${money(c.cost)} ${per[c.per]}` : t('بلا كلفة', 'No cost')}</b></li>)}</ul></section>)}</div>
    {f && <Form title={tx(f.name) || t('إضافة جديدة', 'New extra')} busy={ed.busy} onClose={() => set(null)} onSave={() => ed.save(() => ed.api('extras.save', f))}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><Supplied ed={ed} value={f.supplierId} onChange={supplierId => up({ supplierId })} /></div><Check label={t('لازم ينختار خيار', 'One choice is required')} value={f.required} onChange={required => up({ required })} /><Fits cat={cat} ids={f.systemIds} onChange={systemIds => up({ systemIds })} />
      {f.choices.map((x, i) => { const ch = (p: object) => up({ choices: f.choices.map((y, k) => (k === i ? { ...y, ...p } : y)) }); return <fieldset key={x.id} className="part"><legend>{t('الخيار', 'Choice')} {i + 1}</legend><div className="grid2 tight"><TextPair label={t('الاسم', 'Name')} value={x.name} onChange={name => ch({ name })} /><TextField label={t('كود المورد', 'Supplier code')} hint={t('فاضي إذا شغل من عندنا', 'Empty for our own work')} dir="ltr" value={x.code} onChange={code => ch({ code })} /><Pick label={t('كيف بينحسب', 'Charged')} value={x.per} onChange={p => ch({ per: p })} items={(Object.keys(per) as Per[]).map(id => ({ id, label: per[id] }))} /><MoneyField label={t('الكلفة', 'Cost')} value={x.cost} onChange={cost => ch({ cost })} /><NumField label={t('أقل كمية محسوبة', 'Smallest billed quantity')} value={x.min} onChange={min => ch({ min })} /><Int label={t('أقصى عرض', 'Up to width')} hint={t('صفر بلا حد', 'Zero for no limit')} value={x.maxW} onChange={maxW => ch({ maxW })} /><Int label={t('بياخد من الارتفاع', 'Takes from the height')} hint={t('متل علبة الأباجور', 'Such as a shutter box')} value={x.box} onChange={box => ch({ box })} /></div>{f.choices.length > 1 && <Button small kind="danger" onClick={() => up({ choices: f.choices.filter((_, k) => k !== i) })}>{t('حذف', 'Remove')}</Button>}</fieldset> })}
      <Button small onClick={() => up({ choices: [...f.choices, choice()] })}>{t('زيد خيار', 'Add choice')}</Button></Form>}</>
}
