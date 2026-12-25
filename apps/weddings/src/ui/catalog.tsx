import { addDays, dayOf, type Text } from '@sys/core'
import { Badge, Button, Check, Empty, Icon, Loaded, Modal, MoneyField, NumField, Page, Pick, TextField, TextPair, UNIT_OF, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState, type ReactNode } from 'react'
import type { WeddingMethods } from '../system'
import type { Bloom, Catalog, Design, DesignLook, Ingredient, Kind, Package, PackageItem, Rental, RentalLook, Rules, Section } from '../system/catalog'
import { priceLine } from '../system/engine'
import { DesignArt, RentalArt, StemArt } from './art'
import { ItemArt, RecipeEditor, forgetCatalog, stemsOf, useCatalog } from './line'
import { ImagesEditor, LaterEditor } from './panels'

const T = (ar: string, en: string): Text => ({ ar, en })
const EMPTY = T('', '')
export const SECTIONS: Record<Section, Text> = { personal: T('باقات شخصية', 'Personal flowers'), ceremony: T('المراسم', 'Ceremony'), reception: T('الاستقبال', 'Reception') }
const KINDS: Record<Kind, Text> = { flower: T('ورد', 'Flowers'), green: T('خضار', 'Greenery'), supply: T('مواد', 'Supplies') }
const BLOOMS: Record<Bloom, Text> = { rose: T('جوري', 'Rose'), peony: T('بيوني', 'Peony'), daisy: T('أقحوان', 'Daisy'), tulip: T('توليب', 'Tulip'), orchid: T('أوركيد', 'Orchid'), spray: T('زهر ناعم', 'Small blooms'), round: T('ورق مدوّر', 'Round leaves'), frond: T('ورق طويل', 'Long leaves'), candle: T('شمعة', 'Candle'), vase: T('مزهرية', 'Vase'), ribbon: T('شريط', 'Ribbon'), foam: T('علبة أو إسفنج', 'Box or foam') }
const LOOKS: Record<DesignLook, Text> = { bouquet: T('باقة', 'Bouquet'), boutonniere: T('وردة جاكيت', 'Buttonhole'), low: T('ورد طاولة واطي', 'Low centrepiece'), tall: T('ورد طاولة عالي', 'Tall centrepiece'), arch: T('قوس', 'Arch'), aisle: T('ورد ممشى', 'Aisle flowers'), garland: T('شريط ورد', 'Garland'), cake: T('ورد كيك', 'Cake flowers'), stage: T('كوشة', 'Stage') }
const PIECES: Record<RentalLook, Text> = { chair: T('كرسي', 'Chair'), frame: T('هيكل قوس', 'Arch frame'), stand: T('ستاند', 'Stand'), lantern: T('فانوس', 'Lantern'), table: T('طاولة', 'Table'), backdrop: T('خلفية', 'Backdrop') }
type Draft<R> = Omit<R, 'id' | 'companyId'> & { id?: string }
const list = <K extends string>(names: Record<K, Text>, tx: (x: Text) => string) => (Object.keys(names) as K[]).map(id => ({ id, label: tx(names[id]) }))

function useEditor() {
  const api = useApi<WeddingMethods>()
  const { t } = useApp()
  const cat = useCatalog()
  const { busy, act } = useAction()
  const save = (fn: () => Promise<unknown>) => act(async () => { await fn(); forgetCatalog(); await cat.reload() }, t('انحفظ', 'Saved'))
  return { api, cat, busy, save }
}
function Editor({ title, busy, onSave, onClose, children }: { title: string; busy: boolean; onSave(): Promise<boolean>; onClose(): void; children: ReactNode }) {
  const { t } = useApp()
  return <Modal wide title={title} onClose={onClose}><form onSubmit={async e => { e.preventDefault(); if (await onSave()) onClose() }}>{children}<footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer></form></Modal>
}
const Shown = ({ f, up, children }: { f: { active: boolean; isPublic: boolean }; up(p: object): void; children?: ReactNode }) => { const { t } = useApp(); return <div className="row"><Check label={t('فعّال', 'Active')} value={f.active} onChange={active => up({ active })} /><Check label={t('ظاهر بالموقع العام', 'Shown on the public site')} value={f.isPublic} onChange={isPublic => up({ isPublic })} />{children}</div> }

export function DesignsPage() {
  const { t, tx, money } = useApp()
  const { api, cat, busy, save } = useEditor()
  const [f, set] = useState<Draft<Design> | null>(null)
  const up = (p: Partial<Design>) => set({ ...f!, ...p })
  const line = (id: string) => ({ type: 'design' as const, designId: id, size: 'regular' as const, recipe: null, adjust: 0 })
  return <Page title={t('التصاميم والوصفات', 'Designs and recipes')} sub={t('السعر بينحسب من كلفة الوصفة، وأي تغيير بسعر الورد بيوصل للعروض الجديدة لحاله.', 'The price comes from the recipe, so a change in flower prices reaches new quotes by itself.')} actions={<Button kind="main" disabled={!cat.data?.ingredients.length} onClick={() => set({ name: EMPTY, about: EMPTY, section: 'reception', look: 'low', photo: '', recipe: [{ id: cat.data!.ingredients[0].id, qty: 10 }], mins: 30, times: 0, fixed: 0, active: true, isPublic: true, shop: false })}><Icon name="plus" />{t('تصميم', 'Design')}</Button>}>
    <Loaded from={cat}>{c => <>{(Object.keys(SECTIONS) as Section[]).map(sec => { const mine = c.designs.filter(d => d.section === sec); return mine.length > 0 && <section key={sec} className="shelf"><h2>{tx(SECTIONS[sec])}</h2><div className="catgrid">{mine.map(d => { const p = priceLine(c, line(d.id)); return <article key={d.id} className={d.active ? '' : 'off'}><ItemArt cat={c} kind="design" id={d.id} /><div><h3>{tx(d.name)} {!d.active && <Badge tone="mute">{t('موقوف', 'Off')}</Badge>}</h3><strong>{money(p.unitPrice)}</strong><small>{t('كلفة', 'Cost')} {money(p.unitCost)}{p.unitPrice > 0 && ` · ${t('ربح', 'margin')} ${Math.round(((p.unitPrice - p.unitCost) / p.unitPrice) * 100)}%`}</small>{p.problems.map((x, i) => <small key={i} className="problem">{tx(x)}</small>)}<Button small onClick={() => set(d)}>{t('افتح وعدّل', 'Open and edit')}</Button></div></article> })}</div></section> })}
      {!c.designs.length && <Empty>{c.ingredients.length ? t('ضيف أول تصميم.', 'Add your first design.') : t('ضيف الورد والمواد أول، بعدين التصاميم.', 'Add flowers and materials first, then designs.')}</Empty>}</>}</Loaded>
    {f && cat.data && (() => { const c = cat.data, id = f.id ?? '-', now = priceLine({ ...c, designs: [{ ...f, id, companyId: '' }] }, line(id)); return <Editor title={tx(f.name) || t('تصميم جديد', 'New design')} busy={busy} onClose={() => set(null)} onSave={() => save(() => api('designs.save', f))}>
      <div className="editor"><div>
        <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextPair label={t('وصف قصير', 'Short description')} value={f.about} onChange={about => up({ about })} /><Pick label={t('وين بيستخدم', 'Used for')} value={f.section} onChange={section => up({ section })} items={list(SECTIONS, tx)} /><Pick label={t('الشكل بالرسم', 'Drawn as')} value={f.look} onChange={look => up({ look })} items={list(LOOKS, tx)} /></div>
        <h3>{t('الوصفة لقطعة وحدة', 'Recipe for one piece')}</h3><RecipeEditor value={f.recipe} ingredients={c.ingredients} onChange={recipe => up({ recipe })} />
        <div className="grid2"><NumField label={t('وقت الشغل', 'Work time')} suffix={t('دقيقة', 'min')} value={f.mins} onChange={n => up({ mins: Math.max(0, Math.round(n)) })} /><NumField label={t('مضاعف خاص للكلفة', 'Own multiplier on cost')} suffix="×" hint={t('صفر: حسب قواعد التسعير', 'Zero: use the pricing rules')} value={f.times} onChange={times => up({ times })} /><MoneyField label={t('سعر ثابت', 'Set price')} hint={t('صفر: بينحسب من الوصفة', 'Zero: worked out from the recipe')} value={f.fixed} onChange={fixed => up({ fixed })} /></div>
        <ImagesEditor max={1} label={t('صورة حقيقية بدل الرسم (اختياري)', 'A real photo in place of the drawing (optional)')} value={f.photo ? [f.photo] : []} onChange={v => up({ photo: v[0] ?? '' })} />
        <Shown f={f} up={up}><Check label={t('بينباع مباشرة من المتجر', 'Sold directly in the online shop')} value={f.shop} onChange={shop => up({ shop })} /></Shown></div>
        <aside><DesignArt look={f.look} photo={f.photo} stems={stemsOf(f.recipe, c.ingredients)} /><p className="price">{money(now.unitPrice)}</p><p className="muted">{t('كلفة', 'Cost')} {money(now.unitCost)}</p></aside></div></Editor> })()}
  </Page>
}

export function IngredientsPage() {
  const { t, tx, money, lang } = useApp()
  const { api, cat, busy, save } = useEditor()
  const suppliers = useLoad(() => api('suppliers.list', {}), []).data ?? []
  const [f, set] = useState<Draft<Ingredient> | null>(null)
  const up = (p: Partial<Ingredient>) => set({ ...f!, ...p })
  const month = (m: number) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', { month: lang === 'ar' ? 'long' : 'short' }).format(new Date(2026, m - 1, 5))
  return <Page title={t('الورد والمواد', 'Flowers and materials')} sub={t('الكلفة والتلف والموسم وحجم الربطة. منها بيطلع سعر كل تصميم وقائمة الشراء.', 'Cost, waste, season and bunch size. Every design price and shopping list comes from here.')} actions={<Button kind="main" disabled={!suppliers.length} onClick={() => set({ name: EMPTY, kind: 'flower', look: 'rose', hex: '#e8a7a0', supplierId: suppliers[0].id, cost: 0, unit: 'stem', pack: 10, waste: 10, months: [], active: true })}><Icon name="plus" />{t('صنف', 'Item')}</Button>}>
    <Loaded from={cat}>{c => <>{(Object.keys(KINDS) as Kind[]).map(k => <section key={k} className="panel"><h2>{tx(KINDS[k])}</h2><ul className="stock">{c.ingredients.filter(g => g.kind === k).map(g => <li key={g.id} className={g.active ? '' : 'off'}><StemArt look={g.look} hex={g.hex} /><div><b>{tx(g.name)}</b><small>{suppliers.find(s => s.id === g.supplierId)?.name} · {t(`الربطة ${g.pack}`, `packs of ${g.pack}`)} · {t(`تلف ${g.waste}%`, `${g.waste}% waste`)}</small>{g.months.length > 0 && <small>{t('الموسم:', 'Season:')} {g.months.map(month).join(t('، ', ', '))}</small>}</div><strong>{money(g.cost)}<small>{tx(UNIT_OF[g.unit])}</small></strong><Button small onClick={() => set(g)}>{t('تعديل', 'Edit')}</Button></li>)}</ul></section>)}
      {!suppliers.length && <Empty>{t('ضيف مورد أول من صفحة الموردين.', 'Add a supplier first, on the Suppliers page.')}</Empty>}</>}</Loaded>
    {f && <Editor title={tx(f.name) || t('صنف جديد', 'New item')} busy={busy} onClose={() => set(null)} onSave={() => save(() => api('ingredients.save', f))}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><Pick label={t('النوع', 'Kind')} value={f.kind} onChange={kind => up({ kind })} items={list(KINDS, tx)} /><Pick label={t('المورد', 'Supplier')} value={f.supplierId} onChange={supplierId => up({ supplierId })} items={suppliers.map(s => ({ id: s.id, label: s.name }))} />
        <Pick label={t('الشكل بالرسم', 'Drawn as')} value={f.look} onChange={look => up({ look })} items={list(BLOOMS, tx)} /><div className="field"><label htmlFor="hex">{t('اللون', 'Colour')}</label><div className="row"><input id="hex" type="color" value={f.hex} onChange={e => up({ hex: e.target.value })} /><StemArt look={f.look} hex={f.hex} /></div></div>
        <MoneyField label={t('كلفة الوحدة علينا', 'What we pay per unit')} value={f.cost} onChange={cost => up({ cost })} /><Pick label={t('الوحدة', 'Unit')} value={f.unit} onChange={unit => up({ unit })} items={(['stem', 'pc', 'm'] as const).map(id => ({ id, label: tx(UNIT_OF[id]) }))} /><NumField label={t('كم وحدة بالربطة أو العلبة', 'Units in a bunch or box')} value={f.pack} onChange={n => up({ pack: Math.max(1, Math.round(n)) })} /><NumField label={t('التلف المتوقع', 'Expected waste')} suffix="%" value={f.waste} onChange={waste => up({ waste })} /></div>
      <fieldset><legend>{t('أشهر الموسم (بلا اختيار يعني طول السنة)', 'Season months (none means all year)')}</legend><div className="chips">{Array.from({ length: 12 }, (_, i) => i + 1).map(m => <button key={m} type="button" aria-pressed={f.months.includes(m)} onClick={() => up({ months: f.months.includes(m) ? f.months.filter(x => x !== m) : [...f.months, m].sort((a, b) => a - b) })}>{month(m)}</button>)}</div></fieldset>
      <Check label={t('فعّال', 'Active')} value={f.active} onChange={active => up({ active })} /></Editor>}
  </Page>
}

export function RentalsPage() {
  const { t, tx, money, has, date } = useApp()
  const { api, cat, busy, save } = useEditor()
  const today = dayOf(new Date())
  const [chosen, setDay] = useState('')
  // Opens on the next event, the first day when pieces are out.
  const next = useLoad(async () => (await api('events.list', { from: today, to: dayOf(addDays(new Date(), 120)) })).events.find(e => e.orderId && e.kind !== 'shop')?.date ?? today, [])
  const day = chosen || next.data || today
  const board = useLoad(() => api('rentals.board', { date: day }), [day])
  const [f, set] = useState<Draft<Rental> | null>(null)
  const up = (p: Partial<Rental>) => set({ ...f!, ...p })
  return <Page title={t('قطع التأجير', 'Rentals')} actions={has('catalog') && <Button kind="main" onClick={() => set({ name: EMPTY, about: EMPTY, look: 'chair', photo: '', stock: 1, price: 0, cost: 0, active: true, isPublic: true })}><Icon name="plus" />{t('قطعة', 'Piece')}</Button>}>
    <section className="panel"><div className="row between"><h2>{t('شو متوفر ليوم', 'What is free on')} {date(day)}</h2><input type="date" className="fit" aria-label={t('اختار اليوم', 'Choose the day')} value={day} onChange={e => e.target.value && setDay(e.target.value)} /></div>
      <Loaded from={board}>{b => <ul className="stockbars">{b.map(r => { const free = r.stock - r.booked, w = (n: number) => `${Math.min(100, (n / Math.max(r.stock, 1)) * 100)}%`; return <li key={r.id}><b>{tx(r.name)}</b><span className="meter"><i className="booked" style={{ width: w(r.booked) }} /><i className="pending" style={{ width: w(Math.min(r.pending, Math.max(0, free))) }} /></span><span className={free < r.pending || free < 0 ? 'problem' : ''}>{t(`متوفر ${Math.max(0, free)} من ${r.stock}`, `${Math.max(0, free)} of ${r.stock} free`)}{r.pending > 0 && <small>{t(`${r.pending} بعروض ناطرة جواب`, `${r.pending} in open quotes`)}</small>}</span></li> })}</ul>}</Loaded>
      <p className="legend"><i className="booked" />{t('محجوز', 'Booked')} <i className="pending" />{t('بعروض ناطرة جواب', 'In open quotes')}</p></section>
    <Loaded from={cat}>{c => <div className="catgrid">{c.rentals.map(r => <article key={r.id} className={r.active ? '' : 'off'}><RentalArt look={r.look} photo={r.photo} /><div><h3>{tx(r.name)} {!r.active && <Badge tone="mute">{t('موقوف', 'Off')}</Badge>}</h3>{has(['sales', 'catalog']) && <strong>{money(r.price)}</strong>}<small>{t(`عنا ${r.stock}`, `${r.stock} in stock`)}</small>{has('catalog') && <Button small onClick={() => set(r)}>{t('تعديل', 'Edit')}</Button>}</div></article>)}</div>}</Loaded>
    {f && <Editor title={tx(f.name) || t('قطعة جديدة', 'New piece')} busy={busy} onClose={() => set(null)} onSave={async () => { const ok = await save(() => api('rentals.save', f)); void board.reload(); return ok }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextPair label={t('وصف قصير', 'Short description')} value={f.about} onChange={about => up({ about })} /><Pick label={t('الشكل بالرسم', 'Drawn as')} value={f.look} onChange={look => up({ look })} items={list(PIECES, tx)} /><NumField label={t('كم قطعة عنا', 'Pieces we own')} value={f.stock} onChange={n => up({ stock: Math.max(0, Math.round(n)) })} /><MoneyField label={t('أجرة القطعة للحفل', 'Price per event')} value={f.price} onChange={price => up({ price })} /><MoneyField label={t('كلفتها علينا بكل مرة', 'Our cost each time')} hint={t('تنظيف ونقل واستهلاك', 'Cleaning, handling and wear')} value={f.cost} onChange={cost => up({ cost })} />
        <ImagesEditor max={1} label={t('صورة حقيقية بدل الرسم (اختياري)', 'A real photo in place of the drawing (optional)')} value={f.photo ? [f.photo] : []} onChange={v => up({ photo: v[0] ?? '' })} /></div><Shown f={f} up={up} /></Editor>}
  </Page>
}

const PER: Record<PackageItem['per'], Text> = { event: T('للحفل', 'per event'), table: T('لكل طاولة', 'per table'), guest: T('لكل ضيف', 'per guest') }
const itemName = (c: Catalog, x: PackageItem) => (x.kind === 'design' ? c.designs : c.rentals).find(y => y.id === x.itemId)?.name
export function PackagesPage() {
  const { t, tx } = useApp()
  const { api, cat, busy, save } = useEditor()
  const [f, set] = useState<Draft<Package> | null>(null)
  const up = (p: Partial<Package>) => set({ ...f!, ...p })
  return <Page title={t('الباكيجات', 'Packages')} sub={t('حفل كامل بكبسة: الكميات بتنحسب من عدد الضيوف والطاولات.', 'A whole event in one step: quantities follow the guests and tables.')} actions={<Button kind="main" disabled={!cat.data?.designs.length} onClick={() => set({ name: EMPTY, about: EMPTY, items: [{ kind: 'design', itemId: cat.data!.designs[0].id, qty: 1, per: 'event' }], active: true, isPublic: true })}><Icon name="plus" />{t('باكيج', 'Package')}</Button>}>
    <Loaded from={cat}>{c => <div className="split">{c.packages.map(p => <section key={p.id} className="panel"><div className="row between"><h2>{tx(p.name)} {!p.active && <Badge tone="mute">{t('موقوف', 'Off')}</Badge>}</h2><Button small onClick={() => set(p)}>{t('تعديل', 'Edit')}</Button></div><p className="muted">{tx(p.about)}</p><ul className="pieces">{p.items.map((x, i) => <li key={i}><ItemArt cat={c} kind={x.kind} id={x.itemId} /><div>{tx(itemName(c, x))}<small>{x.qty} {tx(PER[x.per])}</small></div></li>)}</ul></section>)}{!c.packages.length && <Empty>{t('ما في باكيجات لسا.', 'No packages yet.')}</Empty>}</div>}</Loaded>
    {f && cat.data && <Editor title={tx(f.name) || t('باكيج جديد', 'New package')} busy={busy} onClose={() => set(null)} onSave={() => save(() => api('packages.save', f))}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextPair label={t('وصف قصير', 'Short description')} value={f.about} onChange={about => up({ about })} /></div>
      <h3>{t('شو فيه', 'What is in it')}</h3>{f.items.map((x, i) => { const ch = (p: Partial<PackageItem>) => up({ items: f.items.map((y, k) => (k === i ? { ...y, ...p } : y)) }); return <div key={i} className="grid2 chrow">
        <Pick label={t('القطعة', 'Piece')} value={`${x.kind} ${x.itemId}`} onChange={v => { const [kind, itemId] = v.split(' '); ch({ kind: kind as PackageItem['kind'], itemId }) }} items={[...cat.data!.designs.map(d => ({ id: `design ${d.id}`, label: tx(d.name) })), ...cat.data!.rentals.map(r => ({ id: `rental ${r.id}`, label: `${tx(r.name)} (${t('تأجير', 'rental')})` }))]} />
        <NumField label={t('العدد', 'Qty')} value={x.qty} onChange={n => ch({ qty: Math.max(1, Math.round(n)) })} /><Pick label={t('كيف بينعد', 'Counted')} value={x.per} onChange={per => ch({ per })} items={list(PER, tx)} />{f.items.length > 1 && <Button small kind="danger" onClick={() => up({ items: f.items.filter((_, k) => k !== i) })}>{t('شيل', 'Remove')}</Button>}</div> })}
      <Button small onClick={() => up({ items: [...f.items, { kind: 'design', itemId: cat.data!.designs[0].id, qty: 1, per: 'event' }] })}><Icon name="plus" />{t('قطعة', 'Piece')}</Button><Shown f={f} up={up} /></Editor>}
  </Page>
}

export function RulesPage() {
  const { cat, api, busy, save } = useEditor()
  return <Loaded from={cat}>{c => <RulesForm key={JSON.stringify(c.rules)} start={c.rules} busy={busy} onSave={({ id: _, companyId: __, ...r }) => save(() => api('rules.save', r))} />}</Loaded>
}
function RulesForm({ start, busy, onSave }: { start: Rules; busy: boolean; onSave(r: Rules): unknown }) {
  const { t, tx, date, money } = useApp()
  const [f, set] = useState(start)
  const [off, setOff] = useState('')
  const up = (p: Partial<Rules>) => set({ ...f, ...p })
  const whole = (k: 'outDays' | 'backDays' | 'eventsPerDay' | 'seats' | 'shopDays', label: string, least = 0, suffix?: string) => <NumField label={label} suffix={suffix} value={f[k]} onChange={n => up({ [k]: Math.max(least, Math.round(n)) })} />
  const days = t('يوم', 'days')
  return <Page title={t('قواعد التسعير والتخطيط', 'Pricing and planning rules')}><form onSubmit={e => { e.preventDefault(); void onSave(f) }}>
    <div className="split"><section className="panel"><h2>{t('من الكلفة للسعر', 'From cost to price')}</h2><div className="grid2">{(Object.keys(KINDS) as Kind[]).map(k => <NumField key={k} label={`${t('مضاعف كلفة:', 'Multiplier on cost:')} ${tx(KINDS[k])}`} suffix="×" value={f.times[k]} onChange={n => up({ times: { ...f.times, [k]: n } })} />)}<NumField label={t('أجر التصميم فوق سعر المواد', 'Design work on top of materials')} suffix="%" value={f.labourPct} onChange={labourPct => up({ labourPct })} /><MoneyField label={t('قرّب السعر لأقرب', 'Round prices up to')} value={f.roundTo} onChange={n => up({ roundTo: Math.max(0, n) })} /><NumField label={t('أقصى تعديل يدوي', 'Largest change by hand')} suffix="%" value={f.maxAdjust} onChange={maxAdjust => up({ maxAdjust })} /></div>
      <p className="muted">{t(`مثال: غصن كلفته ${money(200)} بيصير ${money(Math.round(200 * f.times.flower * (1 + f.labourPct / 100)))} بالسعر قبل التقريب.`, `Example: a stem that costs ${money(200)} adds ${money(Math.round(200 * f.times.flower * (1 + f.labourPct / 100)))} to the price before rounding.`)}</p></section>
    <section className="panel"><h2>{t('الفريق والتوصيل', 'Crew and delivery')}</h2><div className="grid2"><MoneyField label={t('سعر ساعة العمل', 'Crew hour, price')} value={f.hourPrice} onChange={hourPrice => up({ hourPrice })} /><MoneyField label={t('كلفة ساعة العمل', 'Crew hour, cost')} value={f.hourCost} onChange={hourCost => up({ hourCost })} /><MoneyField label={t('سعر الطلعة', 'Van trip, price')} value={f.tripPrice} onChange={tripPrice => up({ tripPrice })} /><MoneyField label={t('كلفة الطلعة', 'Van trip, cost')} value={f.tripCost} onChange={tripCost => up({ tripCost })} /><MoneyField label={t('سعر الكيلومتر', 'Kilometre, price')} value={f.kmPrice} onChange={kmPrice => up({ kmPrice })} /><MoneyField label={t('كلفة الكيلومتر', 'Kilometre, cost')} value={f.kmCost} onChange={kmCost => up({ kmCost })} /></div></section>
    <section className="panel"><h2>{t('أيام الحفلات', 'Event days')}</h2><div className="grid2">{whole('eventsPerDay', t('أكتر عدد حفلات باليوم', 'Most events in a day'), 1)}{whole('seats', t('كم ضيف على الطاولة', 'Guests at a table'), 1)}{whole('outDays', t('التأجير بيطلع قبل الحفل', 'Rentals leave before the event'), 0, days)}{whole('backDays', t('وبيرجع بعده', 'And come back after'), 0, days)}{whole('shopDays', t('تجهيز طلبات المتجر', 'Preparing shop orders'), 0, days)}</div>
      <h3>{t('أيام مسكّرة', 'Closed days')}</h3><div className="chips">{f.blocked.map(d => <button key={d} type="button" aria-label={`${t('افتح يوم', 'Open')} ${date(d)}`} onClick={() => up({ blocked: f.blocked.filter(x => x !== d) })}>{date(d)} ×</button>)}</div><div className="row"><input type="date" aria-label={t('يوم مسكّر', 'Closed day')} value={off} onChange={e => setOff(e.target.value)} /><Button disabled={!off || f.blocked.includes(off)} onClick={() => { up({ blocked: [...f.blocked, off].sort() }); setOff('') }}>{t('سكّر هاليوم', 'Close this day')}</Button></div></section>
    <section className="panel"><h2>{t('مهام كل حفل', 'Tasks for every event')}</h2>{f.tasks.map((x, i) => { const ch = (p: object) => up({ tasks: f.tasks.map((y, k) => (k === i ? { ...y, ...p } : y)) }); return <div key={i} className="steprow rule"><input aria-label={t('المهمة', 'Task')} required maxLength={200} value={x.text} onChange={e => ch({ text: e.target.value })} /><input type="number" min={0} max={730} aria-label={t('كم يوم قبل الحفل', 'Days before the event')} value={x.days} onChange={e => ch({ days: Math.max(0, Math.round(Number(e.target.value))) })} /><small>{t('يوم قبل الحفل', 'days before')}</small><Button small kind="danger" onClick={() => up({ tasks: f.tasks.filter((_, k) => k !== i) })}>{t('شيل', 'Remove')}</Button></div> })}<Button small onClick={() => up({ tasks: [...f.tasks, { text: '', days: 7 }] })}><Icon name="plus" />{t('مهمة', 'Task')}</Button></section></div>
    <section className="panel" style={{ marginTop: 16 }}><h2>{t('الدفعات بعد الدفعة الأولى', 'Payments after the deposit')}</h2><LaterEditor value={f.later} onChange={later => up({ later })} /><p className="muted">{t('نسبة الدفعة الأولى والضريبة من صفحة الإعدادات. التغيير هون للحفلات الجديدة بس.', 'The deposit share and tax are on the Settings page. Changes here apply to new events only.')}</p></section>
    <div className="savebar"><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></div></form></Page>
}
