import { Loaded, MoneyField, TextField, useApi, useApp, useLoad, type RawCall } from '@sys/ui'
import type { Line } from '@sys/core'
import { useState } from 'react'
import type { WindowMethods } from '../system'
import type { Catalog } from '../system/catalog'
import { shapeInput } from '../system/engine'
import type { LineInput, UnitInput } from '../system/input'
import { Designer, ShapePick, SystemPick } from './designer'
import { UnitDrawing } from './drawing'

/** Pictures on one screen share one request. */
const cache = new Map<string, { at: number; data: Promise<Catalog> }>()
export const forgetCatalog = () => cache.clear()
export function useCatalog(slug?: string) {
  const api = useApi<WindowMethods>()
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
  return i.type === 'custom' || !data ? <span aria-hidden="true" /> : <UnitDrawing input={i} cat={data} />
}
/** The drawing with its measurements, for the customer, the printed quote and the workshop. */
export function LineDrawing({ input, slug, on }: { input: unknown; slug?: string; on: 'customer' | 'quote' | 'factory' }) {
  const { data } = useCatalog(slug)
  const { me, t } = useApp()
  const i = input as LineInput
  if (i.type === 'custom' || !data) return null
  return <figure className={`linedraw ${on}`}><UnitDrawing input={i} cat={data} dims={on === 'factory' ? 'mm' : me.company?.settings.unit ?? 'cm'} /><figcaption>{t('منظر من جوّا', 'Seen from inside')}{on === 'factory' && ` (${t('مم', 'mm')})`}</figcaption></figure>
}

export function LineEditor({ value, onChange }: { value: unknown; onChange(input: unknown): void }) {
  const { t, has } = useApp()
  const cat = useCatalog()
  const v = value as LineInput
  const [last, setLast] = useState<UnitInput | null>(null)
  return <Loaded from={cat}>{c => {
    const first = c.systems.find(p => p.active)
    return <>
      <div className="chips kinds"><button type="button" aria-pressed={v.type === 'unit'} disabled={!first} onClick={() => v.type !== 'unit' && onChange(last ?? shapeInput(c, first!.id, 'two'))}>{t('شباك أو باب', 'Window or door')}</button>
        <button type="button" aria-pressed={v.type === 'custom'} onClick={() => { if (v.type === 'unit') { setLast(v); onChange({ type: 'custom', title: t('خدمة إضافية', 'Extra service'), price: 0, cost: 0 }) } }}>{t('بند حر', 'Free line')}</button></div>
      {v.type === 'unit' ? <><SystemPick cat={c} value={v} onChange={onChange} /><details className="ready"><summary>{t('ابدأ من شكل جاهز', 'Start from a ready shape')}</summary><ShapePick cat={c} value={v} onChange={onChange} /></details><Designer cat={c} value={v} onChange={onChange} /></>
        : <div className="grid2"><TextField label={t('الوصف', 'Description')} value={v.title} onChange={title => onChange({ ...v, title })} /><MoneyField label={t('السعر', 'Price')} value={v.price} onChange={price => onChange({ ...v, price })} />{has('costs') && <MoneyField label={t('الكلفة', 'Cost')} value={v.cost} onChange={cost => onChange({ ...v, cost })} />}</div>}
    </>
  }}</Loaded>
}
/** A new unit starts with the system, colours and hardware of the one before it, because a house is usually all the same. */
export async function newInput(call: RawCall, from?: { lines: Line[] }): Promise<LineInput> {
  const cat = (await call('catalog.get', {})) as Catalog
  const before = from?.lines.map(l => l.input as LineInput).findLast(i => i.type === 'unit')
  const s = cat.systems.find(x => x.active && x.id === before?.systemId) ?? cat.systems.find(x => x.active)
  return s ? shapeInput(cat, s.id, 'two', undefined, before && { ...before, options: Object.fromEntries(Object.entries(before.options).filter(([g]) => cat.extras.find(e => e.id === g)?.required)) }) : { type: 'custom', title: '–', price: 0, cost: 0 }
}
