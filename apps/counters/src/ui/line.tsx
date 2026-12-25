import { randomId, type Text } from '@sys/core'
import { Button, Check, Loaded, MoneyField, Pick, TextField, useAction, useApi, useApp, useLoad, type RawCall } from '@sys/ui'
import { useMemo, useState } from 'react'
import type { CounterMethods } from '../system'
import type { Catalog, Color, Material, Profile } from '../system/catalog'
import { defaultInput, planCounter, switchStone } from '../system/engine'
import type { CounterInput, LineInput } from '../system/input'
import { Board, useWidth } from './board'
import { Kitchen } from './kitchen'
import { PlanView, frame } from './plan'
import { SlabSheet } from './slabs'
import { Swatch, forgetCatalog, useCatalog, usePhoto } from './stone'

const NO_COLOR: Color = { id: 'none', name: { ar: '', en: '' }, groupId: '', base: '#d9d6d0', vein: '#bdb8b0', look: 'plain', photo: false, active: false }
const NO_STONE = { id: '', slabW: 3200, slabH: 1600, rotate: true }
const KIND: Record<string, Text> = { top: { ar: 'سطح', en: 'Top' }, splash: { ar: 'ظهرية', en: 'Splash' }, fall: { ar: 'شلال', en: 'Waterfall' } }
export const partName = (tx: (t: Text) => string, kind: string, n: number, many: boolean) => `${tx(KIND[kind])}${many ? ` ${n + 1}` : ''}`

/** Everything a picture of a drawing needs, whoever is looking. */
export function useStone(cat: Catalog | undefined, i: Pick<CounterInput, 'materialId' | 'colorId' | 'pieces' | 'layout'>, slug?: string) {
  const known = cat?.materials.find(m => m.id === i.materialId), material = known ?? NO_STONE
  const color = known?.colors.find(c => c.id === i.colorId) ?? NO_COLOR
  const photo = usePhoto(known, color, slug)
  const fixtures = cat?.fixtures ?? []
  const plan = useMemo(() => planCounter(material, i, cat?.fixtures ?? [], cat?.rates), [cat, i.materialId, i.pieces, i.layout]) // eslint-disable-line
  return { material, color, photo, fixtures, plan }
}

export function CounterPicture({ input, cat, slug }: { input: CounterInput; cat?: Catalog; slug?: string }) {
  const s = useStone(cat, input, slug)
  return <Kitchen {...s} pieces={input.pieces} thickness={input.thickness} />
}
export function LinePicture({ input, slug }: { input: unknown; slug?: string }) {
  const { data } = useCatalog(slug, true)
  const i = input as LineInput
  return i.type === 'custom' ? <span aria-hidden="true" /> : <CounterPicture input={i} cat={data} slug={slug} />
}
/** The drawing with its sizes, on the customer's page and on paper. The workshop also gets the slabs. */
export function LineDrawing({ input, slug, on }: { input: unknown; slug?: string; on: 'customer' | 'quote' | 'factory' }) {
  const i = input as LineInput
  return i.type === 'custom' ? null : <Drawn input={i} slug={slug} factory={on === 'factory'} />
}
function Drawn({ input, slug, factory }: { input: CounterInput; slug?: string; factory: boolean }) {
  const { settings, tx } = useApp()
  const api = useApi<CounterMethods>()
  const { data } = useCatalog(slug, true)
  const shop = useLoad(() => slug ? api('site.company', { slug }) : Promise.resolve(null), [slug])
  const s = useStone(data, input, slug)
  const [box, px] = useWidth<HTMLDivElement>()
  const unit = shop.data?.unit ?? settings?.unit ?? 'cm', view = frame(input.pieces, 330)
  const many = input.pieces.length > 1
  return <div ref={box} className="drawn"><PlanView {...s} pieces={input.pieces} unit={unit} view={view} px={Math.min(px, 560)} letters={factory} />
    {factory && s.plan.slabs > 0 && <SlabSheet {...s} items={s.plan.parts.map(x => ({ key: x.key, part: x, piece: input.pieces[x.piece], name: partName(tx, x.kind, x.piece, many) }))} placed={s.plan.placed} slabs={s.plan.slabs} unit={unit} px={Math.min(px, 560)} />}</div>
}

/** Stone kinds, then the colours of one kind. */
export function StonePicker({ cat, value, onPick, slug }: { cat: Catalog; value: { materialId: string; colorId: string }; onPick(materialId: string, colorId: string): void; slug?: string }) {
  const { t, tx } = useApp()
  const shown = cat.materials.filter(m => (m.active && m.colors.some(c => c.active)) || m.id === value.materialId)
  const m = shown.find(x => x.id === value.materialId) ?? shown[0]
  return <div className="stones"><div className="chips" role="group" aria-label={t('نوع الحجر', 'Kind of stone')}>{shown.map(x => <button key={x.id} type="button" aria-pressed={x.id === m?.id} onClick={() => x.id !== m?.id && onPick(x.id, x.colors.find(c => c.active)?.id ?? x.colors[0].id)}>{tx(x.name)}</button>)}</div>
    {m && <div className="swatches2" role="group" aria-label={t('اللون', 'Colour')}>{m.colors.filter(c => c.active || c.id === value.colorId).map(c => <button key={c.id} type="button" aria-pressed={c.id === value.colorId && m.id === value.materialId} onClick={() => onPick(m.id, c.id)}><Swatch m={m} c={c} slug={slug} /><span>{tx(c.name)}</span></button>)}</div>}</div>
}
/** Side view of an edge, cut across. */
export function ProfileArt({ look }: { look: Profile }) {
  const d = { eased: 'M0 4h40q4 0 4 4v12q0 4-4 4H0z', bevel: 'M0 4h34l10 9v11H0z', bullnose: 'M0 4h34a10 10 0 0 1 0 20H0z', ogee: 'M0 4h26c2 7 6 7 9 8 6 2 9 6 9 12H0z', mitre: 'M0 4h44v32H30V18H0z' }[look]
  return <svg className="profile" viewBox="0 0 48 38" aria-hidden="true"><path d={d} /></svg>
}
export function ProfilePicker({ cat, value, onChange }: { cat: Catalog; value: string; onChange(id: string): void }) {
  const { t, tx } = useApp()
  return <div className="chips profiles" role="group" aria-label={t('شكل الحافة', 'Edge profile')}>{cat.edges.filter(e => e.active || e.id === value).map(e => <button key={e.id} type="button" aria-pressed={e.id === value} onClick={() => onChange(e.id)}><ProfileArt look={e.look} />{tx(e.name)}</button>)}</div>
}
export const ThicknessPick = ({ m, value, onChange }: { m?: Material; value: number; onChange(n: number): void }) => { const { t } = useApp(); return <Pick label={t('السماكة', 'Thickness')} value={String(value)} onChange={v => onChange(Number(v))} items={(m?.thicknesses ?? []).map(x => ({ id: String(x.mm), label: `${x.mm} ${t('مم', 'mm')}` }))} /> }

export function LineEditor({ value, onChange }: { value: unknown; onChange(input: unknown): void }) {
  const { t, has } = useApp()
  const cat = useCatalog()
  const v = value as LineInput
  const [last, setLast] = useState<CounterInput | null>(v.type === 'counter' ? v : null)
  return <Loaded from={cat}>{c => {
    const first = last ?? defaultInput(c)
    return <>
      <div className="chips kinds"><button type="button" aria-pressed={v.type === 'counter'} disabled={!first} onClick={() => v.type !== 'counter' && onChange(first)}>{t('رسم سطح', 'Drawing')}</button>
        <button type="button" aria-pressed={v.type === 'custom'} onClick={() => { if (v.type === 'counter') { setLast(v); onChange({ type: 'custom', title: t('خدمة إضافية', 'Extra service'), price: 0, cost: 0 }) } }}>{t('بند حر', 'Free line')}</button></div>
      {v.type === 'counter' ? <CounterEditor cat={c} value={v} onChange={onChange} reload={() => { forgetCatalog(); void cat.reload() }} />
        : <div className="grid2"><TextField label={t('الوصف', 'Description')} value={v.title} onChange={title => onChange({ ...v, title })} /><MoneyField label={t('السعر', 'Price')} value={v.price} onChange={price => onChange({ ...v, price })} />{has('costs') && <MoneyField label={t('الكلفة', 'Cost')} value={v.cost} onChange={cost => onChange({ ...v, cost })} />}</div>}
    </>
  }}</Loaded>
}

function CounterEditor({ cat, value: v, onChange, reload }: { cat: Catalog; value: CounterInput; onChange(v: CounterInput): void; reload(): void }) {
  const { t, tx, settings, toast } = useApp()
  const api = useApi<CounterMethods>()
  const { busy, act } = useAction()
  const [tab, setTab] = useState<'draw' | 'slabs' | 'compare'>('draw')
  const [name, setName] = useState<string | null>(null)
  const [box, px] = useWidth<HTMLDivElement>()
  const [moving, setMoving] = useState<string | null>(null)
  const up = (p: Partial<CounterInput>) => onChange({ ...v, ...p })
  const s = useStone(cat, v), m = cat.materials.find(x => x.id === v.materialId)
  const unit = settings!.unit, many = v.pieces.length > 1
  const lists = cat.lists.filter(l => l.active || l.id === v.listId)
  const items = s.plan.parts.map(x => ({ key: x.key, part: x, piece: v.pieces[x.piece], name: partName(tx, x.kind, x.piece, many) }))
  /** Freezes every piece where it is, then moves one. */
  const place = (key: string, want: CounterInput['layout'][string]) => {
    // A piece let go near the rim is pushed back onto the good part of the slab.
    const at = s.plan.placed.find(p => p.key === key)!, [w, h] = at.turned === want.turned ? [at.w, at.h] : [at.h, at.w], { trim } = cat.rates
    const hold = (n: number, room: number) => Math.max(trim, Math.min(n, room - trim))
    const to = { ...want, x: hold(want.x, s.material.slabW - w), y: hold(want.y, s.material.slabH - h) }
    const layout = { ...Object.fromEntries(s.plan.placed.map(p => [p.key, { slab: p.slab, x: p.x, y: p.y, turned: p.turned }])), [key]: to }
    const got = planCounter(s.material, { pieces: v.pieces, layout }, cat.fixtures, cat.rates)
    if (got.placed.find(p => p.key === key)?.byHand) up({ layout })
    else toast(t('ما بتوسع هون: طالعة برا اللوح أو فوق قطعة تانية', 'It does not fit there: off the slab or over another piece'), true)
  }
  const sel = s.plan.placed.find(p => p.key === moving)
  return <div className="counter" ref={box}>
    <StonePicker cat={cat} value={v} onPick={(a, b) => onChange(switchStone(cat, v, a, b))} />
    <ProfilePicker cat={cat} value={v.profile} onChange={profile => up({ profile })} />
    <div className="grid2"><ThicknessPick m={m} value={v.thickness} onChange={thickness => up({ thickness })} />
      {lists.length > 0 && <Pick label={t('قائمة السعر', 'Price list')} value={v.listId} onChange={listId => up({ listId })} items={[{ id: '', label: t('الأسعار الأساسية', 'Base prices') }, ...lists.map(l => ({ id: l.id, label: tx(l.name) }))]} />}</div>
    <div className="chips tabs2" role="group" aria-label={t('العرض', 'View')}>{([['draw', t('الرسم', 'Drawing')], ['slabs', `${t('الألواح', 'Slabs')} (${s.plan.slabs})`], ['compare', t('قارن بأحجار تانية', 'Compare stones')]] as const).map(([id, l]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{l}</button>)}</div>
    {tab === 'draw' && <>
      <div className="row"><select aria-label={t('ابدأ من شكل جاهز', 'Start from a ready shape')} value="" onChange={e => { const x = cat.templates.find(y => y.id === e.target.value); if (x) up({ pieces: defaultInput(cat, x.pieces)!.pieces, layout: {} }) }}><option value="">{t('ابدأ من شكل جاهز', 'Start from a ready shape')}</option>{cat.templates.map(x => <option key={x.id} value={x.id}>{tx(x.name)}</option>)}</select>
        {name === null ? <Button small kind="quiet" onClick={() => setName('')}>{t('احفظ الرسم كشكل جاهز', 'Save as a ready shape')}</Button>
          : <><input aria-label={t('اسم الشكل', 'Shape name')} placeholder={t('اسم الشكل', 'Shape name')} maxLength={60} value={name} onChange={e => setName(e.target.value)} /><Button small disabled={busy || !name.trim()} onClick={() => act(async () => { await api('templates.save', { name: { ar: name, en: name }, isPublic: false, pieces: v.pieces }); setName(null); reload() }, t('انحفظ', 'Saved'))}>{t('حفظ', 'Save')}</Button></>}</div>
      <Board key={m?.id ?? 'none'} input={v} cat={cat} material={(m ?? { ...NO_STONE }) as Material} color={s.color} photo={s.photo} unit={unit} onChange={onChange} />
    </>}
    {tab === 'slabs' && <div className="slabtab"><p className="muted">{t(`مستعمل ${Math.round(s.plan.usedPct)}% من ${s.plan.slabs} لوح. اسحب القطع لتمشّي العروق متل ما بدك.`, `${Math.round(s.plan.usedPct)}% of ${s.plan.slabs} slabs used. Drag pieces to line up the veins.`)}</p>
      <div className="row"><Button small disabled={!sel || !s.material.rotate} onClick={() => sel && place(sel.key, { slab: sel.slab, x: sel.x, y: sel.y, turned: !sel.turned })}>{t('لف القطعة المختارة', 'Turn the selected piece')}</Button><Button small kind="quiet" disabled={!Object.keys(v.layout).length} onClick={() => up({ layout: {} })}>{t('رجّع التوزيع التلقائي', 'Back to automatic')}</Button></div>
      <SlabSheet {...s} items={items} placed={s.plan.placed} slabs={s.plan.slabs} unit={unit} px={px} picked={moving} onPick={setMoving} onMove={place} /></div>}
    {tab === 'compare' && <Compare cat={cat} value={v} onChange={onChange} />}
    {cat.extras.some(e => e.active || v.extras.includes(e.id)) && <fieldset><legend>{t('خدمات', 'Services')}</legend><div className="row">{cat.extras.filter(e => e.active || v.extras.includes(e.id)).map(e => <Check key={e.id} label={tx(e.name)} value={v.extras.includes(e.id)} onChange={on => up({ extras: on ? [...v.extras, e.id] : v.extras.filter(x => x !== e.id) })} />)}</div></fieldset>}
  </div>
}

/** The same drawing in other stones. What is kept here is shown to the customer with its price. */
function Compare({ cat, value: v, onChange }: { cat: Catalog; value: CounterInput; onChange(v: CounterInput): void }) {
  const { t, tx, money } = useApp()
  const api = useApi()
  const all = [{ materialId: v.materialId, colorId: v.colorId }, ...v.alts]
  const prices = useLoad(() => Promise.all(all.map(a => api('quotes.price', { input: { ...switchStone(cat, v, a.materialId, a.colorId), alts: [] } }))), [JSON.stringify([v.pieces, v.thickness, v.profile, v.extras, v.listId, all])])
  const [pick, setPick] = useState({ materialId: v.materialId, colorId: v.colorId })
  const same = all.some(a => a.materialId === pick.materialId && a.colorId === pick.colorId)
  return <div className="compare"><p className="muted">{t('الزبون بيشوف هالبدائل بأسعارها بالعرض، قبل الخصم والضريبة.', 'The customer sees these alternatives with their prices, before discount and tax.')}</p>
    <ul className="wantlist">{all.map((a, n) => { const m = cat.materials.find(x => x.id === a.materialId), c = m?.colors.find(x => x.id === a.colorId), p = prices.data?.[n]; return <li key={`${a.materialId}${a.colorId}`}>{m && c ? <Swatch m={m} c={c} /> : <span />}<div><b>{m && tx(m.name)} {c && tx(c.name)}</b>{p?.problems.map((x, i) => <small key={i} className="problem">{tx(x)}</small>)}</div><strong>{p ? money(p.unitPrice) : '…'}</strong>
      {n === 0 ? <small>{t('المختار', 'Chosen')}</small> : <span className="row"><Button small onClick={() => onChange({ ...switchStone(cat, v, a.materialId, a.colorId), alts: v.alts.map((x, k) => (k === n - 1 ? { materialId: v.materialId, colorId: v.colorId } : x)) })}>{t('اختاره', 'Choose')}</Button><Button small kind="danger" onClick={() => onChange({ ...v, alts: v.alts.filter((_, k) => k !== n - 1) })}>{t('شيله', 'Remove')}</Button></span>}</li> })}</ul>
    {v.alts.length < 4 && <><StonePicker cat={cat} value={pick} onPick={(materialId, colorId) => setPick({ materialId, colorId })} /><Button disabled={same} onClick={() => onChange({ ...v, alts: [...v.alts, pick] })}>{t('ضيفه للمقارنة', 'Add to compare')}</Button></>}</div>
}

/** A new line starts in the stone of the line before it, on the customer's own price list. */
export async function newInput(call: RawCall, from?: { customerId: string; lines: { input: unknown }[] }): Promise<LineInput> {
  const cat = (await call('catalog.get', {})) as Catalog
  const start = defaultInput(cat, cat.templates[0]?.pieces)
  if (!start) return { type: 'custom', title: '–', price: 0, cost: 0 }
  const listId = cat.lists.find(l => l.active && from && l.customerIds.includes(from.customerId))?.id ?? ''
  const before = from?.lines.map(l => l.input as LineInput).findLast(i => i.type === 'counter')
  const input = { ...start, listId, pieces: start.pieces.map((p, n) => ({ ...p, id: `${randomId(5)}${n}` })) }
  if (!before) return input
  // Measuring or removal is charged once for a job, not once for each drawing.
  const extras = input.extras.filter(id => cat.extras.find(e => e.id === id)?.per !== 'job' || !from!.lines.some(l => (l.input as LineInput).type === 'counter' && (l.input as CounterInput).extras.includes(id)))
  return { ...switchStone(cat, input, before.materialId, before.colorId), thickness: before.thickness, profile: before.profile, listId: before.listId, extras }
}
