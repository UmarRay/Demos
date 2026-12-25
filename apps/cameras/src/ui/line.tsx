import { Loaded, LengthField, MoneyField, NumField, Pick, TextField, useApp, type RawCall } from '@sys/ui'
import { useState } from 'react'
import type { Catalog, Product } from '../system/catalog'
import type { LineInput } from '../system/input'
import { useCatalog } from './data'
import { GlyphIcon, SYSTEM } from './glyphs'

export function LinePicture({ input, slug }: { input: unknown; slug?: string }) {
  const { data } = useCatalog(slug)
  const i = input as LineInput
  const p = i.type === 'device' || i.type === 'recorder' ? data?.products.find(x => x.id === i.productId) : undefined
  if (p) return <GlyphIcon glyph={p.glyph} system={p.system} />
  if (i.type === 'cable') return <GlyphIcon glyph="switch" system={data?.cables.find(c => c.id === i.cableId)?.systems[0] ?? 'network'} />
  return i.type === 'recorder' ? <GlyphIcon glyph="recorder" system="video" /> : i.type === 'device' ? <GlyphIcon glyph="part" system="network" /> : <GlyphIcon glyph={i.type === 'care' ? 'motion' : 'part'} system="network" />
}

const standard = (p: Product) => Object.fromEntries(p.accessories.filter(a => a.standard).map(a => [a.productId, 1]))
export const deviceInput = (p: Product): LineInput => p.recorder
  ? { type: 'recorder', productId: p.id, accessories: standard(p), days: 30, hours: 24, cameras: 4, mbps: 16, driveId: '' }
  : { type: 'device', productId: p.id, accessories: standard(p) }

/** Products under their system, for any list that picks one. */
export function ProductPick({ cat, value, onChange, label, only }: { cat: Catalog; value: string; onChange(p: Product): void; label: string; only(p: Product): boolean }) {
  const { tx } = useApp()
  const list = cat.products.filter(p => (p.active || p.id === value) && only(p)).sort((a, b) => a.system.localeCompare(b.system))
  return <Pick label={label} value={value} onChange={id => { const p = list.find(x => x.id === id); if (p) onChange(p) }} items={[...(list.some(p => p.id === value) ? [] : [{ id: value, label: '–' }]), ...list.map(p => ({ id: p.id, label: `${tx(SYSTEM[p.system].name)}: ${tx(p.name)}${p.sku ? ` · ${p.sku}` : ''}` }))]} />
}
export function AccessoryFields({ cat, product, value, onChange }: { cat: Catalog; product?: Product; value: Record<string, number>; onChange(v: Record<string, number>): void }) {
  const { t, tx } = useApp()
  if (!product?.accessories.length) return null
  return <fieldset><legend>{t('الملحقات', 'Accessories')}</legend><div className="counts">{product.accessories.map(a => { const x = cat.products.find(p => p.id === a.productId), n = value[a.productId] ?? 0
    const set = (qty: number) => { const next = { ...value }; if (qty > 0) next[a.productId] = qty; else delete next[a.productId]; onChange(next) }
    return x && <div key={x.id}><span>{tx(x.name)}</span><button type="button" aria-label={`${t('أقل', 'Fewer')}: ${tx(x.name)}`} disabled={!n} onClick={() => set(n - 1)}>−</button><b>{n}</b><button type="button" aria-label={`${t('أكتر', 'More')}: ${tx(x.name)}`} disabled={n >= 99} onClick={() => set(n + 1)}>+</button></div> })}</div></fieldset>
}

export function LineEditor({ value, onChange }: { value: unknown; onChange(input: unknown): void }) {
  const { t, tx, has } = useApp()
  const from = useCatalog()
  const v = value as LineInput
  const kind = v.type === 'recorder' ? 'device' : v.type
  const [kept, keep] = useState<Partial<Record<LineInput['type'], LineInput>>>({})
  return <Loaded from={from}>{cat => {
    const sold = cat.products.filter(p => p.active && p.kind !== 'accessory' && p.kind !== 'drive')
    const first: Record<Exclude<LineInput['type'], 'recorder'>, LineInput | undefined> = {
      device: sold[0] && deviceInput(sold[0]), cable: cat.cables[0] && { type: 'cable', cableId: cat.cables[0].id, length: 50_000, runs: 1 }, care: cat.care[0] && { type: 'care', careId: cat.care[0].id, months: 12 },
      labour: { type: 'labour', title: t('ساعات عمل', 'Labour'), hours: 2 }, custom: { type: 'custom', title: t('بند إضافي', 'Extra item'), price: 0, cost: 0 },
    }
    const names = { device: t('جهاز', 'Device'), cable: t('كابل', 'Cable'), care: t('اشتراك', 'Care plan'), labour: t('ساعات عمل', 'Labour'), custom: t('بند حر', 'Free line') }
    const product = v.type === 'device' || v.type === 'recorder' ? cat.products.find(p => p.id === v.productId) : undefined
    return <>
      <div className="chips kinds">{(Object.keys(names) as (keyof typeof names)[]).map(k => <button key={k} type="button" aria-pressed={kind === k} disabled={!first[k]} onClick={() => { if (k === kind) return; keep({ ...kept, [kind]: v }); onChange(kept[k] ?? first[k]) }}>{names[k]}</button>)}</div>
      {(v.type === 'device' || v.type === 'recorder') && <><ProductPick cat={cat} label={t('الجهاز', 'Device')} value={v.productId} onChange={p => onChange(deviceInput(p))} only={p => p.kind !== 'accessory' && p.kind !== 'drive'} />
        {v.type === 'recorder' && <div className="grid2"><NumField label={t('عدد الكاميرات', 'Cameras')} value={v.cameras} onChange={n => onChange({ ...v, cameras: Math.max(0, Math.round(n)) })} /><NumField label={t('مجموع البيانات', 'Total bitrate')} suffix="Mbps" value={v.mbps} onChange={n => onChange({ ...v, mbps: Math.max(0, n) })} /><NumField label={t('أيام التسجيل', 'Days kept')} value={v.days} onChange={n => onChange({ ...v, days: Math.min(365, Math.max(1, Math.round(n))) })} /><NumField label={t('ساعات باليوم', 'Hours a day')} value={v.hours} onChange={n => onChange({ ...v, hours: Math.min(24, Math.max(1, n)) })} />
          <Pick label={t('أقراص التسجيل', 'Disks')} value={v.driveId} onChange={driveId => onChange({ ...v, driveId })} items={[{ id: '', label: t('الأوفر تلقائياً', 'Best price, automatic') }, ...cat.products.filter(p => p.kind === 'drive').map(p => ({ id: p.id, label: tx(p.name) }))]} /></div>}
        <AccessoryFields cat={cat} product={product} value={v.accessories} onChange={accessories => onChange({ ...v, accessories })} /></>}
      {v.type === 'cable' && <div className="grid2"><Pick label={t('نوع الكابل', 'Cable type')} value={v.cableId} onChange={cableId => onChange({ ...v, cableId })} items={cat.cables.map(c => ({ id: c.id, label: tx(c.name) }))} /><LengthField label={t('الطول الكامل', 'Total length')} unit="m" value={v.length} onChange={n => onChange({ ...v, length: Math.max(0, n) })} /><NumField label={t('عدد الخطوط', 'Runs')} value={v.runs} onChange={n => onChange({ ...v, runs: Math.max(1, Math.round(n)) })} /></div>}
      {v.type === 'care' && <div className="grid2"><Pick label={t('الاشتراك', 'Plan')} value={v.careId} onChange={careId => onChange({ ...v, careId })} items={cat.care.map(c => ({ id: c.id, label: tx(c.name) }))} /><NumField label={t('كم شهر', 'Months')} value={v.months} onChange={n => onChange({ ...v, months: Math.min(120, Math.max(1, Math.round(n))) })} /></div>}
      {v.type === 'labour' && <div className="grid2"><TextField label={t('الوصف', 'Description')} value={v.title} onChange={title => onChange({ ...v, title })} /><NumField label={t('الساعات', 'Hours')} value={v.hours} onChange={n => onChange({ ...v, hours: Math.max(0, n) })} /></div>}
      {v.type === 'custom' && <div className="grid2"><TextField label={t('الوصف', 'Description')} value={v.title} onChange={title => onChange({ ...v, title })} /><MoneyField label={t('السعر', 'Price')} value={v.price} onChange={price => onChange({ ...v, price })} />{has('costs') && <MoneyField label={t('الكلفة', 'Cost')} value={v.cost} onChange={cost => onChange({ ...v, cost })} />}</div>}
    </>
  }}</Loaded>
}
export async function newInput(call: RawCall): Promise<LineInput> {
  const cat = (await call('catalog.get', {})) as Catalog
  const p = cat.products.find(x => x.active && x.kind === 'device')
  return p ? deviceInput(p) : { type: 'custom', title: '–', price: 0, cost: 0 }
}
