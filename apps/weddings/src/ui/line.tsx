import { Button, Loaded, MoneyField, NumField, NumberBox, TextField, useApi, useApp, useLoad, type RawCall } from '@sys/ui'
import { useState } from 'react'
import type { WeddingMethods } from '../system'
import type { Catalog, Ingredient, RecipeItem } from '../system/catalog'
import { SIZE_NAMES, designInput, sized } from '../system/engine'
import type { DesignInput, LineInput } from '../system/input'
import type { PublicCatalog } from '../system/methods'
import { DesignArt, RentalArt, StemArt, type Stem } from './art'

/** Pictures on one screen share one request. */
const cache = new Map<string, { at: number; data: Promise<unknown> }>()
export const forgetCatalog = () => cache.clear()
function useShared<T>(key: string, load: () => Promise<T>) {
  return useLoad(() => {
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < 30_000) return hit.data as Promise<T>
    const data = load()
    cache.set(key, { at: Date.now(), data })
    data.catch(() => cache.delete(key))
    return data
  }, [key])
}
export function useCatalog() {
  const api = useApi<WeddingMethods>()
  const { me } = useApp()
  return useShared<Catalog>(`user ${me.user?.id}`, () => api('catalog.get', {}))
}
export function usePublicCatalog(slug: string) {
  const api = useApi<WeddingMethods>()
  return useShared<PublicCatalog>(`site ${slug}`, () => api('site.catalog', { slug }))
}

type Drawable = Pick<Catalog, 'designs' | 'rentals' | 'ingredients'> | PublicCatalog
type Pick<T, K extends keyof T> = { [P in K]: T[P] }
export const stemsOf = (recipe: RecipeItem[], ingredients: { id: string; look: Ingredient['look']; hex: string }[]): Stem[] =>
  recipe.flatMap(r => { const g = ingredients.find(x => x.id === r.id); return g ? [{ look: g.look, hex: g.hex, qty: r.qty }] : [] })
export function ItemArt({ cat, kind, id, recipe }: { cat: Drawable | undefined; kind: 'design' | 'rental'; id: string; recipe?: RecipeItem[] | null }) {
  if (!cat) return <span className="art blank" />
  if (kind === 'rental') { const r = cat.rentals.find(x => x.id === id); return r ? <RentalArt look={r.look} photo={r.photo} /> : <span className="art blank" /> }
  const d = cat.designs.find(x => x.id === id)
  return d ? <DesignArt look={d.look} photo={d.photo} stems={stemsOf(recipe ?? d.recipe, cat.ingredients)} /> : <span className="art blank" />
}
const ICONS = { delivery: 'M6 90V44h92v66H6zM98 66h34l26 24v20H98zM40 126a14 14 0 1 0 0-28 14 14 0 0 0 0 28ZM126 126a14 14 0 1 0 0-28 14 14 0 0 0 0 28Z', crew: 'M56 74a18 18 0 1 0 0-36 18 18 0 0 0 0 36ZM22 128c0-28 14-40 34-40s34 12 34 40zM112 78a15 15 0 1 0 0-30 15 15 0 0 0 0 30ZM98 92c26-8 46 6 46 36H98z', custom: 'M40 26h64l22 22v88H40zM58 66h50M58 86h50M58 106h30' }
const Plain = ({ d }: { d: string }) => <svg className="art" viewBox="-18 -18 200 200" aria-hidden="true"><path d="M-18-18h200v200h-200z" fill="#e4e9dd" /><path d={d} fill="none" stroke="#1f4a3a" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" /></svg>

function Picture({ cat, input: i }: { cat: Drawable | undefined; input: LineInput }) {
  if (i.type === 'design') return <ItemArt cat={cat} kind="design" id={i.designId} recipe={i.recipe} />
  if (i.type === 'rental') return <ItemArt cat={cat} kind="rental" id={i.rentalId} />
  return <Plain d={ICONS[i.type]} />
}
const StaffPicture = ({ input }: { input: LineInput }) => <Picture cat={useCatalog().data} input={input} />
const PublicPicture = ({ input, slug }: { input: LineInput; slug: string }) => <Picture cat={usePublicCatalog(slug).data} input={input} />
export const LinePicture = ({ input, slug }: { input: unknown; slug?: string }) => slug ? <PublicPicture input={input as LineInput} slug={slug} /> : <StaffPicture input={input as LineInput} />

export const UNITS = { stem: { ar: 'غصن', en: 'stems' }, pc: { ar: 'قطعة', en: 'pc' }, m: { ar: 'م', en: 'm' } }
/** Quantities of a recipe, shared by the quote line and the design form. */
export function RecipeEditor({ value, onChange, ingredients }: { value: RecipeItem[]; onChange(r: RecipeItem[]): void; ingredients: Ingredient[] }) {
  const { t, tx } = useApp()
  const left = ingredients.filter(g => g.active && !value.some(r => r.id === g.id))
  return <div className="recipe">{value.map(r => { const g = ingredients.find(x => x.id === r.id); return <div key={r.id}>
    {g && <StemArt look={g.look} hex={g.hex} />}<span>{tx(g?.name) || t('مكوّن محذوف', 'Removed ingredient')}</span>
    <NumberBox aria-label={`${t('الكمية', 'Quantity')} ${tx(g?.name)}`} value={r.qty} onChange={n => onChange(value.map(x => (x.id === r.id ? { ...x, qty: Math.max(0.1, n ?? 1) } : x)))} /><i>{tx(UNITS[g?.unit ?? 'pc'])}</i>
    <Button small kind="danger" onClick={() => onChange(value.filter(x => x.id !== r.id))}>{t('شيل', 'Remove')}</Button></div> })}
    {left.length > 0 && <select aria-label={t('زيد مكوّن', 'Add an ingredient')} value="" onChange={e => onChange([...value, { id: e.target.value, qty: 1 }])}><option value="">{t('زيد مكوّن', 'Add an ingredient')}</option>{left.map(g => <option key={g.id} value={g.id}>{tx(g.name)}</option>)}</select>}</div>
}

export function LineEditor({ value, onChange }: { value: unknown; onChange(input: unknown): void }) {
  const { t, tx, has } = useApp()
  const cat = useCatalog()
  const v = value as LineInput
  const [kept, keep] = useState<Partial<Record<LineInput['type'], LineInput>>>({})
  const up = (p: object) => onChange({ ...v, ...p })
  return <Loaded from={cat}>{c => {
    const design = c.designs.find(d => d.active), rental = c.rentals.find(r => r.active)
    const start: Record<LineInput['type'], LineInput | null> = {
      design: design ? designInput(design.id) : null, rental: rental ? { type: 'rental', rentalId: rental.id, adjust: 0 } : null,
      delivery: { type: 'delivery', km: 10, trips: 2 }, crew: { type: 'crew', people: 2, hours: 4, task: '' }, custom: { type: 'custom', title: t('خدمة إضافية', 'Extra service'), price: 0, cost: 0 },
    }
    const names = { design: t('تصميم ورد', 'Floral design'), rental: t('قطعة تأجير', 'Rental'), delivery: t('توصيل', 'Delivery'), crew: t('فريق تركيب', 'Crew'), custom: t('بند حر', 'Free line') }
    const adjust = (v.type === 'design' || v.type === 'rental') && <NumField label={t('تعديل السعر باليد', 'Change the price by hand')} suffix="%" hint={t(`لحد ${c.rules.maxAdjust}% بالزايد أو الناقص. الزبون ما بيشوفه.`, `Up to ${c.rules.maxAdjust}% either way. The customer does not see it.`)} value={v.adjust} onChange={adjust => up({ adjust })} />
    return <>
      <div className="chips kinds" role="group" aria-label={t('نوع البند', 'Kind of line')}>{(Object.keys(names) as LineInput['type'][]).map(k => <button key={k} type="button" aria-pressed={v.type === k} disabled={!start[k]} onClick={() => { if (k !== v.type) { keep({ ...kept, [v.type]: v }); onChange(kept[k] ?? start[k]) } }}>{names[k]}</button>)}</div>
      {v.type === 'design' && <>
        <div className="picks" role="group" aria-label={names.design}>{c.designs.filter(d => d.active || d.id === v.designId).map(d => <button key={d.id} type="button" aria-pressed={d.id === v.designId} onClick={() => onChange({ ...designInput(d.id, v.size), adjust: v.adjust })}><ItemArt cat={c} kind="design" id={d.id} /><span>{tx(d.name)}</span></button>)}</div>
        <DesignFields c={c} v={v} up={up} />{adjust}</>}
      {v.type === 'rental' && <>
        <div className="picks" role="group" aria-label={names.rental}>{c.rentals.filter(r => r.active || r.id === v.rentalId).map(r => <button key={r.id} type="button" aria-pressed={r.id === v.rentalId} onClick={() => up({ rentalId: r.id })}><ItemArt cat={c} kind="rental" id={r.id} /><span>{tx(r.name)}<small>{t(`عنا ${r.stock}`, `${r.stock} in stock`)}</small></span></button>)}</div>{adjust}</>}
      {v.type === 'delivery' && <div className="grid2"><NumField label={t('المسافة للقاعة', 'Distance to the venue')} suffix={t('كم', 'km')} value={v.km} onChange={n => up({ km: Math.max(0, Math.round(n)) })} /><NumField label={t('عدد الطلعات', 'Van trips')} value={v.trips} onChange={n => up({ trips: Math.max(1, Math.round(n)) })} /></div>}
      {v.type === 'crew' && <div className="grid2"><TextField label={t('شو الشغل', 'What for')} placeholder={t('تركيب وفك', 'Set-up and take-down')} value={v.task} onChange={task => up({ task })} /><NumField label={t('عدد الأشخاص', 'People')} value={v.people} onChange={n => up({ people: Math.max(1, Math.round(n)) })} /><NumField label={t('ساعات لكل شخص', 'Hours each')} value={v.hours} onChange={n => up({ hours: Math.max(0.5, n) })} /></div>}
      {v.type === 'custom' && <div className="grid2"><TextField label={t('الوصف', 'Description')} value={v.title} onChange={title => up({ title })} /><MoneyField label={t('السعر', 'Price')} value={v.price} onChange={price => up({ price })} />{has('costs') && <MoneyField label={t('الكلفة', 'Cost')} value={v.cost} onChange={cost => up({ cost })} />}</div>}
    </>
  }}</Loaded>
}
function DesignFields({ c, v, up }: { c: Catalog; v: DesignInput; up(p: object): void }) {
  const { t, tx } = useApp()
  const d = c.designs.find(x => x.id === v.designId)
  if (!d) return null
  return <>
    <div className="row between"><div className="chips" role="group" aria-label={t('الحجم', 'Size')}>{(Object.keys(SIZE_NAMES) as DesignInput['size'][]).map(k => <button key={k} type="button" aria-pressed={!v.recipe && v.size === k} onClick={() => up({ size: k, recipe: null })}>{tx(SIZE_NAMES[k])}</button>)}</div>
      {v.recipe ? <Button small onClick={() => up({ recipe: null })}>{t('رجّع وصفة الكتالوج', 'Back to the catalog recipe')}</Button> : <Button small onClick={() => up({ recipe: sized(d, v.size, c.ingredients) })}>{t('عدّل الوصفة لهالبند', 'Change the recipe for this line')}</Button>}</div>
    {v.recipe && <RecipeEditor value={v.recipe} ingredients={c.ingredients} onChange={recipe => up({ recipe })} />}</>
}
export async function newInput(call: RawCall): Promise<LineInput> {
  const d = ((await call('catalog.get', {})) as Catalog).designs.find(x => x.active)
  return d ? designInput(d.id) : { type: 'custom', title: '–', price: 0, cost: 0 }
}
