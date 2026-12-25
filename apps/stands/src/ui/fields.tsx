import type { Text, Unit } from '@sys/core'
import { Button, LengthField, Loaded, MoneyField, Pick, TextField, useAction, useApi, useApp, useLoad, type RawCall } from '@sys/ui'
import { useMemo, useState } from 'react'
import type { StandMethods } from '../system'
import type { Catalog, Item } from '../system/catalog'
import { LOOK_NAMES, SIDE_NAMES } from '../system/engine'
import { defaultDesign } from '../system/generate'
import { LOOKS, SIDES, type Design, type LineInput, type StandInput } from '../system/input'
import { shrinkLogo } from './pictures'
import { PlanDrawing } from './plan'
import { Snap } from './stage'
import { modelOf } from './three/model'

/** Pictures on one screen share one request. */
const cache = new Map<string, { at: number; data: Promise<Catalog> }>()
export const forgetCatalog = () => cache.clear()
export function useCatalog(slug?: string) {
  const api = useApi<StandMethods>()
  const { me } = useApp()
  const key = slug ? `site ${slug}` : `user ${me.user?.id}`
  return useLoad(() => {
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < 30_000) return hit.data
    const data = slug ? api('site.catalog', { slug }) : api('catalog.get', {})
    cache.set(key, { at: Date.now(), data })
    data.catch(() => cache.delete(key))
    return data
  }, [key])
}
export const useModel = (cat: Catalog | undefined, d: Design | undefined) => useMemo(() => (cat && d ? modelOf(cat, d) : undefined), [cat, JSON.stringify(d)]) // eslint-disable-line

export function LinePicture({ input, slug }: { input: unknown; slug?: string }) {
  const { data } = useCatalog(slug)
  const i = input as LineInput
  const model = useModel(data, i.type === 'stand' ? i.design : undefined)
  if (i.type !== 'stand') return <span aria-hidden="true" />
  return model ? <Snap model={model} /> : <span className="snap wait" style={{ aspectRatio: '3 / 2' }} />
}
/** A big picture for the customer, the numbered plan for paper and the workshop. */
export function LineDrawing({ input, slug, on }: { input: unknown; slug?: string; on: 'customer' | 'quote' | 'factory' }) {
  const { data } = useCatalog(slug)
  const i = input as LineInput
  const model = useModel(data, i.type === 'stand' ? i.design : undefined)
  if (!model) return null
  return on === 'customer' ? <div className="bigsnaps"><Snap model={model} view="front" w={960} h={600} /><Snap model={model} view="eye" w={960} h={600} /></div> : <div className="paperplan">{on === 'quote' && <Snap model={model} w={900} h={560} />}<PlanDrawing model={model} /></div>
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) {
  return <label className="color"><input type="color" value={value} onChange={e => onChange(e.target.value)} /><span>{label}</span></label>
}
export function LogoField({ value, onChange }: { value: string; onChange(v: string): void }) {
  const { t } = useApp()
  const { busy, act } = useAction()
  return <div className="logo">{value && <img src={value} alt={t('الشعار', 'Logo')} />}
    <label className="btn plain small">{value ? t('غيّر الشعار', 'Change logo') : t('ارفع الشعار', 'Upload logo')}<input type="file" className="hidden" accept="image/png,image/jpeg,image/webp,image/svg+xml" disabled={busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void act(async () => onChange(await shrinkLogo(f))) }} /></label>
    {value && <Button small kind="quiet" onClick={() => onChange('')}>{t('شيله', 'Remove')}</Button>}</div>
}
const names = <K extends string>(all: readonly K[], map: Record<K, Text>, tx: (x: Text) => string) => all.map(id => ({ id, label: tx(map[id]) }))
/** Floor size, height and open sides, shared by the brief, the editor and the public site. */
export function SizeFields({ value: v, onChange, unit }: { value: Pick<Design, 'width' | 'depth' | 'height' | 'sides'>; onChange(p: Partial<Design>): void; unit?: Unit }) {
  const { t, tx } = useApp()
  const keep = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
  return <div className="grid3">
    <LengthField label={t('العرض على الممر', 'Width along the aisle')} unit={unit} value={v.width} onChange={n => onChange({ width: keep(n, 1000, 40_000) })} />
    <LengthField label={t('العمق', 'Depth')} unit={unit} value={v.depth} onChange={n => onChange({ depth: keep(n, 1000, 40_000) })} />
    <LengthField label={t('أعلى ارتفاع مسموح', 'Height limit')} unit={unit} value={v.height} onChange={n => onChange({ height: keep(n, 2000, 8000) })} />
    <Pick label={t('الجهات المفتوحة', 'Open sides')} value={v.sides} onChange={sides => onChange({ sides })} items={names(SIDES, SIDE_NAMES, tx)} />
  </div>
}
function Qty({ item, qty, set }: { item: Item; qty: number; set(n: number): void }) {
  const { t, tx } = useApp()
  return <li className={qty ? 'on' : ''}><span>{tx(item.name)}</span><div className="qty"><button type="button" aria-label={`${t('أقل', 'Fewer')}: ${tx(item.name)}`} disabled={!qty} onClick={() => set(qty - 1)}>−</button><b>{qty}</b><button type="button" aria-label={`${t('أكتر', 'More')}: ${tx(item.name)}`} disabled={qty >= 20} onClick={() => set(qty + 1)}>+</button></div></li>
}
/** Every part of a stand. Used on a quote line and when changing an idea by hand. */
export function StandFields({ cat, value: d, onChange }: { cat: Catalog; value: Design; onChange(d: Design): void }) {
  const { t, tx } = useApp()
  const up = (p: Partial<Design>) => onChange({ ...d, ...p })
  const qty = (id: string) => d.items.find(i => i.id === id)?.qty ?? 0
  const setQty = (id: string, n: number) => up({ items: n < 1 ? d.items.filter(i => i.id !== id) : qty(id) ? d.items.map(i => (i.id === id ? { id, qty: n } : i)) : [...d.items, { id, qty: n }] })
  return <>
    <SizeFields value={d} onChange={up} />
    <div className="grid2">
      <Pick label={t('نوع البناء', 'Build type')} value={d.buildId} onChange={buildId => up({ buildId })} items={[...(cat.builds.some(b => b.id === d.buildId) ? [] : [{ id: d.buildId, label: t('اختار', 'Choose') }]), ...cat.builds.filter(b => b.active || b.id === d.buildId).map(b => ({ id: b.id, label: tx(b.name) }))]} />
      {cat.options.map(g => <Pick key={g.id} label={tx(g.name)} value={d.options[g.id] ?? ''} items={[...(g.required && d.options[g.id] ? [] : [{ id: '', label: g.required ? t('اختار', 'Choose') : t('بلا', 'None') }]), ...g.choices.map(c => ({ id: c.id, label: tx(c.name) }))]}
        onChange={id => { const options = { ...d.options }; if (id) options[g.id] = id; else delete options[g.id]; up({ options }) }} />)}
    </div>
    <div className="field"><span className="lbl">{t('الطابع', 'Style')}</span><div className="chips" role="group" aria-label={t('الطابع', 'Style')}>{LOOKS.map(l => <button key={l} type="button" aria-pressed={d.look === l} onClick={() => up({ look: l })}>{tx(LOOK_NAMES[l])}</button>)}</div></div>
    <div className="grid2"><TextField label={t('الاسم على الستاند', 'Name on the stand')} maxLength={40} value={d.brand} onChange={brand => up({ brand })} /><div className="field"><span className="lbl">{t('الشعار والألوان', 'Logo and colours')}</span><div className="row"><LogoField value={d.logo} onChange={logo => up({ logo })} /><ColorField label={t('أساسي', 'Main')} value={d.main} onChange={main => up({ main })} /><ColorField label={t('تاني', 'Second')} value={d.accent} onChange={accent => up({ accent })} /></div></div></div>
    <div className="field"><span className="lbl">{t('القطع', 'Pieces')}</span><ul className="pieces">{cat.items.filter(i => i.active || qty(i.id)).map(i => <Qty key={i.id} item={i} qty={qty(i.id)} set={n => setQty(i.id, n)} />)}</ul></div>
    <div className="row"><Button small onClick={() => up({ plan: (d.plan + 1) % 4 })}>{t('توزيع تاني للقطع', 'Another arrangement')}</Button><Button small onClick={() => up({ flip: !d.flip })}>{t('اقلب يمين وشمال', 'Mirror')}</Button></div>
  </>
}

export function LineEditor({ value, onChange }: { value: unknown; onChange(input: unknown): void }) {
  const { t, has } = useApp()
  const cat = useCatalog()
  const v = value as LineInput
  const [last, setLast] = useState<StandInput | null>(v.type === 'stand' ? v : null)
  return <Loaded from={cat}>{c => <>
    <div className="chips kinds"><button type="button" aria-pressed={v.type === 'stand'} onClick={() => v.type !== 'stand' && onChange(last ?? { type: 'stand', design: defaultDesign(c), event: '', handover: '' })}>{t('ستاند', 'Stand')}</button>
      <button type="button" aria-pressed={v.type === 'custom'} onClick={() => { if (v.type === 'stand') { setLast(v); onChange({ type: 'custom', title: t('خدمة إضافية', 'Extra service'), price: 0, cost: 0 }) } }}>{t('بند حر', 'Free line')}</button></div>
    {v.type === 'stand' ? <><div className="grid2"><TextField label={t('المعرض', 'Show')} maxLength={200} value={v.event} onChange={event => onChange({ ...v, event })} /><TextField label={t('يوم تسليم الستاند', 'Handover day')} type="date" value={v.handover} onChange={handover => onChange({ ...v, handover })} /></div><StandFields cat={c} value={v.design} onChange={design => onChange({ ...v, design })} /></>
      : <div className="grid2"><TextField label={t('الوصف', 'Description')} value={v.title} onChange={title => onChange({ ...v, title })} /><MoneyField label={t('السعر', 'Price')} value={v.price} onChange={price => onChange({ ...v, price })} />{has('costs') && <MoneyField label={t('الكلفة', 'Cost')} value={v.cost} onChange={cost => onChange({ ...v, cost })} />}</div>}
  </>}</Loaded>
}
export async function newInput(call: RawCall): Promise<LineInput> {
  const cat = (await call('catalog.get', {})) as Catalog
  return cat.builds.some(b => b.active) ? { type: 'stand', design: defaultDesign(cat), event: '', handover: '' } : { type: 'custom', title: '–', price: 0, cost: 0 }
}
