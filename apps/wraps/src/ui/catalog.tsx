import { randomId, type Supplier } from '@sys/core'
import { Badge, Button, Check, Empty, Icon, Loaded, Modal, MoneyField, NumField, LengthField, Page, Pick, Rows, TextField, TextPair, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState, type ReactNode } from 'react'
import type { WrapMethods } from '../system'
import { BODIES, FINISHES, GLASS, PANELS, PATTERNS, SERVICES, partsOf, type Body, type CarClass, type CarModel, type Design, type Extra, type Film, type Package, type Part, type Pattern, type Rules, type Service } from '../system/catalog'
import { FINISH, PART, SERVICE } from '../system/engine'
import { CarArt } from './art'
import { forgetCatalog, useCatalog } from './line'

const EMPTY = { ar: '', en: '' }
type Draft<T> = Omit<T, 'id' | 'companyId'> & { id?: string }
const BODY: Record<Body, { ar: string; en: string }> = { hatch: { ar: 'هاتشباك', en: 'Hatchback' }, sedan: { ar: 'سيدان', en: 'Sedan' }, coupe: { ar: 'كوبيه', en: 'Coupe' }, suv: { ar: 'جيب', en: 'SUV' }, pickup: { ar: 'بيك أب', en: 'Pickup' }, van: { ar: 'فان', en: 'Van' } }
const PATTERN: Record<Pattern, { ar: string; en: string }> = { stripes: { ar: 'خطين بالنص', en: 'Centre stripes' }, side: { ar: 'خط جانبي', en: 'Side line' }, twotone: { ar: 'لونين', en: 'Two-tone' }, geo: { ar: 'مثلثات', en: 'Shards' }, wave: { ar: 'موجة', en: 'Wave' } }

/** Catalog, suppliers and one save-and-refresh for the catalog screens. */
function useEditor() {
  const api = useApi<WrapMethods>()
  const { t } = useApp()
  const cat = useCatalog()
  const suppliers = useLoad(() => api('suppliers.list', {}), [])
  const { busy, act } = useAction()
  return { api, cat, suppliers: suppliers.data ?? [], busy, save: (fn: () => Promise<unknown>) => act(async () => { await fn(); forgetCatalog(); await cat.reload() }, t('انحفظ', 'Saved')) }
}
function Form({ title, wide, busy, onClose, onSave, children }: { title: string; wide?: boolean; busy: boolean; onClose(): void; onSave(): unknown; children: ReactNode }) {
  const { t } = useApp()
  return <Modal wide={wide} title={title} onClose={onClose}><form onSubmit={e => { e.preventDefault(); void onSave() }}>{children}<footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>
}
const Off = () => { const { t } = useApp(); return <Badge tone="mute">{t('موقوف', 'Off')}</Badge> }
const useServices = () => { const { tx } = useApp(); return SERVICES.map(id => ({ id, label: tx(SERVICE[id]) })) }

// ---------- films and colours ----------
export function FilmsPage() {
  const { t, tx } = useApp()
  const { api, cat, suppliers, busy, save } = useEditor()
  const services = useServices()
  const [service, setService] = useState<Service>('wrap')
  const [f, set] = useState<Draft<Film> | null>(null)
  const up = (p: Partial<Film>) => set({ ...f!, ...p })
  const color = () => ({ id: randomId(), name: EMPTY, hex: '#7f868a', code: '', ...(f?.service === 'tint' && { vlt: 35 }) })
  const blank = (): Draft<Film> => ({ service, name: EMPTY, about: EMPTY, finish: 'gloss', clear: false, factorPct: 100, costPerM: 0, rollWidth: 1520, years: 5, supplierId: suppliers[0].id, active: true, isPublic: true, colors: [{ id: randomId(), name: EMPTY, hex: '#7f868a', code: '', ...(service === 'tint' && { vlt: 35 }) }] })
  return <Page title={t('الأفلام والألوان', 'Films and colours')} sub={t('كل فيلم إله معامل: 100% يعني السعر الأساسي لحجم السيارة.', 'Each film has a factor. 100% is the base price for the size of car.')} actions={<Button kind="main" disabled={!suppliers.length} onClick={() => set(blank())}><Icon name="plus" />{t('فيلم', 'Film')}</Button>}>
    <div className="filters"><div className="chips">{services.map(s => <button key={s.id} type="button" aria-pressed={service === s.id} onClick={() => setService(s.id)}>{s.label}</button>)}</div></div>
    <Loaded from={cat}>{c => { const films = c.films.filter(x => x.service === service); return films.length ? <div className="catgrid">{films.map(x => <article key={x.id} className={x.active ? '' : 'off'}>
      <CarArt look={{ body: 'sedan', paint: '#d9dcdc', coats: x.service === 'tint' ? [] : [{ color: x.colors[0].hex, finish: x.finish, clear: x.clear, parts: [...PANELS] }], tints: x.service === 'tint' ? [{ vlt: x.colors.at(-1)?.vlt ?? 20, parts: [...GLASS] }] : [] }} />
      <div><h3>{tx(x.name)} {!x.active && <Off />}</h3><small>{x.service === 'tint' ? '' : `${tx(FINISH[x.finish])} · `}{t('المعامل', 'Factor')} {x.factorPct}% · {suppliers.find(s => s.id === x.supplierId)?.name}</small><div className="dots">{x.colors.map(k => <i key={k.id} title={tx(k.name)} style={{ background: k.hex }} />)}</div><Button small onClick={() => set(x)}>{t('افتح وعدّل', 'Open and edit')}</Button></div></article>)}</div>
      : <Empty>{suppliers.length ? t('ضيف أول فيلم لهالخدمة ليطلع بالموقع.', 'Add the first film for this service to show it on the site.') : t('ضيف مورد أول، بعدين الأفلام.', 'Add a supplier first, then films.')}</Empty> }}</Loaded>
    {f && <Form wide title={tx(f.name) || t('فيلم جديد', 'New film')} busy={busy} onClose={() => set(null)} onSave={async () => { if (await save(() => api('films.save', f))) set(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextPair label={t('وصف قصير', 'Short description')} value={f.about} onChange={about => up({ about })} />
        <Pick label={t('الملمس', 'Finish')} value={f.finish} onChange={finish => up({ finish })} items={FINISHES.map(id => ({ id, label: tx(FINISH[id]) }))} /><Pick label={t('المورد', 'Supplier')} value={f.supplierId} onChange={supplierId => up({ supplierId })} items={suppliers.map((s: Supplier) => ({ id: s.id, label: s.name }))} />
        <NumField label={t('معامل السعر', 'Price factor')} suffix="%" hint={t('100% هو السعر الأساسي', '100% is the base price')} value={f.factorPct} onChange={n => up({ factorPct: Math.round(n) })} /><MoneyField label={t('كلفة المتر من التوب', 'Cost per metre of roll')} value={f.costPerM} onChange={costPerM => up({ costPerM })} />
        <LengthField label={t('عرض التوب', 'Roll width')} value={f.rollWidth} onChange={rollWidth => up({ rollWidth })} /><NumField label={t('الكفالة', 'Warranty')} suffix={t('سنة', 'years')} value={f.years} onChange={n => up({ years: Math.round(n) })} /></div>
      <div className="row"><Check label={t('فعّال', 'Active')} value={f.active} onChange={active => up({ active })} /><Check label={t('ظاهر بالموقع العام', 'Shown on the public site')} value={f.isPublic} onChange={isPublic => up({ isPublic })} />{f.service !== 'tint' && <Check label={t('شفاف، بيضل لون السيارة', 'Clear, keeps the car’s colour')} value={f.clear} onChange={clear => up({ clear })} />}</div>
      <h3>{f.service === 'tint' ? t('الدرجات', 'Shades') : t('الألوان', 'Colours')}</h3>
      {f.colors.map((c, i) => { const ch = (p: object) => up({ colors: f.colors.map((x, k) => (k === i ? { ...x, ...p } : x)) }); return <div key={c.id} className="colorrow"><input type="color" aria-label={t('اللون', 'Colour')} value={c.hex} onChange={e => ch({ hex: e.target.value })} /><input aria-label={t('الاسم بالعربي', 'Arabic name')} placeholder="عربي" value={c.name.ar} onChange={e => ch({ name: { ...c.name, ar: e.target.value } })} /><input aria-label={t('الاسم بالإنكليزي', 'English name')} placeholder="English" value={c.name.en} onChange={e => ch({ name: { ...c.name, en: e.target.value } })} />
        <input aria-label={t('رقم اللون', 'Colour code')} placeholder={t('الرقم', 'Code')} dir="ltr" value={c.code} onChange={e => ch({ code: e.target.value })} />{f.service === 'tint' && <NumField label={t('ضو %', 'Light %')} value={c.vlt ?? 35} onChange={n => ch({ vlt: Math.round(n) })} />}<button type="button" className="iconbtn" aria-label={t('حذف اللون', 'Remove colour')} disabled={f.colors.length < 2} onClick={() => up({ colors: f.colors.filter((_, k) => k !== i) })}><Icon name="close" /></button></div> })}
      <Button small onClick={() => up({ colors: [...f.colors, color()] })}>{t('زيد لون', 'Add colour')}</Button></Form>}
  </Page>
}

// ---------- car sizes, models and price rules ----------
export function CarsPage() {
  const { t, tx, money } = useApp()
  const { api, cat, busy, save } = useEditor()
  const services = useServices()
  const [f, set] = useState<Draft<CarClass> | null>(null)
  const [m, setM] = useState<Draft<CarModel> | null>(null)
  const [bulk, setBulk] = useState<{ service: Service; pct: number } | null>(null)
  const [r, setR] = useState<Rules | null>(null)
  const [find, setFind] = useState('')
  const up = (p: Partial<CarClass>) => set({ ...f!, ...p })
  const sum = (keys: readonly Part[]) => Math.round(keys.reduce((n, k) => n + (r?.shares[k] ?? 0), 0) * 100) / 100
  const fine = r && Math.abs(sum(PANELS) - 100) < 0.05 && Math.abs(sum(GLASS) - 100) < 0.05
  return <Page title={t('أسعار السيارات', 'Car prices')} sub={t('سعر تغطية السيارة كاملة بفيلم معامله 100%.', 'The price of covering the whole car with a 100% film.')} actions={<><Button onClick={() => setBulk({ service: 'wrap', pct: 5 })}>{t('زيد أو نزّل الأسعار', 'Raise or lower prices')}</Button><Button disabled={!cat.data} onClick={() => setR(cat.data!.rules)}>{t('قواعد الحساب', 'Price rules')}</Button><Button kind="main" onClick={() => set({ name: EMPTY, body: 'sedan', order: cat.data?.classes.length ?? 0, base: { wrap: 0, ppf: 0, tint: 0 }, hours: { wrap: 30, ppf: 45, tint: 5 }, paintM2: 16, glassM2: 3 })}><Icon name="plus" />{t('حجم', 'Size')}</Button></>}>
    <Loaded from={cat}>{c => <>
      <div className="catgrid">{c.classes.map(k => <article key={k.id}><CarArt look={{ body: k.body, paint: '#c4cdcf', coats: [], tints: [] }} /><div><h3>{tx(k.name)}</h3><dl className="facts">{SERVICES.map(s => <div key={s} className="contents"><dt>{tx(SERVICE[s])}</dt><dd>{k.base[s] ? money(k.base[s]) : <Badge tone="warn">{t('بلا سعر', 'No price')}</Badge>}</dd></div>)}</dl><Button small onClick={() => set(k)}>{t('تعديل', 'Edit')}</Button></div></article>)}</div>
      <section className="panel spaced"><div className="row between"><h2>{t('موديلات السيارات', 'Car models')}</h2><div className="row"><input type="search" id="model-find" aria-label={t('بحث', 'Search')} placeholder={t('دوّر على موديل', 'Search models')} value={find} onChange={e => setFind(e.target.value)} /><Button disabled={!c.classes.length} onClick={() => setM({ make: '', model: '', classId: c.classes[0].id })}>{t('زيد موديل', 'Add model')}</Button></div></div>
        <Rows rows={c.models.filter(x => `${x.make} ${x.model}`.toLowerCase().includes(find.toLowerCase()))} head={[t('الماركة', 'Make'), t('الموديل', 'Model'), t('الحجم', 'Size'), '']} cells={x => [<bdi>{x.make}</bdi>, <bdi>{x.model}</bdi>, tx(c.classes.find(k => k.id === x.classId)?.name), <span className="row"><Button small onClick={() => setM(x)}>{t('تعديل', 'Edit')}</Button><Button small kind="danger" disabled={busy} onClick={() => save(() => api('models.remove', { id: x.id }))}>{t('حذف', 'Remove')}</Button></span>]} empty={<Empty>{t('الموديلات بتخلي الزبون يلاقي حجم سيارته بالاسم.', 'Models let customers find their size by name.')}</Empty>} /></section></>}</Loaded>
    {f && <Form wide title={tx(f.name) || t('حجم جديد', 'New size')} busy={busy} onClose={() => set(null)} onSave={async () => { if (await save(() => api('classes.save', f))) set(null) }}><div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><Pick label={t('الشكل بالرسم', 'Drawn as')} value={f.body} onChange={body => up({ body })} items={BODIES.map(id => ({ id, label: tx(BODY[id]) }))} /><NumField label={t('الترتيب', 'Order')} value={f.order} onChange={n => up({ order: Math.max(0, Math.round(n)) })} /></div>
      {SERVICES.map(s => <div key={s} className="grid2 chrow"><MoneyField label={`${tx(SERVICE[s])}: ${t('السعر الكامل', 'full price')}`} value={f.base[s]} onChange={n => up({ base: { ...f.base, [s]: n } })} /><NumField label={t('ساعات الشغل', 'Working hours')} value={f.hours[s]} onChange={n => up({ hours: { ...f.hours, [s]: n } })} /></div>)}
      <div className="grid2 chrow"><NumField label={t('مساحة الدهان', 'Painted area')} suffix="m²" value={f.paintM2} onChange={paintM2 => up({ paintM2 })} /><NumField label={t('مساحة الزجاج', 'Glass area')} suffix="m²" value={f.glassM2} onChange={glassM2 => up({ glassM2 })} /></div></Form>}
    {m && cat.data && <Form title={t('موديل', 'Model')} busy={busy} onClose={() => setM(null)} onSave={async () => { if (await save(() => api('models.save', m))) setM(null) }}><div className="grid2"><TextField label={t('الماركة', 'Make')} value={m.make} onChange={make => setM({ ...m, make })} required /><TextField label={t('الموديل', 'Model')} value={m.model} onChange={model => setM({ ...m, model })} required /><Pick label={t('الحجم', 'Size')} value={m.classId} onChange={classId => setM({ ...m, classId })} items={cat.data.classes.map(k => ({ id: k.id, label: tx(k.name) }))} /></div></Form>}
    {bulk && <Form title={t('زيد أو نزّل الأسعار', 'Raise or lower prices')} busy={busy || !bulk.pct} onClose={() => setBulk(null)} onSave={async () => { if (await save(() => api('classes.adjust', bulk))) setBulk(null) }}><div className="grid2"><Pick label={t('الخدمة', 'Service')} value={bulk.service} onChange={service => setBulk({ ...bulk, service })} items={services} /><NumField label={t('النسبة (بالناقص للتنزيل)', 'Percent (negative to lower)')} suffix="%" value={bulk.pct} onChange={pct => setBulk({ ...bulk, pct })} /></div><p className="muted">{t('بيتغير السعر الأساسي لكل الأحجام. العروض المحفوظة ما بتتغير.', 'This changes the base price of every size. Saved quotes do not change.')}</p></Form>}
    {r && <Form wide title={t('قواعد الحساب', 'Price rules')} busy={busy || !fine} onClose={() => setR(null)} onSave={async () => { const { id: _, companyId: __, ...x } = r; if (await save(() => api('rules.save', x))) setR(null) }}>
      <p className="muted">{t('حصة كل قطعة من السعر الكامل. مجموع قطع الدهان 100% ومجموع الزجاج 100%.', 'Each part’s share of the full price. Painted parts add up to 100%, and so does the glass.')}</p>
      {([PANELS, GLASS] as const).map((g, n) => <fieldset key={n}><legend>{n ? t('الزجاج', 'Glass') : t('الدهان', 'Paint')}: {sum(g)}%</legend><div className="grid2 tight">{g.map(p => <NumField key={p} label={tx(PART[p])} suffix="%" value={r.shares[p]} onChange={v => setR({ ...r, shares: { ...r.shares, [p]: v } })} />)}</div></fieldset>)}
      {!fine && <p className="problem">{t('المجموع لازم يكون 100%', 'Each total must be 100%')}</p>}
      <div className="grid2"><NumField label={t('زيادة اختيار قطعة قطعة', 'Added when parts are picked one by one')} suffix="%" value={r.customPct} onChange={customPct => setR({ ...r, customPct })} /><NumField label={t('شيل الفيلم القديم', 'Taking off an old film')} hint={t('من السعر الأساسي لنفس القطع', 'Of the base price for the same parts')} suffix="%" value={r.removalPct} onChange={removalPct => setR({ ...r, removalPct })} />
        <NumField label={t('هدر الفيلم', 'Film waste')} suffix="%" value={r.wastePct} onChange={wastePct => setR({ ...r, wastePct })} /><MoneyField label={t('كلفة ساعة الشغل', 'Cost of a working hour')} value={r.hourCost} onChange={hourCost => setR({ ...r, hourCost })} /><MoneyField label={t('قرّب السعر لأقرب', 'Round prices to')} value={r.step} onChange={step => setR({ ...r, step: Math.max(1, step) })} />
        <NumField label={t('نبّه إذا تظليل القدام أقل من', 'Warn when front tint is under')} suffix="%" value={r.legalVlt} onChange={legalVlt => setR({ ...r, legalVlt })} /></div></Form>}
  </Page>
}

// ---------- packages, designs and extras ----------
export function OffersPage() {
  const { t, tx, money } = useApp()
  const { api, cat, busy, save } = useEditor()
  const services = useServices()
  const [p, setP] = useState<Draft<Package> | null>(null)
  const [d, setD] = useState<Draft<Design> | null>(null)
  const [x, setX] = useState<Draft<Extra> | null>(null)
  return <Page title={t('الباقات والتصاميم', 'Packages and designs')}><Loaded from={cat}>{c => <>
    <section className="panel"><div className="row between"><h2>{t('الباقات', 'Packages')}</h2><Button onClick={() => setP({ service: 'wrap', name: EMPTY, about: EMPTY, parts: ['hood'], pricePct: null, active: true })}><Icon name="plus" />{t('باقة', 'Package')}</Button></div>
      <Rows rows={c.packages} head={[t('الباقة', 'Package'), t('الخدمة', 'Service'), t('القطع', 'Parts'), t('من السعر الكامل', 'Of full price'), '']} cells={k => [<>{tx(k.name)} {!k.active && <Off />}</>, tx(SERVICE[k.service]), k.parts.length === partsOf(k.service).length ? t('الكل', 'All') : k.parts.map(q => tx(PART[q])).join(t('، ', ', ')), `${k.pricePct ?? Math.round(k.parts.reduce((n, q) => n + c.rules.shares[q], 0) * 100) / 100}%`, <Button small onClick={() => setP(k)}>{t('تعديل', 'Edit')}</Button>]} empty={<Empty>{t('ضيف باقة ليختارها الزبون بنقرة.', 'Add a package customers can pick in one tap.')}</Empty>} /></section>
    <section className="panel"><div className="row between"><h2>{t('مكتبة التصاميم', 'Design library')}</h2><Button onClick={() => setD({ name: EMPTY, pattern: 'side', price: 0, cost: 0, active: true })}><Icon name="plus" />{t('تصميم', 'Design')}</Button></div>
      {c.designs.length ? <div className="catgrid">{c.designs.map(k => <article key={k.id} className={k.active ? '' : 'off'}><CarArt view={k.pattern === 'stripes' ? 'top' : 'side'} look={{ body: 'coupe', paint: '#d9dcdc', coats: [{ color: '#0d6470', finish: 'gloss', clear: false, parts: [...PANELS], pattern: k.pattern, accent: '#f2f3f1' }], tints: [] }} /><div><h3>{tx(k.name)} {!k.active && <Off />}</h3><small>{money(k.price)}</small><Button small onClick={() => setD(k)}>{t('تعديل', 'Edit')}</Button></div></article>)}</div> : <Empty>{t('التصاميم بتنحط فوق لون التغليف.', 'Designs go on top of the wrap colour.')}</Empty>}</section>
    <section className="panel"><div className="row between"><h2>{t('الإضافات', 'Extras')}</h2><Button onClick={() => setX({ name: EMPTY, services: ['wrap'], price: 0, cost: 0, active: true })}><Icon name="plus" />{t('إضافة', 'Extra')}</Button></div>
      <Rows rows={c.extras} head={[t('الإضافة', 'Extra'), t('مع', 'With'), t('السعر', 'Price'), '']} cells={k => [<>{tx(k.name)} {!k.active && <Off />}</>, k.services.map(s => tx(SERVICE[s])).join(t('، ', ', ')), money(k.price), <Button small onClick={() => setX(k)}>{t('تعديل', 'Edit')}</Button>]} empty={<Empty>{t('متل طبقة سيراميك أو حماية الأضوية.', 'Such as ceramic coating or headlight film.')}</Empty>} /></section></>}</Loaded>
    {p && <Form wide title={tx(p.name) || t('باقة جديدة', 'New package')} busy={busy || !p.parts.length} onClose={() => setP(null)} onSave={async () => { if (await save(() => api('packages.save', p))) setP(null) }}><div className="grid2"><TextPair label={t('الاسم', 'Name')} value={p.name} onChange={name => setP({ ...p, name })} /><TextPair label={t('وصف قصير', 'Short description')} value={p.about} onChange={about => setP({ ...p, about })} /><Pick label={t('الخدمة', 'Service')} value={p.service} onChange={service => setP({ ...p, service, parts: [] })} items={services} /></div>
      <fieldset><legend>{t('القطع', 'Parts')}</legend><div className="chips parts">{partsOf(p.service).map(q => <button key={q} type="button" aria-pressed={p.parts.includes(q)} onClick={() => setP({ ...p, parts: p.parts.includes(q) ? p.parts.filter(z => z !== q) : [...p.parts, q] })}>{tx(PART[q])}</button>)}</div></fieldset>
      <Check label={t('سعر خاص بدل مجموع القطع', 'Own price instead of the sum of its parts')} value={p.pricePct !== null} onChange={on => setP({ ...p, pricePct: on ? 50 : null })} />{p.pricePct !== null && <NumField label={t('من السعر الكامل', 'Of the full price')} suffix="%" value={p.pricePct} onChange={pricePct => setP({ ...p, pricePct })} />}<Check label={t('فعّالة', 'Active')} value={p.active} onChange={active => setP({ ...p, active })} /></Form>}
    {d && <Form title={tx(d.name) || t('تصميم جديد', 'New design')} busy={busy} onClose={() => setD(null)} onSave={async () => { if (await save(() => api('designs.save', d))) setD(null) }}><div className="grid2"><TextPair label={t('الاسم', 'Name')} value={d.name} onChange={name => setD({ ...d, name })} /><Pick label={t('الرسمة', 'Pattern')} value={d.pattern} onChange={pattern => setD({ ...d, pattern })} items={PATTERNS.map(id => ({ id, label: tx(PATTERN[id]) }))} /><MoneyField label={t('السعر', 'Price')} value={d.price} onChange={price => setD({ ...d, price })} /><MoneyField label={t('الكلفة', 'Cost')} value={d.cost} onChange={cost => setD({ ...d, cost })} /></div><Check label={t('فعّال', 'Active')} value={d.active} onChange={active => setD({ ...d, active })} /></Form>}
    {x && <Form title={tx(x.name) || t('إضافة جديدة', 'New extra')} busy={busy || !x.services.length} onClose={() => setX(null)} onSave={async () => { if (await save(() => api('extras.save', x))) setX(null) }}><div className="grid2"><TextPair label={t('الاسم', 'Name')} value={x.name} onChange={name => setX({ ...x, name })} /><MoneyField label={t('السعر', 'Price')} value={x.price} onChange={price => setX({ ...x, price })} /><MoneyField label={t('الكلفة', 'Cost')} value={x.cost} onChange={cost => setX({ ...x, cost })} /></div><fieldset><legend>{t('مع أي خدمات', 'With which services')}</legend><div className="row">{services.map(s => <Check key={s.id} label={s.label} value={x.services.includes(s.id)} onChange={on => setX({ ...x, services: on ? [...x.services, s.id] : x.services.filter(z => z !== s.id) })} />)}</div></fieldset><Check label={t('فعّالة', 'Active')} value={x.active} onChange={active => setX({ ...x, active })} /></Form>}
  </Page>
}
