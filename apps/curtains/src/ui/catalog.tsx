import { randomId, type Supplier } from '@sys/core'
import { Badge, Button, Check, Empty, Icon, LengthField, Loaded, Modal, MoneyField, NumField, Page, Pick, TextField, TextPair, go, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState, type ReactNode } from 'react'
import type { CurtainMethods } from '../system'
import type { Fabric, Look, OptionGroup, Per, Product } from '../system/catalog'
import { WindowArt } from './art'
import { GridEditor, blankGrid } from './grid'
import { forgetCatalog, useCatalog } from './line'

const EMPTY = { ar: '', en: '' }
export const LOOKS: Record<Look, { ar: string; en: string }> = { curtain: { ar: 'ستارة', en: 'Curtain' }, sheer: { ar: 'شيفون', en: 'Sheer' }, roller: { ar: 'رول', en: 'Roller' }, roman: { ar: 'رومان', en: 'Roman' }, zebra: { ar: 'زيبرا', en: 'Zebra' }, venetian: { ar: 'شرائح', en: 'Venetian' } }
type Draft<T> = Omit<T, 'id' | 'companyId'> & { id?: string }
type ProductDraft = Product extends infer P ? (P extends Product ? Draft<P> : never) : never

const newProduct = (kind: Product['kind'], supplierId: string): ProductDraft => {
  const base = { name: EMPTY, about: EMPTY, supplierId, active: true, isPublic: true, minW: 300, maxW: 3000, minH: 300, maxH: 3000 }
  if (kind === 'grid') return { ...base, kind, look: 'roller', costPct: 60, grids: [blankGrid('A')] }
  if (kind === 'area') return { ...base, kind, look: 'venetian', costPct: 60, perM2: 0, minM2: 1 }
  return { ...base, kind, look: 'curtain', hems: 250, sides: 200, trackPerM: 0, trackCostPerM: 0, headings: [{ id: randomId(), name: { ar: 'ويفي', en: 'Wave' }, fullness: 2, making: 0, makingCost: 0 }], linings: [] }
}
const Footer = ({ busy, onClose }: { busy: boolean; onClose(): void }) => { const { t } = useApp(); return <footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></footer> }
const Ticks = ({ title, ids, all, onChange }: { title: string; ids: string[]; all: Product[]; onChange(ids: string[]): void }) => { const { tx } = useApp(); return <fieldset><legend>{title}</legend><div className="row">{all.map(p => <Check key={p.id} label={tx(p.name)} value={ids.includes(p.id)} onChange={on => onChange(on ? [...ids, p.id] : ids.filter(x => x !== p.id))} />)}</div></fieldset> }

/** Catalog, suppliers and one save-and-refresh for the three catalog screens. */
function useEditor() {
  const api = useApi<CurtainMethods>()
  const { t } = useApp()
  const cat = useCatalog()
  const suppliers = useLoad(() => api('suppliers.list', {}), [])
  const { busy, act } = useAction()
  const refresh = async () => { forgetCatalog(); await cat.reload() }
  return { api, cat, suppliers: suppliers.data ?? [], busy, save: (fn: () => Promise<unknown>) => act(async () => { await fn(); await refresh() }, t('انحفظ', 'Saved')) }
}
const SupplierPick = ({ value, onChange, all }: { value: string; onChange(v: string): void; all: Supplier[] }) => { const { t } = useApp(); return <Pick label={t('المورد', 'Supplier')} value={value} onChange={onChange} items={all.map(s => ({ id: s.id, label: s.name }))} /> }

export function ProductsPage() {
  const { t, tx, date } = useApp()
  const { api, cat, suppliers, busy, save } = useEditor()
  const [f, set] = useState<ProductDraft | null>(null)
  const [adding, setAdding] = useState(false)
  const [bulk, setBulk] = useState<{ productIds: string[]; kind: 'pct' | 'amount'; value: number } | null>(null)
  const history = useLoad(() => api('prices.history', {}), [])
  const done = async (fn: () => Promise<unknown>, close: () => void) => { if (await save(fn)) { close(); void history.reload() } }
  const KINDS: Record<Product['kind'], string> = { sewn: t('تفصيل بالقماش', 'Sewn from fabric'), grid: t('جدول مقاسات', 'Size grid'), area: t('بالمتر المربع', 'Per m²') }
  return <Page title={t('المنتجات والأسعار', 'Products and prices')} actions={<><Button onClick={() => setBulk({ productIds: [], kind: 'pct', value: 5 })}>{t('زيد أو نزّل الأسعار', 'Raise or lower prices')}</Button><Button onClick={() => go('app-import')}>{t('استيراد قائمة', 'Import a sheet')}</Button><Button kind="main" disabled={!suppliers.length} onClick={() => setAdding(true)}><Icon name="plus" />{t('منتج', 'Product')}</Button></>}>
    <Loaded from={cat}>{c => <><div className="catgrid">{c.products.map(p => <article key={p.id} className={p.active ? '' : 'off'}><WindowArt look={p.look} color={c.fabrics.find(x => x.productIds.includes(p.id))?.colors[0]?.hex ?? '#cbb595'} width={1700} height={1500} />
      <div><h3>{tx(p.name)} {!p.active && <Badge tone="mute">{t('موقوف', 'Off')}</Badge>}</h3><small>{KINDS[p.kind]} · {suppliers.find(s => s.id === p.supplierId)?.name}{p.kind === 'grid' && ` · ${p.grids.length} ${t('جداول', 'grids')}`}</small><Button small onClick={() => set(p)}>{t('افتح وعدّل', 'Open and edit')}</Button></div></article>)}</div>
      {!c.products.length && <Empty>{suppliers.length ? t('ضيف أول منتج أو استورد قائمة أسعار.', 'Add a product or import a price sheet.') : t('ضيف مورد أول، بعدين المنتجات.', 'Add a supplier first, then products.')}</Empty>}</>}</Loaded>
    <section className="panel" style={{ marginTop: 16 }}><h2>{t('آخر تعديلات الأسعار', 'Recent price changes')}</h2><Loaded from={history}>{h => h.length ? <ul className="feed">{h.map(x => <li key={x.id}><div>{tx(x.name)}<small>{x.what === 'import' ? t('استيراد قائمة', 'Sheet import') : x.what === 'edit' ? t('تعديل يدوي', 'Manual edit') : x.what === 'amount' ? t('مبلغ ثابت', 'Fixed amount') : x.what} · {x.by} · {date(x.at)}</small></div>{x.undone ? <Badge tone="mute">{t('رجعناه', 'Undone')}</Badge> : <Button small disabled={busy} onClick={() => done(() => api('prices.undo', { id: x.id }), () => {})}>{t('تراجع', 'Undo')}</Button>}</li>)}</ul> : <Empty>{t('أي تعديل على الأسعار بينحفظ هون وبتقدر تتراجع عنه.', 'Every price change is kept here and can be undone.')}</Empty>}</Loaded></section>
    {adding && <Modal title={t('كيف بيتسعر المنتج؟', 'How is it priced?')} onClose={() => setAdding(false)}><div className="split">{(['sewn', 'grid', 'area'] as const).map(k => <Button key={k} onClick={() => { setAdding(false); set(newProduct(k, suppliers[0].id)) }}>{KINDS[k]}</Button>)}</div></Modal>}
    {f && <ProductForm value={f} set={set} suppliers={suppliers} busy={busy} onSave={() => done(() => api('products.save', f), () => set(null))} />}
    {bulk && cat.data && <Modal title={t('زيد أو نزّل الأسعار', 'Raise or lower prices')} onClose={() => setBulk(null)}><form onSubmit={e => { e.preventDefault(); void done(() => api('products.adjust', { ...bulk, value: bulk.kind === 'pct' ? bulk.value : Math.round(bulk.value) }), () => setBulk(null)) }}>
      <Ticks title={t('أي منتجات؟', 'Which products?')} ids={bulk.productIds} all={cat.data.products} onChange={productIds => setBulk({ ...bulk, productIds })} />
      <div className="grid2"><Pick label={t('الطريقة', 'Method')} value={bulk.kind} onChange={kind => setBulk({ ...bulk, kind, value: 0 })} items={[{ id: 'pct', label: t('نسبة مئوية', 'Percentage') }, { id: 'amount', label: t('مبلغ ثابت على كل سعر', 'Fixed amount on every price') }]} />
        {bulk.kind === 'pct' ? <NumField label={t('النسبة (بالناقص للتنزيل)', 'Percent (negative to lower)')} suffix="%" value={bulk.value} onChange={value => setBulk({ ...bulk, value })} /> : <MoneyField label={t('المبلغ (بالناقص للتنزيل)', 'Amount (negative to lower)')} value={bulk.value} onChange={value => setBulk({ ...bulk, value })} />}</div>
      <p className="muted">{t('بالتفصيل بيتغير أجر الخياطة، وسعر القماش بيتعدل من صفحة الأقمشة. العروض المحفوظة ما بتتغير.', 'For sewn products this changes the making price; fabric prices are on the Fabrics page. Saved quotes do not change.')}</p>
      <footer className="row end"><Button type="submit" kind="main" disabled={busy || !bulk.productIds.length || !bulk.value}>{t('طبّق', 'Apply')}</Button></footer></form></Modal>}
  </Page>
}

function ProductForm({ value: f, set, suppliers, busy, onSave }: { value: ProductDraft; set(f: ProductDraft | null): void; suppliers: Supplier[]; busy: boolean; onSave(): unknown }) {
  const { t, tx } = useApp()
  const up = (p: object) => set({ ...f, ...p } as ProductDraft)
  const [tab, setTab] = useState(0)
  const letters = 'ABCDEFGHIJKL'
  return <Modal wide title={tx(f.name) || t('منتج جديد', 'New product')} onClose={() => set(null)}><form onSubmit={e => { e.preventDefault(); onSave() }}>
    <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextPair label={t('وصف قصير', 'Short description')} value={f.about} onChange={about => up({ about })} /><SupplierPick all={suppliers} value={f.supplierId} onChange={supplierId => up({ supplierId })} /><Pick label={t('الشكل بالرسم', 'Drawn as')} value={f.look} onChange={look => up({ look })} items={(Object.keys(LOOKS) as Look[]).map(id => ({ id, label: tx(LOOKS[id]) }))} />
      <LengthField label={t('أقل عرض', 'Smallest width')} value={f.minW} onChange={minW => up({ minW })} /><LengthField label={t('أكبر عرض', 'Largest width')} value={f.maxW} onChange={maxW => up({ maxW })} /><LengthField label={t('أقل ارتفاع', 'Smallest height')} value={f.minH} onChange={minH => up({ minH })} /><LengthField label={t('أكبر ارتفاع', 'Largest height')} value={f.maxH} onChange={maxH => up({ maxH })} /></div>
    <div className="row"><Check label={t('فعّال', 'Active')} value={f.active} onChange={active => up({ active })} /><Check label={t('ظاهر بالموقع العام', 'Shown on the public site')} value={f.isPublic} onChange={isPublic => up({ isPublic })} /></div>
    {f.kind === 'grid' && <><h3>{t('جداول الأسعار حسب فئة القماش', 'Price grids by fabric group')}</h3><div className="chips" style={{ marginBlock: 8 }}>{f.grids.map((g, i) => <button key={g.group} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>{t('فئة', 'Group')} {g.group}</button>)}{f.grids.length < 12 && <button type="button" onClick={() => { const group = [...letters].find(l => !f.grids.some(g => g.group === l))!; up({ grids: [...f.grids, f.grids[0] ? { ...f.grids[0], group } : blankGrid(group)] }); setTab(f.grids.length) }}>+</button>}</div>
      {f.grids[tab] && <GridEditor key={f.grids[tab].group} value={f.grids[tab]} onChange={g => up({ grids: f.grids.map((x, i) => (i === tab ? g : x)) })} />}<NumField label={t('كلفتنا من سعر الجدول', 'Our cost as a share of the grid price')} suffix="%" value={f.costPct} onChange={costPct => up({ costPct })} /></>}
    {f.kind === 'area' && <div className="grid2"><MoneyField label={t('سعر المتر المربع', 'Price per m²')} value={f.perM2} onChange={perM2 => up({ perM2 })} /><NumField label={t('أقل مساحة محسوبة', 'Minimum billed area')} suffix="m²" value={f.minM2} onChange={minM2 => up({ minM2 })} /><NumField label={t('كلفتنا من السعر', 'Our cost as a share of the price')} suffix="%" value={f.costPct} onChange={costPct => up({ costPct })} /></div>}
    {f.kind === 'sewn' && <><div className="grid2"><LengthField label={t('ثنيات الطول (فوق وتحت)', 'Hems, top and bottom')} value={f.hems} onChange={hems => up({ hems })} /><LengthField label={t('ثنيات الجوانب', 'Side hems')} value={f.sides} onChange={sides => up({ sides })} /><MoneyField label={t('سعر متر السكة', 'Track price per metre')} value={f.trackPerM} onChange={trackPerM => up({ trackPerM })} /><MoneyField label={t('كلفة متر السكة', 'Track cost per metre')} value={f.trackCostPerM} onChange={trackCostPerM => up({ trackCostPerM })} /></div>
      <h3>{t('أنواع الكشكشة', 'Headings')}</h3>{f.headings.map((h, i) => { const ch = (p: object) => up({ headings: f.headings.map((x, k) => (k === i ? { ...x, ...p } : x)) }); return <div key={h.id} className="grid2 chrow"><TextPair label={t('الاسم', 'Name')} value={h.name} onChange={name => ch({ name })} /><NumField label={t('نسبة الكشكشة', 'Fullness')} suffix="×" value={h.fullness} onChange={fullness => ch({ fullness })} /><MoneyField label={t('أجر خياطة العرض', 'Making price per width')} value={h.making} onChange={making => ch({ making })} /><MoneyField label={t('كلفة خياطة العرض', 'Making cost per width')} value={h.makingCost} onChange={makingCost => ch({ makingCost })} />{f.headings.length > 1 && <Button small kind="danger" onClick={() => up({ headings: f.headings.filter((_, k) => k !== i) })}>{t('حذف', 'Remove')}</Button>}</div> })}
      <Button small onClick={() => up({ headings: [...f.headings, { id: randomId(), name: EMPTY, fullness: 2, making: 0, makingCost: 0 }] })}>{t('زيد نوع كشكشة', 'Add heading')}</Button>
      <h3 style={{ marginTop: 16 }}>{t('البطانات', 'Linings')}</h3>{f.linings.map((l, i) => { const ch = (p: object) => up({ linings: f.linings.map((x, k) => (k === i ? { ...x, ...p } : x)) }); return <div key={l.id} className="grid2 chrow"><TextPair label={t('الاسم', 'Name')} value={l.name} onChange={name => ch({ name })} /><MoneyField label={t('سعر المتر', 'Price per metre')} value={l.perM} onChange={perM => ch({ perM })} /><MoneyField label={t('كلفة المتر', 'Cost per metre')} value={l.costPerM} onChange={costPerM => ch({ costPerM })} /><Button small kind="danger" onClick={() => up({ linings: f.linings.filter((_, k) => k !== i) })}>{t('حذف', 'Remove')}</Button></div> })}
      <Button small onClick={() => up({ linings: [...f.linings, { id: randomId(), name: EMPTY, perM: 0, costPerM: 0 }] })}>{t('زيد بطانة', 'Add lining')}</Button></>}
    <Footer busy={busy} onClose={() => set(null)} /></form></Modal>
}

export function FabricsPage() {
  const { t, tx, money } = useApp()
  const { api, cat, suppliers, busy, save } = useEditor()
  const [f, set] = useState<Draft<Fabric> | null>(null)
  const up = (p: Partial<Fabric>) => set({ ...f!, ...p })
  const blank = (): Draft<Fabric> => ({ name: EMPTY, supplierId: suppliers[0].id, productIds: [], active: true, group: 'A', colors: [{ id: randomId(), name: EMPTY, hex: '#c9b59a' }], perM: 0, costPerM: 0, width: 1400, repeat: 0, railroad: false })
  return <Page title={t('الأقمشة', 'Fabrics')} actions={<Button kind="main" disabled={!suppliers.length} onClick={() => set(blank())}><Icon name="plus" />{t('قماش', 'Fabric')}</Button>}>
    <Loaded from={cat}>{c => <div className="catgrid">{c.fabrics.map(x => <article key={x.id} className={x.active ? '' : 'off'}><div style={{ display: 'flex', height: 72, padding: 0, gap: 0 }}>{x.colors.map(k => <span key={k.id} title={tx(k.name)} style={{ background: k.hex, flex: 1 }} />)}</div><div><h3>{tx(x.name)}</h3><small>{x.productIds.map(id => tx(c.products.find(p => p.id === id)?.name)).filter(Boolean).join(t('، ', ', '))}</small><small>{x.perM ? `${money(x.perM)} / ${t('م', 'm')}` : `${t('فئة سعر', 'Price group')} ${x.group}`}</small><Button small onClick={() => set(x)}>{t('تعديل', 'Edit')}</Button></div></article>)}</div>}</Loaded>
    {f && cat.data && <Modal wide title={tx(f.name) || t('قماش جديد', 'New fabric')} onClose={() => set(null)}><form onSubmit={async e => { e.preventDefault(); if (await save(() => api('fabrics.save', f))) set(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><SupplierPick all={suppliers} value={f.supplierId} onChange={supplierId => up({ supplierId })} /><TextField label={t('فئة السعر بالجداول', 'Price group for grids')} value={f.group} maxLength={20} required onChange={group => up({ group })} />
        <MoneyField label={t('سعر المتر (للتفصيل)', 'Price per metre (sewn)')} value={f.perM} onChange={perM => up({ perM })} /><MoneyField label={t('كلفة المتر', 'Cost per metre')} value={f.costPerM} onChange={costPerM => up({ costPerM })} /><LengthField label={t('عرض التوب', 'Roll width')} value={f.width} onChange={width => up({ width })} /><LengthField label={t('تكرار النقشة', 'Pattern repeat')} hint={t('صفر إذا سادة', 'Zero for plain fabric')} value={f.repeat} onChange={repeat => up({ repeat })} /></div>
      <div className="row"><Check label={t('فعّال', 'Active')} value={f.active} onChange={active => up({ active })} /><Check label={t('قماش عريض بينقص بالعرض بلا وصلات', 'Wide fabric, can be turned to avoid joins')} value={f.railroad} onChange={railroad => up({ railroad })} /></div>
      <Ticks title={t('بيستخدم مع', 'Used with')} ids={f.productIds} all={cat.data.products} onChange={productIds => up({ productIds })} />
      <h3>{t('الألوان', 'Colours')}</h3>{f.colors.map((c, i) => { const ch = (p: object) => up({ colors: f.colors.map((x, k) => (k === i ? { ...x, ...p } : x)) }); return <div key={c.id} className="colorrow"><input type="color" aria-label={t('اللون', 'Colour')} value={c.hex} onChange={e => ch({ hex: e.target.value })} /><input aria-label={t('الاسم بالعربي', 'Arabic name')} placeholder="عربي" value={c.name.ar} onChange={e => ch({ name: { ...c.name, ar: e.target.value } })} /><input aria-label={t('الاسم بالإنكليزي', 'English name')} placeholder="English" value={c.name.en} onChange={e => ch({ name: { ...c.name, en: e.target.value } })} /><button type="button" className="iconbtn" aria-label={t('حذف اللون', 'Remove colour')} disabled={f.colors.length < 2} onClick={() => up({ colors: f.colors.filter((_, k) => k !== i) })}><Icon name="close" /></button></div> })}
      <Button small onClick={() => up({ colors: [...f.colors, { id: randomId(), name: EMPTY, hex: '#888888' }] })}>{t('زيد لون', 'Add colour')}</Button><Footer busy={busy} onClose={() => set(null)} /></form></Modal>}
  </Page>
}

export function OptionsPage() {
  const { t, tx, money } = useApp()
  const { api, cat, busy, save } = useEditor()
  const [f, set] = useState<Draft<OptionGroup> | null>(null)
  const up = (p: Partial<OptionGroup>) => set({ ...f!, ...p })
  const per: Record<Per, string> = { item: t('للقطعة', 'each'), mWidth: t('لمتر العرض', 'per metre of width'), m2: t('للمتر المربع', 'per m²'), pct: t('% من السعر', '% of the price') }
  const choice = (): OptionGroup['choices'][number] => ({ id: randomId(), name: EMPTY, price: 0, cost: 0, per: 'item', maxW: 0 })
  const amount = (label: ReactNode, pct: boolean, value: number, on: (n: number) => void) => pct ? <NumField label={label} suffix="%" value={value} onChange={n => on(Math.round(n))} /> : <MoneyField label={label} value={value} onChange={on} />
  return <Page title={t('الإضافات', 'Options')} sub={t('خيارات بتنضاف على السعر: موتور، علبة، تركيب.', 'Extras that add to the price: motor, cassette, fitting.')} actions={<Button kind="main" onClick={() => set({ name: EMPTY, productIds: [], required: false, choices: [choice()] })}><Icon name="plus" />{t('إضافة', 'Option')}</Button>}>
    <Loaded from={cat}>{c => <div className="split">{c.options.map(o => <section key={o.id} className="panel"><div className="row between"><h2>{tx(o.name)}</h2><Button small onClick={() => set(o)}>{t('تعديل', 'Edit')}</Button></div><small>{o.required ? t('إجباري', 'Required') : t('اختياري', 'Optional')} · {o.productIds.map(id => tx(c.products.find(p => p.id === id)?.name)).filter(Boolean).join(t('، ', ', '))}</small><ul className="feed">{o.choices.map(x => <li key={x.id}><div>{tx(x.name)}</div><b>{x.per === 'pct' ? `${x.price}%` : x.price ? `${money(x.price)} ${per[x.per]}` : t('بلا زيادة', 'No extra')}</b></li>)}</ul></section>)}</div>}</Loaded>
    {f && cat.data && <Modal wide title={tx(f.name) || t('إضافة جديدة', 'New option')} onClose={() => set(null)}><form onSubmit={async e => { e.preventDefault(); if (await save(() => api('options.save', f))) set(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /></div><Check label={t('لازم الزبون يختار وحدة', 'One choice is required')} value={f.required} onChange={required => up({ required })} /><Ticks title={t('لأي منتجات', 'For which products')} ids={f.productIds} all={cat.data.products} onChange={productIds => up({ productIds })} />
      {f.choices.map((x, i) => { const ch = (p: object) => up({ choices: f.choices.map((y, k) => (k === i ? { ...y, ...p } : y)) }); return <div key={x.id} className="grid2 chrow"><TextPair label={t('الخيار', 'Choice')} value={x.name} onChange={name => ch({ name })} /><Pick label={t('كيف بينحسب', 'Charged')} value={x.per} onChange={p => ch({ per: p, price: 0, cost: 0 })} items={(Object.keys(per) as Per[]).map(id => ({ id, label: per[id] }))} />{amount(t('السعر', 'Price'), x.per === 'pct', x.price, price => ch({ price }))}{amount(t('الكلفة', 'Cost'), x.per === 'pct', x.cost, cost => ch({ cost }))}<LengthField label={t('أقصى عرض', 'Up to width')} hint={t('صفر بلا حد', 'Zero for no limit')} value={x.maxW} onChange={maxW => ch({ maxW })} />{f.choices.length > 1 && <Button small kind="danger" onClick={() => up({ choices: f.choices.filter((_, k) => k !== i) })}>{t('حذف', 'Remove')}</Button>}</div> })}
      <Button small onClick={() => up({ choices: [...f.choices, choice()] })}>{t('زيد خيار', 'Add choice')}</Button><Footer busy={busy} onClose={() => set(null)} /></form></Modal>}
  </Page>
}
