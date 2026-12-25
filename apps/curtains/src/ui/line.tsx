import { MOUNTS, SIDES, defaultInput } from '../system/engine'
import type { Catalog } from '../system/catalog'
import type { LineInput, WindowInput } from '../system/input'
import type { CurtainMethods } from '../system'
import { LengthField, Loaded, MoneyField, Pick, TextField, useApi, useApp, useLoad, type RawCall } from '@sys/ui'
import type { Text, Unit } from '@sys/core'
import { useState } from 'react'
import { WindowArt } from './art'

/** Pictures on one screen share one request. */
const cache = new Map<string, { at: number; data: Promise<Catalog> }>()
export const forgetCatalog = () => cache.clear()
export function useCatalog(slug?: string) {
  const api = useApi<CurtainMethods>()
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

export function LinePicture({ input, slug }: { input: unknown; slug?: string }) {
  const { data } = useCatalog(slug)
  const i = input as LineInput
  if (i.type === 'custom') return <span aria-hidden="true" />
  const p = data?.products.find(x => x.id === i.productId)
  const color = data?.fabrics.find(f => f.id === i.fabricId)?.colors.find(c => c.id === i.colorId)?.hex ?? '#d9ccd0'
  return <WindowArt look={p?.look ?? 'roller'} color={color} width={i.width} height={i.height} />
}

/** Product, size, fabric and options. The shop floor and the public site use the same fields. */
export function WindowFields({ cat, value: v, onChange, unit, simple }: { cat: Catalog; value: WindowInput; onChange(v: WindowInput): void; unit?: Unit; simple?: boolean }) {
  const { t, tx } = useApp()
  const up = (p: Partial<WindowInput>) => onChange({ ...v, ...p })
  const p = cat.products.find(x => x.id === v.productId)
  const fabrics = cat.fabrics.filter(f => f.productIds.includes(v.productId) && (f.active || f.id === v.fabricId))
  const fabric = fabrics.find(f => f.id === v.fabricId)
  const list = (o: Record<string, Text>) => Object.entries(o).map(([id, l]) => ({ id, label: tx(l) }))
  return <>
    <div className="chips products" role="group" aria-label={t('المنتج', 'Product')}>{cat.products.filter(x => x.active || x.id === v.productId).map(x => <button key={x.id} type="button" aria-pressed={x.id === v.productId} onClick={() => onChange(defaultInput(cat, x.id, v.width, v.height))}>{tx(x.name)}</button>)}</div>
    <div className="grid2"><LengthField label={t('العرض', 'Width')} unit={unit} value={v.width} onChange={width => up({ width: Math.max(1, width) })} /><LengthField label={t('الارتفاع', 'Height')} unit={unit} value={v.height} onChange={height => up({ height: Math.max(1, height) })} /></div>
    {fabrics.length > 0 && <div className="field"><span className="lbl">{t('القماش واللون', 'Fabric and colour')}</span>
      {fabrics.map(f => <div key={f.id} className="swatches" role="group" aria-label={tx(f.name)}><span>{tx(f.name)}</span>{f.colors.map(c => <button key={c.id} type="button" title={tx(c.name)} aria-label={`${tx(f.name)} ${tx(c.name)}`} aria-pressed={f.id === v.fabricId && c.id === v.colorId} style={{ background: c.hex }} onClick={() => up({ fabricId: f.id, colorId: c.id })} />)}{f.id === v.fabricId && <em>{tx(fabric?.colors.find(c => c.id === v.colorId)?.name)}</em>}</div>)}</div>}
    <div className="grid2">
      {p?.kind === 'sewn' && <Pick label={t('الكشكشة', 'Heading')} value={v.headingId} onChange={headingId => up({ headingId })} items={p.headings.map(h => ({ id: h.id, label: `${tx(h.name)} ×${h.fullness}` }))} />}
      {p?.kind === 'sewn' && p.linings.length > 0 && <Pick label={t('البطانة', 'Lining')} value={v.liningId} onChange={liningId => up({ liningId })} items={p.linings.map(l => ({ id: l.id, label: tx(l.name) }))} />}
      {cat.options.filter(g => g.productIds.includes(v.productId)).map(g => <Pick key={g.id} label={tx(g.name)} value={v.options[g.id] ?? ''} items={[...(g.required ? [] : [{ id: '', label: t('بلا', 'None') }]), ...g.choices.map(c => ({ id: c.id, label: tx(c.name) }))]}
        onChange={id => { const options = { ...v.options }; if (id) options[g.id] = id; else delete options[g.id]; up({ options }) }} />)}
      {!simple && <><Pick label={t('مكان التركيب', 'Mount')} value={v.mount} onChange={mount => up({ mount: mount as WindowInput['mount'] })} items={list(MOUNTS)} /><Pick label={t('جهة الفتح أو التحكم', 'Opening or control side')} value={v.side} onChange={side => up({ side: side as WindowInput['side'] })} items={list(SIDES)} /></>}
    </div></>
}

export function LineEditor({ value, onChange }: { value: unknown; onChange(input: unknown): void }) {
  const { t, has } = useApp()
  const cat = useCatalog()
  const v = value as LineInput
  const [last, setLast] = useState<WindowInput | null>(v.type === 'window' ? v : null)
  return <Loaded from={cat}>{c => {
    const first = c.products.find(p => p.active)
    return <>
      <div className="chips kinds"><button type="button" aria-pressed={v.type === 'window'} disabled={!first} onClick={() => v.type !== 'window' && onChange(last ?? defaultInput(c, first!.id, 1500, 1500))}>{t('شباك', 'Window')}</button>
        <button type="button" aria-pressed={v.type === 'custom'} onClick={() => { if (v.type === 'window') { setLast(v); onChange({ type: 'custom', title: t('خدمة إضافية', 'Extra service'), price: 0, cost: 0 }) } }}>{t('بند حر', 'Free line')}</button></div>
      {v.type === 'window' ? <WindowFields cat={c} value={v} onChange={onChange} /> : <div className="grid2"><TextField label={t('الوصف', 'Description')} value={v.title} onChange={title => onChange({ ...v, title })} /><MoneyField label={t('السعر', 'Price')} value={v.price} onChange={price => onChange({ ...v, price })} />{has('costs') && <MoneyField label={t('الكلفة', 'Cost')} value={v.cost} onChange={cost => onChange({ ...v, cost })} />}</div>}
    </>
  }}</Loaded>
}
export async function newInput(call: RawCall): Promise<LineInput> {
  const cat = (await call('catalog.get', {})) as Catalog
  const p = cat.products.find(x => x.active)
  return p ? defaultInput(cat, p.id, 1500, 1500) : { type: 'custom', title: '–', price: 0, cost: 0 }
}
