import type { Line } from '@sys/core'
import { Button, Loaded, MoneyField, TextField, useApp, type RawCall } from '@sys/ui'
import { useState } from 'react'
import type { Region } from '../system/catalog'
import { defaultDesign } from '../system/engine'
import type { Design, LineInput } from '../system/input'
import { HouseArt } from './art'
import { Designer } from './designer'
import { useCatalog } from './parts'
import { FloorPlan } from './plan'
import { Stage, type Mode } from './stage'
import type { Catalog } from './types'

export function LinePicture({ input, slug }: { input: unknown; slug?: string }) {
  const { data } = useCatalog(slug)
  const i = input as LineInput
  return i.type === 'custom' || !data ? <span aria-hidden="true" /> : <HouseArt cat={data} d={i} />
}

/** Customers turn their building around; paper gets the floor plan. */
export function LineDrawing({ input, slug, on }: { input: unknown; slug?: string; on: 'customer' | 'quote' | 'factory' }) {
  const { t } = useApp()
  const { data } = useCatalog(slug)
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<Mode>('out')
  const i = input as LineInput
  if (i.type === 'custom' || !data) return null
  if (on !== 'customer') return <div className="paperplan"><FloorPlan cat={data} d={i} /></div>
  return open ? <div className="lookaround"><Stage cat={data} d={i} mode={mode} setMode={setMode} /></div>
    : <Button small onClick={() => setOpen(true)}>{t('شوفه ثلاثي الأبعاد مع المخطط', 'See it in 3D with the floor plan')}</Button>
}

/** The area sets the delivery price. A postcode finds it. */
export function RegionField({ regions, value, onChange }: { regions: Region[]; value: string; onChange(id: string): void }) {
  const { t, tx } = useApp()
  const [code, setCode] = useState('')
  const found = regions.find(r => r.codes.includes(code.trim()))
  return <div className="regionfield"><div className="field"><label htmlFor="region-pick">{t('منطقة التوصيل', 'Delivery area')}</label><select id="region-pick" value={value} onChange={e => onChange(e.target.value)}><option value="">{t('لسا ما بعرف', 'Not sure yet')}</option>{regions.filter(r => r.active || r.id === value).map(r => <option key={r.id} value={r.id}>{tx(r.name)}</option>)}</select></div>
    <div className="field"><label htmlFor="region-code">{t('أو رمز المنطقة', 'Or your area code')}</label><input id="region-code" dir="ltr" inputMode="numeric" maxLength={20} value={code} placeholder={regions[0]?.codes[0]} onChange={e => { setCode(e.target.value); const hit = regions.find(r => r.active && r.codes.includes(e.target.value.trim())); if (hit) onChange(hit.id) }} />{code.trim().length > 1 && !found && <small>{t('ما لقينا هالرمز، اختار من القائمة.', 'We do not know this code. Pick from the list.')}</small>}</div></div>
}

export function LineEditor({ value, onChange }: { value: unknown; onChange(input: unknown): void }) {
  const { t, has } = useApp()
  const cat = useCatalog()
  const v = value as LineInput
  const [last, setLast] = useState<Design | null>(v.type === 'design' ? v : null)
  return <Loaded from={cat}>{c => {
    const first = c.models.find(m => m.active)
    return <>
      <div className="chips kinds"><button type="button" aria-pressed={v.type === 'design'} disabled={!first} onClick={() => v.type !== 'design' && onChange(last ?? defaultDesign(c, first!.id))}>{t('بناء مصمم', 'Designed building')}</button>
        <button type="button" aria-pressed={v.type === 'custom'} onClick={() => { if (v.type === 'design') { setLast(v); onChange({ type: 'custom', title: t('خدمة إضافية', 'Extra service'), price: 0, cost: 0 }) } }}>{t('بند حر', 'Free line')}</button></div>
      {v.type === 'design' ? <><Designer cat={c} value={v} onChange={onChange} /><RegionField regions={c.regions} value={v.regionId} onChange={regionId => onChange({ ...v, regionId })} /></>
        : <div className="grid2"><TextField label={t('الوصف', 'Description')} value={v.title} onChange={title => onChange({ ...v, title })} /><MoneyField label={t('السعر', 'Price')} value={v.price} onChange={price => onChange({ ...v, price })} />{has('costs') && <MoneyField label={t('الكلفة', 'Cost')} value={v.cost} onChange={cost => onChange({ ...v, cost })} />}</div>}
    </>
  }}</Loaded>
}
/** A new line goes to the same area as the buildings already on the quote. */
export async function newInput(call: RawCall, from?: { lines: Line[] }): Promise<LineInput> {
  const cat = (await call('catalog.get', {})) as Catalog, model = cat.models.find(m => m.active)
  const before = from?.lines.map(l => l.input as LineInput).findLast(i => i.type === 'design')
  return model ? defaultDesign(cat, model.id, before?.regionId) : { type: 'custom', title: '–', price: 0, cost: 0 }
}
