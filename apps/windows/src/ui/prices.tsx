import { toMinor, type Money, type Text } from '@sys/core'
import { Area, Badge, Button, Check, Empty, Loaded, Modal, MoneyField, NumField, Page, Pick, parseNum, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import { MARKUPS, mapCosts, type Catalog, type Markup, type Rules } from '../system/catalog'
import { priceLine, shapeInput } from '../system/engine'
import { useEditor } from './catalog'

const GROUPS: Record<Markup, Text> = { profiles: { ar: 'البروفيلات', en: 'Profiles' }, glass: { ar: 'الزجاج', en: 'Glass' }, hardware: { ar: 'الإكسسوار', en: 'Hardware' }, extras: { ar: 'الإضافات', en: 'Extras' }, labour: { ar: 'التصنيع', en: 'Labour' } }
const COLLS = [['systems', 'profiles'], ['glass', 'glass'], ['hardware', 'hardware'], ['extras', 'extras']] as const

/** Every part code in the catalog with what it costs now. */
function codes(cat: Catalog) {
  const all = new Map<string, Money>()
  for (const [coll] of COLLS) for (const rec of cat[coll]) mapCosts(coll, rec, (cost, code) => { if (code) all.set(code.toLowerCase(), cost); return cost })
  return all
}
/** Code first, cost last, one part a line, as copied from a sheet or saved as CSV. */
export function readList(text: string): { code: string; cost: number | null }[] {
  return text.split(/\r?\n/).filter(l => l.trim()).map(l => {
    const cut = ['\t', ';', ','].find(s => l.includes(s)) ?? /\s+/
    const cells = l.split(cut).map(c => c.trim().replace(/^"|"$/g, '')).filter(Boolean)
    const cost = cells.length > 1 ? parseNum(cells.at(-1)!.replace(/[^\d.,٠-٩٫-]/g, '')) : null
    return { code: cells[0], cost: cost !== null && cost >= 0 ? cost : null }
  })
}

export function PricesPage() {
  const { t, tx, date, money, settings } = useApp()
  const ed = useEditor()
  const history = useLoad(() => ed.api('prices.history', {}), [])
  const [f, set] = useState<Rules | null>(null)
  const [raise, setRaise] = useState<{ colls: (typeof COLLS)[number][0][]; supplierId: string; percent: number } | null>(null)
  const [list, setList] = useState<string | null>(null)
  const done = async (fn: () => Promise<unknown>) => { const ok = await ed.save(fn); if (ok) void history.reload(); return ok }
  const word = (w: string) => (w === 'edit' ? t('تعديل يدوي', 'Manual edit') : w === 'list' ? t('قائمة مورد', 'Supplier list') : w)
  return <Page title={t('التسعير', 'Pricing')} sub={t('كلفة المواد زائد نسبة الربح. العروض المحفوظة ما بتتغير.', 'Material cost plus your markup. Saved quotes do not change.')} actions={<><Button onClick={() => setRaise({ colls: COLLS.map(c => c[0]), supplierId: '', percent: 5 })}>{t('زيد أو نزّل الكلفة', 'Raise or lower costs')}</Button><Button onClick={() => setList('')}>{t('حدّث من قائمة مورد', 'Update from a supplier list')}</Button></>}>
    <Loaded from={ed.cat}>{cat => { const r = f ?? cat.rules, up = (p: Partial<Rules>) => set({ ...r, ...p })
      const s = cat.systems.find(x => x.active), sample = s && shapeInput(cat, s.id, '', undefined), now = sample && priceLine({ ...cat, rules: r }, sample)
      return <div className="builder"><form onSubmit={e => { e.preventDefault(); void done(() => ed.api('rules.save', r)).then(ok => ok && set(null)) }}>
        <section className="panel"><h2>{t('نسبة الربح على الكلفة', 'Markup on cost')}</h2><div className="grid2 tight">{MARKUPS.map(k => <NumField key={k} label={tx(GROUPS[k])} suffix="%" value={r.markup[k]} onChange={n => up({ markup: { ...r.markup, [k]: n } })} />)}</div>
          <h2>{t('أجور التصنيع', 'Labour')}</h2><div className="grid2 tight"><MoneyField label={t('لكل شباك', 'Per window')} value={r.labourUnit} onChange={labourUnit => up({ labourUnit })} /><MoneyField label={t('لكل درفة', 'Per sash')} value={r.labourSash} onChange={labourSash => up({ labourSash })} /><MoneyField label={t('لكل متر مربع', 'Per m²')} value={r.labourM2} onChange={labourM2 => up({ labourM2 })} /></div>
          <h2>{t('قواعد', 'Rules')}</h2><div className="grid2 tight"><NumField label={t('هدر البروفيل', 'Profile offcuts')} suffix="%" value={r.waste} onChange={waste => up({ waste })} /><NumField label={t('أقل مساحة محسوبة للوح', 'Smallest billed pane')} suffix="m²" value={r.minGlass} onChange={minGlass => up({ minGlass })} /></div><Check label={t('الأبواب ما بتنباع بلا زجاج أمان', 'Doors must have safety glass')} value={r.safetyInDoors} onChange={safetyInDoors => up({ safetyInDoors })} />
          <Button type="submit" kind="main" disabled={ed.busy || !f}>{t('احفظ القواعد', 'Save rules')}</Button></section></form>
        <aside><section className="panel"><h2>{t('مثال على السعر', 'A worked example')}</h2>{now && s && <><p className="muted">{tx(now.title)}{t('، ', ', ')}<bdi>{sample.width / 10} × {sample.height / 10}</bdi> {t('سم', 'cm')}</p><dl className="totals"><dt>{t('الكلفة', 'Cost')}</dt><dd>{money(now.unitCost)}</dd><dt>{t('الربح', 'Margin')}</dt><dd>{money(now.unitPrice - now.unitCost)}</dd><dt className="big">{t('سعر البيع', 'Selling price')}</dt><dd className="big">{money(now.unitPrice)}</dd></dl><small>{t('بيتغير مع كل رقم بتعدله قبل ما تحفظ.', 'Follows every number you change, before you save.')}</small></>}</section>
          <section className="panel"><h2>{t('آخر التعديلات', 'Recent changes')}</h2><Loaded from={history}>{h => h.length ? <ul className="feed">{h.map(x => <li key={x.id}><div>{tx(x.name)}<small><bdi>{word(x.what)}</bdi> · {x.by} · {date(x.at)}</small></div>{x.undone ? <Badge tone="mute">{t('رجعناه', 'Undone')}</Badge> : <Button small disabled={ed.busy} onClick={() => { set(null); void done(() => ed.api('prices.undo', { id: x.id })) }}>{t('تراجع', 'Undo')}</Button>}</li>)}</ul> : <Empty>{t('أي تعديل على الكتالوج بينحفظ هون وبتقدر تتراجع عنه.', 'Every catalog change is kept here and can be undone.')}</Empty>}</Loaded></section></aside></div> }}</Loaded>
    {raise && <Modal title={t('زيد أو نزّل الكلفة', 'Raise or lower costs')} onClose={() => setRaise(null)}><form onSubmit={async e => { e.preventDefault(); if (await done(() => ed.api('prices.raise', raise))) setRaise(null) }}>
      <fieldset><legend>{t('شو بيتغير', 'What changes')}</legend><div className="row">{COLLS.map(([id, g]) => <Check key={id} label={tx(GROUPS[g])} value={raise.colls.includes(id)} onChange={on => setRaise({ ...raise, colls: on ? [...raise.colls, id] : raise.colls.filter(c => c !== id) })} />)}</div></fieldset>
      <div className="grid2"><Pick label={t('المورد', 'Supplier')} value={raise.supplierId} onChange={supplierId => setRaise({ ...raise, supplierId })} items={[{ id: '', label: t('كل الموردين', 'All suppliers') }, ...ed.suppliers.map(s => ({ id: s.id, label: s.name }))]} /><NumField label={t('النسبة (بالناقص للتنزيل)', 'Percent (negative to lower)')} suffix="%" value={raise.percent} onChange={percent => setRaise({ ...raise, percent })} /></div>
      <footer className="row end"><Button type="submit" kind="main" disabled={ed.busy || !raise.colls.length || !raise.percent || raise.percent <= -100}>{t('طبّق', 'Apply')}</Button></footer></form></Modal>}
    {list !== null && ed.cat.data && <ListUpdate text={list} set={setList} known={codes(ed.cat.data)} currency={settings!.currency} busy={ed.busy} onSave={rows => done(() => ed.api('prices.update', { rows }))} />}
  </Page>
}
function ListUpdate({ text, set, known, currency, busy, onSave }: { text: string; set(v: string | null): void; known: Map<string, Money>; currency: string; busy: boolean; onSave(rows: { code: string; cost: Money }[]): Promise<boolean> }) {
  const { t, money } = useApp()
  const rows = readList(text).map(r => ({ ...r, cost: r.cost === null ? null : toMinor(r.cost, currency), was: known.get(r.code.toLowerCase()) }))
  const good = rows.flatMap(r => (r.cost !== null && r.was !== undefined ? [{ code: r.code, cost: r.cost, was: r.was }] : [])), changed = good.filter(r => r.cost !== r.was), odd = rows.filter(r => r.cost === null || r.was === undefined)
  return <Modal title={t('حدّث من قائمة مورد', 'Update from a supplier list')} onClose={() => set(null)}>
    <p className="muted">{t('الصق من الإكسل أو افتح ملف CSV. أول عمود كود القطعة، وآخر عمود كلفتها.', 'Paste from a spreadsheet or open a CSV file. The first column is the part code, the last its cost.')}</p>
    <Area label={t('القائمة', 'List')} rows={6} value={text} onChange={set} /><input type="file" accept=".csv,.tsv,.txt" aria-label={t('ملف القائمة', 'List file')} onChange={async e => { const file = e.target.files?.[0]; if (file) set(await file.text()) }} />
    {rows.length > 0 && <><h3 className="gap">{t(`${changed.length} سعر رح يتغير`, `${changed.length} costs will change`)}</h3>{changed.length > 0 && <table className="mini"><tbody>{changed.slice(0, 100).map(r => <tr key={r.code}><td><bdi>{r.code}</bdi></td><td>{money(r.was, currency)}</td><td><b>{money(r.cost, currency)}</b></td><td><bdi>{r.was ? `${r.cost > r.was ? '+' : ''}${Math.round((r.cost / r.was - 1) * 100)}%` : ''}</bdi></td></tr>)}</tbody></table>}
      {odd.length > 0 && <p className="muted">{t('سطور ما عرفناها ورح تنترك:', 'Lines we do not recognise and will skip:')} <bdi>{odd.slice(0, 12).map(r => r.code).join(', ')}{odd.length > 12 && '…'}</bdi></p>}</>}
    <footer className="row end"><Button kind="main" disabled={busy || !changed.length} onClick={async () => { if (await onSave(changed.map(({ code, cost }) => ({ code, cost })))) set(null) }}>{t('طبّق الأسعار', 'Apply costs')}</Button></footer></Modal>
}
