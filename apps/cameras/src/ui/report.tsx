import { Badge, Button, Check, Loaded, Sheet, useApi, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import type { CameraMethods } from '../system'
import { surveyLines } from '../system/build'
import type { Catalog } from '../system/catalog'
import { cableLength } from '../system/plan'
import { priceLine } from '../system/engine'
import { useCatalog } from './data'
import type { Loaded as Data } from './editor'
import { INSTALL_TEXT, warrantyEnd } from './install'
import { LEVEL_TEXT, LevelKey, PlanCanvas, SHOW } from './plan'
import { SYSTEM } from './glyphs'

const cell = (x: string) => (/^[=+\-@]/.test(x) ? `'${x}` : x).replace(/\s+/g, ' ')
export function SurveyReport({ id }: { id: string }) {
  const api = useApi<CameraMethods>()
  const data = useLoad(() => api('surveys.get', { id }), [id])
  const cat = useCatalog()
  return <Loaded from={data}>{d => <Loaded from={cat}>{c => <Report d={d} cat={c} />}</Loaded>}</Loaded>
}
function Report({ d, cat }: { d: Data; cat: Catalog }) {
  const { t, tx, date, has, money, toast, installed } = useApp()
  const sales = has('sales')
  const [on, set] = useState({ layout: true, devices: true, materials: sales, prices: false, cables: true, photos: true, service: d.installs.length > 0 })
  const v = d.survey
  const product = (id: string) => cat.products.find(p => p.id === id)
  const names: Record<keyof typeof on, string> = { layout: t('المخططات', 'Plans'), devices: t('قائمة الأجهزة', 'Device list'), materials: t('جدول الكميات', 'Bill of materials'), prices: t('الأسعار بالجدول', 'Prices in the table'), cables: t('الكابلات', 'Cables'), photos: t('جولة الصور', 'Photo tour'), service: t('التركيب والكفالة', 'Installation and warranty') }
  const devices = v.floors.flatMap(f => f.devices.map(x => ({ f, x, p: product(x.productId), i: d.installs.find(i => i.deviceId === x.id) })))
  const end = (id: string | null) => devices.find(y => y.x.id === id)?.x.label ?? t('طرف حر', 'loose end')
  const cables = v.floors.flatMap(f => f.cables.map((c, n) => ({ key: c.id, no: `${v.floors.indexOf(f) + 1}-${n + 1}`, floor: f.name, a: end(c.from), z: end(c.to), type: tx(cat.cables.find(x => x.id === c.cableId)?.name), m: (cableLength(f, c, cat.setup.slackPct) / 1000).toFixed(1) })))
  const lines = surveyLines(v, cat).map(l => ({ ...l, calc: priceLine(cat, l.input) }))
  const table = () => [
    [t('الرمز', 'Label'), t('الطابق', 'Floor'), t('النظام', 'System'), t('الجهاز', 'Device'), t('الموديل', 'Model'), t('الارتفاع (م)', 'Height (m)'), t('الحالة', 'Status'), t('الرقم التسلسلي', 'Serial'), t('العنوان على الشبكة', 'Network address'), t('ملاحظة', 'Note')],
    ...devices.map(({ f, x, p, i }) => [x.label, f.name, tx(p && SYSTEM[p.system].name), tx(p?.name), p?.sku ?? '', (x.height / 1000).toFixed(2), tx(INSTALL_TEXT[i?.status ?? 'planned'][0]), i?.serial ?? '', i?.ip ?? '', x.note]),
    [], [t('الكابل', 'Cable'), t('الطابق', 'Floor'), t('من', 'From'), t('إلى', 'To'), t('النوع', 'Type'), t('الطول (م)', 'Length (m)')], ...cables.map(c => [c.no, c.floor, c.a, c.z, c.type, c.m]),
  ].map(r => r.map(cell))
  const download = () => {
    const csv = table().map(r => r.map(c => `"${c.replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv' })); a.download = `${v.number}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return <div className="report"><div className="noprint reportbar"><div className="row">{(Object.keys(names) as (keyof typeof on)[]).filter(k => sales || (k !== 'materials' && k !== 'prices')).map(k => <Check key={k} label={names[k]} value={on[k]} onChange={x => set({ ...on, [k]: x })} />)}</div>
    <div className="row"><Button onClick={() => navigator.clipboard.writeText(table().map(r => r.join('\t')).join('\n')).then(() => toast(t('انتسخ، الصقه بـ Excel', 'Copied. Paste it into Excel')), () => toast(t('ما قدرنا ننسخ', 'Could not copy'), true))}>{t('انسخ الجداول لـ Excel', 'Copy the tables for Excel')}</Button>{installed && <Button onClick={download}>{t('نزّل ملف CSV', 'Download CSV')}</Button>}</div></div>
    <Sheet title={t('تقرير الموقع', 'Site report')} number={v.number} date={v.updatedAt} to={[d.customer.name, v.name, v.address]} back={`app-surveys-${v.id}`}>
      {on.layout && v.floors.map(f => <section key={f.id} className="job"><h2>{f.name} <small>{(f.w / 1000).toFixed(1)} × {(f.h / 1000).toFixed(1)} m</small></h2><PlanCanvas mode="view" floor={f} cat={cat} image={d.images[f.imageId]} show={{ ...SHOW, cables: on.cables }} label={`${t('مخطط', 'Plan of')} ${f.name}`} />{f.devices.some(x => product(x.productId)?.cover?.px) && <LevelKey levels={cat.setup.levels} />}</section>)}
      {on.devices && <section><h2>{t('قائمة الأجهزة', 'Device list')} ({devices.length})</h2><table><thead><tr><th>{t('الرمز', 'Label')}</th><th>{t('الجهاز', 'Device')}</th><th>{t('الطابق', 'Floor')}</th><th>{t('الارتفاع', 'Height')}</th><th>{t('التفاصيل', 'Details')}</th></tr></thead><tbody>{devices.map(({ f, x, p }) => <tr key={x.id}><td><b>{x.label}</b></td><td>{tx(p?.name)}<br /><small>{p?.sku}{x.existing && ` · ${t('موجود من قبل', 'already on site')}`}{x.optional && ` · ${t('اختياري', 'Optional')}`}</small></td><td>{f.name}</td><td dir="ltr">{(x.height / 1000).toFixed(2)} m</td>
        <td>{[p?.cover && x.fov < 360 && `${x.fov}°`, x.goal && `${tx(LEVEL_TEXT[x.goal.level])} (${(x.goal.distance / 1000).toFixed(1)} m)`, ...Object.entries(x.accessories).map(([a, n]) => { const y = product(a); return y && `${tx(y.name)} × ${n}` }), x.note].filter(Boolean).join(' · ')}</td></tr>)}</tbody></table></section>}
      {on.materials && sales && <section><h2>{t('جدول الكميات', 'Bill of materials')}</h2><table><thead><tr><th>{t('البند', 'Item')}</th><th>{t('الطابق', 'Floor')}</th><th>{t('العدد', 'Qty')}</th>{on.prices && <th>{t('السعر', 'Price')}</th>}</tr></thead><tbody>{lines.map(l => <tr key={l.id}><td>{tx(l.calc.title)}{l.status === 'optional' && ` (${t('اختياري', 'Optional')})`}</td><td>{l.room}</td><td>{l.input.type === 'cable' ? `${Math.ceil(l.input.length / 1000)} ${t('م', 'm')}` : l.qty}</td>{on.prices && <td>{money(l.calc.unitPrice * l.qty)}</td>}</tr>)}</tbody></table>{on.prices && <p className="terms">{t('أسعار تقديرية قبل الضريبة والخصم. السعر المعتمد هو عرض السعر.', 'Estimates before tax and discounts. The quote holds the agreed price.')}</p>}</section>}
      {on.cables && cables.length > 0 && <section><h2>{t('جدول الكابلات', 'Cable schedule')}</h2><table><thead><tr><th>#</th><th>{t('من', 'From')}</th><th>{t('إلى', 'To')}</th><th>{t('النوع', 'Type')}</th><th>{t('الطول', 'Length')}</th></tr></thead><tbody>{cables.map(c => <tr key={c.key}><td>{c.no}</td><td>{c.a}</td><td>{c.z}</td><td>{c.type}</td><td dir="ltr">{c.m} m</td></tr>)}</tbody></table></section>}
      {on.service && <section><h2>{t('التركيب والكفالة', 'Installation and warranty')}</h2><table><thead><tr><th>{t('الرمز', 'Label')}</th><th>{t('الحالة', 'Status')}</th><th>{t('الرقم التسلسلي', 'Serial')}</th><th>{t('العنوان على الشبكة', 'Network address')}</th><th>{t('يوم التشغيل', 'Day it went live')}</th><th>{t('الكفالة لغاية', 'Warranty until')}</th></tr></thead><tbody>{devices.filter(y => !y.x.existing).map(({ x, p, i }) => { const [text, tone] = INSTALL_TEXT[i?.status ?? 'planned']; return <tr key={x.id}><td><b>{x.label}</b></td><td><Badge tone={tone}>{tx(text)}</Badge></td><td dir="ltr">{i?.serial || '–'}</td><td dir="ltr">{i?.ip || '–'}</td><td>{date(i?.installedAt) || '–'}</td><td>{date(warrantyEnd(i?.installedAt ?? '', p?.warrantyMonths ?? 0)) || '–'}</td></tr> })}</tbody></table></section>}
      {on.photos && d.photos.length > 0 && <section><h2>{t('جولة الصور', 'Photo tour')}</h2><div className="tour">{d.photos.map(p => <figure key={p.id}><img src={p.data} alt={p.note} /><figcaption>{[devices.find(y => y.x.id === p.deviceId)?.x.label, p.note].filter(Boolean).join(' · ')}</figcaption></figure>)}</div></section>}
    </Sheet></div>
}
