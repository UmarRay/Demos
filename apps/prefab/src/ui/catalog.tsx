import { randomId } from '@sys/core'
import { Badge, Button, Check, Empty, Icon, LengthField, Loaded, MoneyField, NumField, Page, Pick, TextPair, useApp } from '@sys/ui'
import { useState, type ReactNode } from 'react'
import { PERS, SHOWS, type Cond, type Finish, type FinishPart, type Item, type ItemLook, type Opening, type OpeningLook, type OptionGroup, type Pattern, type Per, type RoofShape, type Rule } from '../system/catalog'
import { PART, ROOFS } from '../system/engine'
import { EMPTY, EditModal, ModelNames, ModelTicks, Remove, SupplierPick, useEditor, type Draft } from './editor'
import { useSize } from './parts'
import type { Catalog } from './types'

const T = (ar: string, en: string) => ({ ar, en })
const PATTERN: Record<Pattern, { ar: string; en: string }> = { ribs: T('صاج مضلّع', 'Ribbed'), boards: T('ألواح أفقية', 'Boards'), smooth: T('أملس', 'Smooth'), tiles: T('قرميد', 'Tiles'), planks: T('خشب أرضيات', 'Planks') }
const OPEN_LOOK: Record<OpeningLook, { ar: string; en: string }> = { door: T('باب', 'Door'), glassdoor: T('باب زجاج', 'Glass door'), double: T('باب دفتين', 'Double door'), slider: T('سحّاب', 'Sliding door'), shutter: T('رول كراج', 'Roller shutter'), window: T('شباك', 'Window'), round: T('شباك مدوّر الزوايا', 'Rounded window') }
const ITEM_LOOK: Record<ItemLook, { ar: string; en: string }> = { bed: T('سرير', 'Bed'), bunk: T('سرير طابقين', 'Bunk bed'), sofa: T('كنباية', 'Sofa'), table: T('طاولة', 'Table'), desk: T('مكتب', 'Desk'), kitchen: T('مطبخ', 'Kitchen'), bath: T('حمّام', 'Bathroom'), closet: T('خزانة', 'Wardrobe') }
const SHOW: Record<(typeof SHOWS)[number], { ar: string; en: string }> = { '': T('ما بيغيّر الرسم', 'Nothing'), porch: T('برندة', 'Porch'), awning: T('مظلة', 'Awning'), solar: T('ألواح شمسية', 'Solar panels'), slab: T('قاعدة إسمنت', 'Concrete base'), steps: T('درج', 'Steps'), ac: T('مكيف', 'Air conditioner') }
const listOf = <K extends string>(o: Record<K, { ar: string; en: string }>, tx: (x: { ar: string; en: string }) => string) => (Object.keys(o) as K[]).map(id => ({ id, label: tx(o[id]) }))

export function FinishesPage() {
  const { t, tx, money } = useApp()
  const { api, cat, suppliers, busy, save } = useEditor()
  const [f, set] = useState<Draft<Finish> | null>(null)
  const up = (p: Partial<Finish>) => set({ ...f!, ...p })
  const blank = (): Draft<Finish> => ({ name: EMPTY, part: 'wall', pattern: 'smooth', modelIds: cat.data!.models.map(m => m.id), supplierId: suppliers[0].id, active: true, rate: 0, cost: 0, colors: [{ id: randomId(), name: EMPTY, hex: '#d8d4c8' }] })
  return <Page title={t('المواد والألوان', 'Materials and colours')} actions={<Button kind="main" disabled={!suppliers.length || !cat.data} onClick={() => set(blank())}><Icon name="plus" />{t('مادة', 'Material')}</Button>}>
    <Loaded from={cat}>{c => <div className="split">{(Object.keys(PART) as FinishPart[]).map(part => <section key={part} className="panel"><h2>{tx(PART[part])}</h2><ul className="feed">{c.finishes.filter(x => x.part === part).map(x => <li key={x.id} className={x.active ? '' : 'off'}><div>{tx(x.name)} {!x.active && <Badge tone="mute">{t('موقوف', 'Off')}</Badge>}<small>{x.rate ? `${money(x.rate)} / ${part === 'trim' ? t('م', 'm') : 'm²'}` : t('ضمن السعر', 'Included')}</small><ModelNames ids={x.modelIds} all={c.models} /><span className="hexes">{x.colors.map(k => <i key={k.id} title={tx(k.name)} style={{ background: k.hex }} />)}</span></div><Button small onClick={() => set(x)}>{t('تعديل', 'Edit')}</Button></li>)}</ul></section>)}</div>}</Loaded>
    {f && cat.data && <EditModal title={tx(f.name) || t('مادة جديدة', 'New material')} busy={busy} onClose={() => set(null)} onSave={async () => { if (await save(() => api('finishes.save', f))) set(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><Pick label={t('لوين', 'Goes on')} value={f.part} onChange={part => up({ part })} items={listOf(PART, tx)} /><Pick label={t('الشكل بالرسم', 'Drawn as')} value={f.pattern} onChange={pattern => up({ pattern })} items={listOf(PATTERN, tx)} /><SupplierPick all={suppliers} value={f.supplierId} onChange={supplierId => up({ supplierId })} />
        <MoneyField label={f.part === 'trim' ? t('الزيادة لكل متر', 'Extra per metre') : t('الزيادة لكل م²', 'Extra per m²')} hint={t('صفر إذا ضمن السعر الأساسي', 'Zero when it is in the base price')} value={f.rate} onChange={rate => up({ rate })} /><MoneyField label={t('كلفتها', 'Its cost')} value={f.cost} onChange={cost => up({ cost })} /></div>
      <Check label={t('فعّال', 'Active')} value={f.active} onChange={active => up({ active })} /><ModelTicks ids={f.modelIds} all={cat.data.models} onChange={modelIds => up({ modelIds })} />
      <h3>{t('الألوان', 'Colours')}</h3>{f.colors.map((c, i) => { const ch = (p: object) => up({ colors: f.colors.map((x, k) => (k === i ? { ...x, ...p } : x)) }); return <div key={c.id} className="colorrow"><input type="color" aria-label={t('اللون', 'Colour')} value={c.hex} onChange={e => ch({ hex: e.target.value })} /><input aria-label={t('الاسم بالعربي', 'Arabic name')} placeholder="عربي" value={c.name.ar} onChange={e => ch({ name: { ...c.name, ar: e.target.value } })} /><input aria-label={t('الاسم بالإنكليزي', 'English name')} placeholder="English" value={c.name.en} onChange={e => ch({ name: { ...c.name, en: e.target.value } })} /><button type="button" className="iconbtn" aria-label={t('حذف اللون', 'Remove colour')} disabled={f.colors.length < 2} onClick={() => up({ colors: f.colors.filter((_, k) => k !== i) })}><Icon name="close" /></button></div> })}
      <Button small disabled={f.colors.length >= 60} onClick={() => up({ colors: [...f.colors, { id: randomId(), name: EMPTY, hex: '#888888' }] })}>{t('زيد لون', 'Add colour')}</Button></EditModal>}
  </Page>
}

export function PartsPage() {
  const { t, tx, money } = useApp()
  const { api, cat, suppliers, busy, save } = useEditor()
  const { size } = useSize()
  const [o, setO] = useState<Draft<Opening> | null>(null)
  const [i, setI] = useState<Draft<Item> | null>(null)
  const upO = (p: Partial<Opening>) => setO({ ...o!, ...p }), upI = (p: Partial<Item>) => setI({ ...i!, ...p })
  const common = () => ({ name: EMPTY, modelIds: cat.data!.models.map(m => m.id), supplierId: suppliers[0].id, active: true, price: 0, cost: 0 })
  const row = <R extends Opening | Item>(x: R, c: Catalog, what: string, edit: () => void) => <li key={x.id} className={x.active ? '' : 'off'}><div>{tx(x.name)} {!x.active && <Badge tone="mute">{t('موقوف', 'Off')}</Badge>}<small>{what}</small><ModelNames ids={x.modelIds} all={c.models} /></div><b>{money(x.price)}</b><Button small onClick={edit}>{t('تعديل', 'Edit')}</Button></li>
  return <Page title={t('أبواب وشبابيك وتجهيز', 'Doors, windows and fittings')}>
    <Loaded from={cat}>{c => <div className="split"><section className="panel"><div className="row between"><h2>{t('أبواب وشبابيك', 'Doors and windows')}</h2><Button small disabled={!suppliers.length} onClick={() => setO({ ...common(), look: 'window', w: 1000, h: 1000, sill: 900 })}>{t('زيد', 'Add')}</Button></div><ul className="feed">{c.openings.map(x => row(x, c, `${tx(OPEN_LOOK[x.look])} · ${size(x.w)} × ${size(x.h)}`, () => setO(x)))}</ul></section>
      <section className="panel"><div className="row between"><h2>{t('جوّا البناء', 'Inside the building')}</h2><Button small disabled={!suppliers.length} onClick={() => setI({ ...common(), look: 'table', w: 1200, d: 800, h: 750 })}>{t('زيد', 'Add')}</Button></div><ul className="feed">{c.items.map(x => row(x, c, `${tx(ITEM_LOOK[x.look])} · ${size(x.w)} × ${size(x.d)}`, () => setI(x)))}</ul></section></div>}</Loaded>
    {o && cat.data && <EditModal title={tx(o.name) || t('باب أو شباك جديد', 'New door or window')} busy={busy} onClose={() => setO(null)} onSave={async () => { if (await save(() => api('openings.save', o))) setO(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={o.name} onChange={name => upO({ name })} /><Pick label={t('النوع', 'Type')} value={o.look} onChange={look => upO({ look })} items={listOf(OPEN_LOOK, tx)} /><SupplierPick all={suppliers} value={o.supplierId} onChange={supplierId => upO({ supplierId })} /><LengthField label={t('العرض', 'Width')} value={o.w} onChange={w => upO({ w })} /><LengthField label={t('الارتفاع', 'Height')} value={o.h} onChange={h => upO({ h })} /><LengthField label={t('علوّه عن الأرض', 'Height above the floor')} value={o.sill} onChange={sill => upO({ sill })} /><MoneyField label={t('السعر', 'Price')} value={o.price} onChange={price => upO({ price })} /><MoneyField label={t('الكلفة', 'Cost')} value={o.cost} onChange={cost => upO({ cost })} /></div>
      <Check label={t('فعّال', 'Active')} value={o.active} onChange={active => upO({ active })} /><ModelTicks ids={o.modelIds} all={cat.data.models} onChange={modelIds => upO({ modelIds })} /></EditModal>}
    {i && cat.data && <EditModal title={tx(i.name) || t('قطعة جديدة', 'New item')} busy={busy} onClose={() => setI(null)} onSave={async () => { if (await save(() => api('items.save', i))) setI(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={i.name} onChange={name => upI({ name })} /><Pick label={t('النوع', 'Type')} value={i.look} onChange={look => upI({ look })} items={listOf(ITEM_LOOK, tx)} /><SupplierPick all={suppliers} value={i.supplierId} onChange={supplierId => upI({ supplierId })} /><LengthField label={t('العرض', 'Width')} value={i.w} onChange={w => upI({ w })} /><LengthField label={t('العمق', 'Depth')} value={i.d} onChange={d => upI({ d })} /><LengthField label={t('الارتفاع', 'Height')} value={i.h} onChange={h => upI({ h })} /><MoneyField label={t('السعر', 'Price')} value={i.price} onChange={price => upI({ price })} /><MoneyField label={t('الكلفة', 'Cost')} value={i.cost} onChange={cost => upI({ cost })} /></div>
      <Check label={t('فعّال', 'Active')} value={i.active} onChange={active => upI({ active })} /><ModelTicks ids={i.modelIds} all={cat.data.models} onChange={modelIds => upI({ modelIds })} /></EditModal>}
  </Page>
}

/** One side of a rule. */
function CondFields({ cat, value, onChange, label }: { cat: Catalog; value: Cond; onChange(c: Cond): void; label: string }) {
  const { t, tx } = useApp()
  const first = (on: Cond['on']): Cond => on === 'roof' ? { on, id: 'gable' } : on === 'choice' ? { on, group: cat.options[0].id, id: cat.options[0].choices[0].id } : on === 'opening' ? { on, id: cat.openings[0].id } : on === 'item' ? { on, id: cat.items[0].id } : { on, min: 6000 }
  const kinds = ([['roof', t('شكل السقف', 'Roof shape')], ['choice', t('خيار تجهيز', 'An option')], ['opening', t('باب أو شباك', 'A door or window')], ['item', t('قطعة داخلية', 'A fitting')], ['length', t('الطول من', 'Length from')], ['width', t('العرض من', 'Width from')], ['height', t('الارتفاع من', 'Height from')]] as [Cond['on'], string][])
    .filter(([id]) => (id !== 'choice' || cat.options.length) && (id !== 'opening' || cat.openings.length) && (id !== 'item' || cat.items.length))
  return <div className="grid2"><Pick label={label} value={value.on} onChange={on => onChange(first(on))} items={kinds.map(([id, l]) => ({ id, label: l }))} />
    {value.on === 'roof' && <Pick label={t('السقف', 'Roof')} value={value.id} onChange={(id: RoofShape) => onChange({ on: 'roof', id })} items={listOf(ROOFS, tx)} />}
    {value.on === 'choice' && <Pick label={t('الخيار', 'Choice')} value={`${value.group}/${value.id}`} onChange={v => { const [group, id] = v.split('/'); onChange({ on: 'choice', group, id }) }} items={cat.options.flatMap(g => g.choices.map(c => ({ id: `${g.id}/${c.id}`, label: `${tx(g.name)}: ${tx(c.name)}` })))} />}
    {value.on === 'opening' && <Pick label={t('أي واحد', 'Which one')} value={value.id} onChange={id => onChange({ on: 'opening', id })} items={cat.openings.map(o => ({ id: o.id, label: tx(o.name) }))} />}
    {value.on === 'item' && <Pick label={t('أي قطعة', 'Which one')} value={value.id} onChange={id => onChange({ on: 'item', id })} items={cat.items.map(o => ({ id: o.id, label: tx(o.name) }))} />}
    {(value.on === 'length' || value.on === 'width' || value.on === 'height') && <LengthField label={t('وفوق', 'And above')} value={value.min} onChange={min => onChange({ on: value.on as 'length', min: Math.max(1, min) })} />}</div>
}

export function OptionsPage() {
  const { t, tx, money } = useApp()
  const { api, cat, suppliers, busy, save } = useEditor()
  const { long } = useSize()
  const [f, set] = useState<Draft<OptionGroup> | null>(null)
  const [r, setR] = useState<Draft<Rule> | null>(null)
  const up = (p: Partial<OptionGroup>) => set({ ...f!, ...p }), upR = (p: Partial<Rule>) => setR({ ...r!, ...p })
  const per: Record<Per, string> = { item: t('للقطعة', 'each'), m2: t('لكل م² أرضية', 'per m² of floor'), mLength: t('لكل متر طول', 'per metre of length'), pct: t('% من سعر البناء', '% of the building') }
  const choice = (): OptionGroup['choices'][number] => ({ id: randomId(), name: EMPTY, price: 0, cost: 0, per: 'item', shows: '' })
  const amount = (label: ReactNode, pct: boolean, value: number, on: (n: number) => void) => pct ? <NumField label={label} suffix="%" value={value} onChange={n => on(Math.round(n))} /> : <MoneyField label={label} value={value} onChange={on} />
  const say = (c: Catalog, x: Cond): string => {
    if (x.on === 'roof') return `${t('السقف', 'roof')} ${tx(ROOFS[x.id])}`
    if (x.on === 'choice') { const g = c.options.find(o => o.id === x.group); return `${tx(g?.name)}: ${tx(g?.choices.find(k => k.id === x.id)?.name)}` }
    if (x.on === 'opening') return tx(c.openings.find(o => o.id === x.id)?.name)
    if (x.on === 'item') return tx(c.items.find(o => o.id === x.id)?.name)
    return `${{ length: t('الطول', 'length'), width: t('العرض', 'width'), height: t('الارتفاع', 'height') }[x.on]} ${long(x.min)}+`
  }
  return <Page title={t('الخيارات والقواعد', 'Options and rules')} actions={<><Button disabled={!cat.data?.options.length} onClick={() => setR({ modelIds: cat.data!.models.map(m => m.id), when: { on: 'roof', id: 'flat' }, effect: 'ban', then: { on: 'choice', group: cat.data!.options[0].id, id: cat.data!.options[0].choices[0].id }, message: EMPTY, active: true })}>{t('قاعدة جديدة', 'New rule')}</Button><Button kind="main" disabled={!suppliers.length} onClick={() => set({ name: EMPTY, modelIds: cat.data!.models.map(m => m.id), required: false, supplierId: suppliers[0].id, choices: [choice()] })}><Icon name="plus" />{t('خيار', 'Option')}</Button></>}>
    <Loaded from={cat}>{c => <><section className="panel"><h2>{t('شو بيزبط مع شو', 'What goes with what')}</h2>{c.rules.length ? <ul className="feed">{c.rules.map(x => <li key={x.id} className={x.active ? '' : 'off'}><div><span className="rule">{t('إذا', 'With')} <b>{say(c, x.when)}</b> {x.effect === 'need' ? t('لازم', 'you need') : t('ممنوع', 'you cannot have')} <b>{say(c, x.then)}</b></span><small>{tx(x.message)}</small><ModelNames ids={x.modelIds} all={c.models} /></div>{!x.active && <Badge tone="mute">{t('موقوفة', 'Off')}</Badge>}<Button small onClick={() => setR(x)}>{t('تعديل', 'Edit')}</Button></li>)}</ul> : <Empty>{t('القواعد بتمنع الزبون يختار شي ما بيتركب مع بعضه.', 'Rules stop customers from combining things that do not work together.')}</Empty>}</section>
      <div className="split">{c.options.map(o => <section key={o.id} className="panel"><div className="row between"><h2>{tx(o.name)}</h2><Button small onClick={() => set(o)}>{t('تعديل', 'Edit')}</Button></div><small>{o.required ? t('إجباري', 'Required') : t('اختياري', 'Optional')}</small><ModelNames ids={o.modelIds} all={c.models} /><ul className="feed">{o.choices.map(x => <li key={x.id}><div>{tx(x.name)}</div><b>{x.per === 'pct' ? `${x.price}%` : x.price ? `${money(x.price)} ${per[x.per]}` : t('بلا زيادة', 'No extra')}</b></li>)}</ul></section>)}</div></>}</Loaded>
    {f && cat.data && <EditModal title={tx(f.name) || t('خيار جديد', 'New option')} busy={busy} onClose={() => set(null)} onSave={async () => { if (await save(() => api('options.save', f))) set(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><SupplierPick all={suppliers} value={f.supplierId} onChange={supplierId => up({ supplierId })} /></div><Check label={t('لازم الزبون يختار وحدة', 'One choice is required')} value={f.required} onChange={required => up({ required })} /><ModelTicks ids={f.modelIds} all={cat.data.models} onChange={modelIds => up({ modelIds })} />
      {f.choices.map((x, i) => { const ch = (p: object) => up({ choices: f.choices.map((y, k) => (k === i ? { ...y, ...p } : y)) }); return <div key={x.id} className="grid2 chrow"><TextPair label={t('الخيار', 'Choice')} value={x.name} onChange={name => ch({ name })} /><Pick label={t('كيف بينحسب', 'Charged')} value={x.per} onChange={p => ch({ per: p, price: 0, cost: 0 })} items={PERS.map(id => ({ id, label: per[id] }))} /><Pick label={t('شو بيبيّن بالرسم', 'Shown in 3D as')} value={x.shows} onChange={shows => ch({ shows })} items={listOf(SHOW, tx)} />{amount(t('السعر', 'Price'), x.per === 'pct', x.price, price => ch({ price }))}{amount(t('الكلفة', 'Cost'), x.per === 'pct', x.cost, cost => ch({ cost }))}{f.choices.length > 1 && <Remove onClick={() => up({ choices: f.choices.filter((_, k) => k !== i) })} />}</div> })}
      <Button small disabled={f.choices.length >= 30} onClick={() => up({ choices: [...f.choices, choice()] })}>{t('زيد خيار', 'Add choice')}</Button></EditModal>}
    {r && cat.data && <EditModal title={t('قاعدة', 'Rule')} busy={busy} onClose={() => setR(null)} onSave={async () => { if (await save(() => api('rules.save', r))) setR(null) }} extra={r.id && <Remove disabled={busy} onClick={async () => { if (await save(() => api('rules.remove', { id: r.id! }))) setR(null) }} />}>
      <CondFields cat={cat.data} label={t('إذا التصميم فيه', 'When the design has')} value={r.when} onChange={when => upR({ when })} />
      <Pick label={t('ساعتها', 'Then')} value={r.effect} onChange={effect => upR({ effect })} items={[{ id: 'need', label: t('لازم يكون معه', 'It must also have') }, { id: 'ban', label: t('ممنوع يكون معه', 'It cannot have') }]} />
      <CondFields cat={cat.data} label={t('الطرف التاني', 'The other side')} value={r.then} onChange={then => upR({ then })} />
      <div className="grid2"><TextPair label={t('الرسالة للزبون', 'Message to the customer')} value={r.message} onChange={message => upR({ message })} /></div><Check label={t('فعّالة', 'Active')} value={r.active} onChange={active => upR({ active })} /><ModelTicks ids={r.modelIds} all={cat.data.models} onChange={modelIds => upR({ modelIds })} /></EditModal>}
  </Page>
}
