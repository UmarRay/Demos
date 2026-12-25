import { currencyDigits, fromMinor, fromMm, toMinor, toMm } from '@sys/core'
import { Badge, Button, Check, Empty, Icon, LengthField, Loaded, MoneyField, NumField, NumberBox, Page, Pick, TextPair, UNIT_NAMES, useApp } from '@sys/ui'
import { useState } from 'react'
import type { Kind, Model, RoofShape, SizeTable } from '../system/catalog'
import { KINDS, ROOFS, defaultDesign } from '../system/engine'
import { HouseArt } from './art'
import { EMPTY, EditModal, ModelTicks, Remove, SupplierPick, useEditor, type Draft } from './editor'
import { useSize } from './parts'

const newModel = (supplierId: string): Draft<Model> => ({
  name: EMPTY, about: EMPTY, kind: 'house', supplierId, active: true, isPublic: false, wheels: false, costPct: 65, table: { lengths: [6000, 8000], widths: [3000], prices: [[0, 0]] },
  heights: [{ mm: 2700, perM: 0, costPerM: 0 }], roofs: [{ shape: 'gable', perM2: 0, costPerM2: 0 }], included: [], innerWall: { perM: 0, costPerM: 0, door: 0, doorCost: 0 },
})

/** Base prices: lengths across, widths down. An empty cell is a size that is not made. */
function SizeEditor({ value: v, onChange }: { value: SizeTable; onChange(t: SizeTable): void }) {
  const { t, tx, settings } = useApp()
  const cur = settings!.currency, unit = settings!.unit
  const sorted = (next: SizeTable): SizeTable => {
    // Sizes may be typed in any order; the table keeps them rising.
    const cols = next.lengths.map((n, i) => [n, i]).sort((a, b) => a[0] - b[0]), rows = next.widths.map((n, i) => [n, i]).sort((a, b) => a[0] - b[0])
    return { lengths: cols.map(c => c[0]), widths: rows.map(r => r[0]), prices: rows.map(r => cols.map(c => next.prices[r[1]][c[1]])) }
  }
  const head = (side: 'lengths' | 'widths', i: number) => <div className="sizehead"><NumberBox aria-label={`${side === 'lengths' ? t('الطول', 'Length') : t('العرض', 'Width')} ${i + 1}`} value={fromMm(v[side][i], unit)} onChange={n => onChange({ ...v, [side]: v[side].map((x, k) => (k === i ? toMm(n ?? 0, unit) : x)) })} onBlur={() => onChange(sorted(v))} />
    <button type="button" aria-label={t('شيل هالمقاس', 'Remove this size')} disabled={v[side].length < 2} onClick={() => onChange(side === 'lengths' ? { ...v, lengths: v.lengths.filter((_, k) => k !== i), prices: v.prices.map(r => r.filter((_, k) => k !== i)) } : { ...v, widths: v.widths.filter((_, k) => k !== i), prices: v.prices.filter((_, k) => k !== i) })}>×</button></div>
  return <><div className="sheet"><table><thead><tr><th className="corner">{t('العرض', 'Width')} ↓ {t('الطول', 'Length')} → ({tx(UNIT_NAMES[unit])})</th>{v.lengths.map((_, i) => <th key={i}>{head('lengths', i)}</th>)}</tr></thead>
    <tbody>{v.widths.map((w, r) => <tr key={r}><th>{head('widths', r)}</th>{v.lengths.map((l, c) => <td key={c}><NumberBox aria-label={`${fromMm(l, unit)} × ${fromMm(w, unit)}`} placeholder="–" value={v.prices[r][c] === null ? null : Number(fromMinor(v.prices[r][c]!, cur).toFixed(currencyDigits(cur)))}
      onChange={n => onChange({ ...v, prices: v.prices.map((row, a) => (a === r ? row.map((p, b) => (b === c ? (n === null ? null : toMinor(n, cur)) : p)) : row)) })} /></td>)}</tr>)}</tbody></table></div>
    <div className="row"><Button small disabled={v.lengths.length >= 40} onClick={() => onChange({ ...v, lengths: [...v.lengths, v.lengths.at(-1)! + 1000], prices: v.prices.map(r => [...r, null]) })}>{t('زيد طول', 'Add a length')}</Button><Button small disabled={v.widths.length >= 40} onClick={() => onChange({ ...v, widths: [...v.widths, v.widths.at(-1)! + 500], prices: [...v.prices, v.lengths.map(() => null)] })}>{t('زيد عرض', 'Add a width')}</Button><small>{t('الخانة الفاضية: مقاس ما منصنعه.', 'An empty cell is a size you do not make.')}</small></div></>
}

export function ModelsPage() {
  const { t, tx, money } = useApp()
  const { api, cat, suppliers, busy, save } = useEditor()
  const { long } = useSize()
  const [f, set] = useState<Draft<Model> | null>(null)
  const [bulk, setBulk] = useState<{ modelIds: string[]; pct: number } | null>(null)
  const up = (p: Partial<Model>) => set({ ...f!, ...p })
  return <Page title={t('الموديلات والأسعار', 'Models and prices')} actions={<><Button disabled={!cat.data?.models.length} onClick={() => setBulk({ modelIds: [], pct: 5 })}>{t('زيد أو نزّل الأسعار', 'Raise or lower prices')}</Button><Button kind="main" disabled={!suppliers.length} onClick={() => set(newModel(suppliers[0].id))}><Icon name="plus" />{t('موديل', 'Model')}</Button></>}>
    <Loaded from={cat}>{c => <><div className="catgrid">{c.models.map(m => { const prices = m.table.prices.flat().filter(p => p !== null)
      return <article key={m.id} className={m.active ? '' : 'off'}><HouseArt cat={c} d={defaultDesign(c, m.id)} /><div><h3>{tx(m.name)} {!m.active ? <Badge tone="mute">{t('موقوف', 'Off')}</Badge> : !m.isPublic && <Badge tone="info">{t('للموظفين بس', 'Staff only')}</Badge>}</h3>
        <small>{tx(KINDS[m.kind])} · {long(m.table.lengths[0])} – {long(m.table.lengths.at(-1)!)} · {prices.length} {t('مقاس', 'sizes')}</small><b>{t('من', 'from')} {money(Math.min(...prices))}</b><Button small onClick={() => set(m)}>{t('افتح وعدّل', 'Open and edit')}</Button></div></article> })}</div>
      {!c.models.length && <Empty>{suppliers.length ? t('ضيف أول موديل مع جدول مقاساته.', 'Add your first model with its table of sizes.') : t('ضيف مورد أول، بعدين الموديلات.', 'Add a supplier first, then models.')}</Empty>}</>}</Loaded>
    {bulk && cat.data && <EditModal title={t('زيد أو نزّل الأسعار', 'Raise or lower prices')} busy={busy || !bulk.modelIds.length || !bulk.pct} onClose={() => setBulk(null)} onSave={async () => { if (await save(() => api('models.adjust', bulk))) setBulk(null) }}>
      <ModelTicks ids={bulk.modelIds} all={cat.data.models} onChange={modelIds => setBulk({ ...bulk, modelIds })} /><NumField label={t('النسبة (بالناقص للتنزيل)', 'Percent (negative to lower)')} suffix="%" value={bulk.pct} onChange={pct => setBulk({ ...bulk, pct })} />
      <p className="muted">{t('بيتغير جدول المقاسات. العروض المحفوظة ما بتتغير.', 'This changes the size tables. Saved quotes do not change.')}</p></EditModal>}
    {f && cat.data && <EditModal title={tx(f.name) || t('موديل جديد', 'New model')} busy={busy} onClose={() => set(null)} onSave={async () => { if (await save(() => api('models.save', f))) set(null) }}>
      <div className="grid2"><TextPair label={t('الاسم', 'Name')} value={f.name} onChange={name => up({ name })} /><TextPair label={t('وصف قصير', 'Short description')} value={f.about} onChange={about => up({ about })} />
        <Pick label={t('النوع', 'Type')} value={f.kind} onChange={kind => up({ kind })} items={(Object.keys(KINDS) as Kind[]).map(id => ({ id, label: tx(KINDS[id]) }))} /><SupplierPick all={suppliers} value={f.supplierId} onChange={supplierId => up({ supplierId })} /></div>
      <div className="row"><Check label={t('فعّال', 'Active')} value={f.active} onChange={active => up({ active })} /><Check label={t('ظاهر بالموقع العام', 'Shown on the public site')} value={f.isPublic} onChange={isPublic => up({ isPublic })} /><Check label={t('على شاسيه بدواليب', 'On a wheeled chassis')} value={f.wheels} onChange={wheels => up({ wheels })} /></div>
      <h3>{t('السعر الأساسي حسب المقاس', 'Base price by size')}</h3><SizeEditor value={f.table} onChange={table => up({ table })} />
      <NumField label={t('كلفتنا من سعر الجدول', 'Our cost as a share of the table price')} suffix="%" value={f.costPct} onChange={costPct => up({ costPct })} />
      <h3>{t('ارتفاعات الجدار', 'Wall heights')}</h3>{f.heights.map((h, i) => { const ch = (p: object) => up({ heights: f.heights.map((x, k) => (k === i ? { ...x, ...p } : x)) }); return <div key={i} className="grid3 chrow"><LengthField label={t('الارتفاع', 'Height')} value={h.mm} onChange={mm => ch({ mm })} /><MoneyField label={t('زيادة لكل متر محيط', 'Extra per metre around')} value={h.perM} onChange={perM => ch({ perM })} /><MoneyField label={t('كلفتها', 'Its cost')} value={h.costPerM} onChange={costPerM => ch({ costPerM })} />{f.heights.length > 1 && <Remove onClick={() => up({ heights: f.heights.filter((_, k) => k !== i) })} />}</div> })}
      <Button small disabled={f.heights.length >= 12} onClick={() => up({ heights: [...f.heights, { mm: f.heights.at(-1)!.mm + 300, perM: 0, costPerM: 0 }] })}>{t('زيد ارتفاع', 'Add a height')}</Button>
      <h3>{t('أشكال السقف', 'Roof shapes')}</h3>{(Object.keys(ROOFS) as RoofShape[]).map(shape => { const r = f.roofs.find(x => x.shape === shape), ch = (p: object) => up({ roofs: f.roofs.map(x => (x.shape === shape ? { ...x, ...p } : x)) }); return <div key={shape} className="grid3 chrow"><Check label={tx(ROOFS[shape])} value={!!r} onChange={on => { if (on || f.roofs.length > 1) up({ roofs: on ? [...f.roofs, { shape, perM2: 0, costPerM2: 0 }] : f.roofs.filter(x => x.shape !== shape) }) }} />{r && <><MoneyField label={t('زيادة لكل م²', 'Extra per m²')} value={r.perM2} onChange={perM2 => ch({ perM2 })} /><MoneyField label={t('كلفتها', 'Its cost')} value={r.costPerM2} onChange={costPerM2 => ch({ costPerM2 })} /></>}</div> })}
      <h3>{t('أبواب وشبابيك ضمن السعر', 'Doors and windows in the base price')}</h3>{cat.data.openings.filter(o => o.active || f.included.some(x => x.openingId === o.id)).map(o => { const qty = f.included.find(x => x.openingId === o.id)?.qty ?? 0; return <div key={o.id} className="countrow"><span>{tx(o.name)}</span><NumberBox aria-label={tx(o.name)} value={qty} onChange={n => { const q = Math.max(0, Math.round(n ?? 0)), rest = f.included.filter(x => x.openingId !== o.id); up({ included: q ? [...rest, { openingId: o.id, qty: q }] : rest }) }} /></div> })}
      <h3>{t('الجدران الداخلية', 'Inside walls')}</h3><div className="grid2"><MoneyField label={t('سعر المتر', 'Price per metre')} value={f.innerWall.perM} onChange={perM => up({ innerWall: { ...f.innerWall, perM } })} /><MoneyField label={t('كلفة المتر', 'Cost per metre')} value={f.innerWall.costPerM} onChange={costPerM => up({ innerWall: { ...f.innerWall, costPerM } })} /><MoneyField label={t('سعر الباب الداخلي', 'Inside door price')} value={f.innerWall.door} onChange={door => up({ innerWall: { ...f.innerWall, door } })} /><MoneyField label={t('كلفة الباب الداخلي', 'Inside door cost')} value={f.innerWall.doorCost} onChange={doorCost => up({ innerWall: { ...f.innerWall, doorCost } })} /></div>
    </EditModal>}
  </Page>
}
