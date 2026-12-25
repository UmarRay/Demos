import { randomId, toMinor, toMm, type Unit } from '@sys/core'
import { Button, Empty, Loaded, NumField, Page, Pick, TextField, UNIT_NAMES, go, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useEffect, useState } from 'react'
import type { CurtainMethods } from '../system'
import type { Catalog, Grid } from '../system/catalog'
import { findTables, guessUnit, transpose, type FoundTable } from '../system/sheets'
import { readSheet, type ReadFile } from './files'
import { GridEditor, blankGrid } from './grid'
import { forgetCatalog, useCatalog } from './line'

interface Item { key: string; table?: FoundTable; unit: Unit; markup: number; grid: Grid; productId: string; newName: string; use: boolean }
const NEW = 'new'
const SAMPLE = 'North roller, group A,,,,,\nH / W,60,90,120,150,180,210\n90,52,58,64,70,77,83\n120,55,64,73,81,90,99\n150,58,70,81,92,103,114\n180,62,75,88,101,114,127\n\nNorth roller, group B,,,,,\nH / W,60,90,120,150,180,210\n90,64,73,82,91,99,108\n120,70,82,94,105,117,129\n150,76,91,105,120,135,150\n180,81,99,117,135,153,171\n'

/** Reads a supplier sheet, shows it beside the original, and saves only what is confirmed. */
export function ImportPage() {
  const { t, tx, settings } = useApp()
  const api = useApi<CurtainMethods>()
  const cat = useCatalog()
  const suppliers = useLoad(() => api('suppliers.list', {}), [])
  const { busy, act } = useAction()
  const [src, setSrc] = useState<(ReadFile & { name: string }) | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const [over, setOver] = useState(false)
  useEffect(() => () => { if (src?.image) URL.revokeObjectURL(src.image) }, [src])

  const build = (table: FoundTable, unit: Unit, markup: number, group: string): Grid => ({
    group, widths: table.across.map(n => toMm(n, unit)), heights: table.down.map(n => toMm(n, unit)),
    prices: table.cells.map(r => r.map(n => (n === null ? null : toMinor(n * (1 + markup / 100), settings!.currency)))),
  })
  const groupOf = (title: string, i: number) => /(?:group|فئة|grp)\s*([a-z0-9]{1,3})\b/i.exec(title)?.[1].toUpperCase() ?? 'ABCDEFGHIJKL'[i % 12]
  async function take(file: File, c: Catalog) {
    setError(''); setReading(true)
    try {
      const read = await readSheet(file)
      const products = c.products.filter(p => p.kind === 'grid')
      const base = { unit: 'cm' as Unit, markup: 0, productId: products[0]?.id ?? NEW, newName: '', use: true }
      const found = findTables(read.rows)
      setItems(read.kind === 'image' ? [{ ...base, key: randomId(), grid: blankGrid('A') }] : found.map((table, i) => {
        const unit = guessUnit(table)
        // Same product as before when the title names it, otherwise the person chooses.
        const match = products.find(p => `${p.name.ar} ${p.name.en}`.toLowerCase().split(/\s+/).some(w => w.length > 2 && table.title.toLowerCase().split(/[\s,،]+/).includes(w)))
        return { ...base, key: randomId(), table, unit, grid: build(table, unit, 0, groupOf(table.title, i)), productId: match?.id ?? base.productId, newName: table.title }
      }))
      setSrc({ ...read, name: file.name })
      if (read.kind === 'rows' && !found.length) setError(t('ما لقينا جدول عرض × ارتفاع بهالملف. تأكد إنو أول سطر فيه العروض وأول عمود فيه الارتفاعات.', 'No width × height table was found. The first row should hold widths and the first column heights.'))
    } catch (e) {
      setSrc(null); setItems([])
      setError((e as Error).message === 'too_big' ? t('الملف أكبر من 15 ميغا.', 'The file is over 15 MB.') : (e as Error).message === 'kind' ? t('منقرأ Excel (xlsx) وCSV وPDF وصور.', 'Use Excel (xlsx), CSV, PDF or a photo.') : t('ما قدرنا نقرأ هالملف. جرّب تحفظه من جديد أو ابعته CSV.', 'This file could not be read. Try saving it again or as CSV.'))
    } finally { setReading(false) }
  }
  const change = (key: string, p: Partial<Item>) => setItems(items.map(i => (i.key === key ? { ...i, ...p } : i)))
  const reread = (i: Item, p: Partial<Item>) => { const n = { ...i, ...p }; change(i.key, n.table ? { ...p, grid: build(n.table, n.unit, n.markup, n.grid.group) } : p) }
  const chosen = items.filter(i => i.use)
  const twice = new Set(chosen.map(i => `${i.productId === NEW ? i.newName : i.productId}|${i.grid.group}`)).size < chosen.length

  async function confirm() {
    const made = new Map<string, string>()
    for (const i of chosen) {
      let productId = i.productId
      if (productId === NEW) {
        productId = made.get(i.newName) ?? ''
        if (!productId) {
          const p = await api('products.save', { kind: 'grid', name: { ar: i.newName, en: i.newName }, about: { ar: '', en: '' }, look: 'roller', supplierId: suppliers.data![0].id, active: true, isPublic: false, costPct: 60, grids: [], minW: Math.min(300, i.grid.widths[0]), minH: Math.min(300, i.grid.heights[0]), maxW: i.grid.widths.at(-1)!, maxH: i.grid.heights.at(-1)! })
          made.set(i.newName, (productId = p.id))
        }
      }
      await api('products.import', { productId, grids: [i.grid] })
    }
    forgetCatalog()
    go('app-products')
  }

  return <Page title={t('استيراد قائمة أسعار', 'Import a price sheet')} sub={t('ما بينحفظ شي قبل ما تراجعه وتأكده.', 'Nothing is saved until you check and confirm it.')}>
    <Loaded from={cat}>{c => <>
      <label className={`drop ${over ? 'over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void take(f, c) }}>
        <b>{reading ? t('عم نقرأ الملف…', 'Reading the file…') : src ? src.name : t('حط ملف المورد هون أو اختاره', 'Drop the supplier’s file here, or choose it')}</b><span className="muted">Excel (xlsx) · CSV · PDF · {t('صورة', 'photo')}</span>
        <input type="file" accept=".xlsx,.csv,.tsv,.txt,.pdf,image/png,image/jpeg,image/webp" aria-label={t('ملف الأسعار', 'Price file')} style={{ maxWidth: 320 }} onChange={e => { const f = e.target.files?.[0]; if (f) void take(f, c); e.target.value = '' }} /></label>
      {!src && <p className="row" style={{ marginTop: 12 }}><Button small onClick={() => take(new File([SAMPLE], 'sample-supplier-list.csv'), c)}>{t('جرّب بقائمة وهمية', 'Try a made-up sheet')}</Button></p>}
      {error && <p className="problem" role="alert">{error}</p>}
      {src && <div className="side2" style={{ marginTop: 16 }}><section className="panel"><h2>{t('الملف الأصلي', 'Original')}</h2>{src.image ? <><p className="muted">{t('قراءة الصور تلقائياً لسا مو موصولة. اكتب الأرقام من الصورة بالجدول جنبها.', 'Automatic photo reading is not connected yet. Copy the numbers into the table beside it.')}</p><div className="original"><img src={src.image} alt={src.name} /></div></> : <div className="original" dir="ltr"><table><tbody>{src.rows.slice(0, 300).map((r, i) => <tr key={i}>{r.map((x, k) => <td key={k}>{x}</td>)}</tr>)}</tbody></table></div>}</section>
        <div>{items.map(i => { const p = c.products.find(x => x.id === i.productId); const replaces = p?.kind === 'grid' && p.grids.some(g => g.group === i.grid.group)
          return <section key={i.key} className="panel"><label className="check"><input type="checkbox" checked={i.use} onChange={e => change(i.key, { use: e.target.checked })} /><h2>{i.table?.title || t('جدول', 'Table')}</h2></label>
            {i.use && <><div className="grid2"><Pick label={t('احفظه بمنتج', 'Save to product')} value={i.productId} onChange={productId => change(i.key, { productId })} items={[...c.products.filter(x => x.kind === 'grid').map(x => ({ id: x.id, label: tx(x.name) })), { id: NEW, label: t('منتج جديد', 'New product') }]} />
              {i.productId === NEW && <TextField label={t('اسم المنتج الجديد', 'New product name')} value={i.newName} onChange={newName => change(i.key, { newName })} />}
              <TextField label={t('فئة القماش', 'Fabric group')} value={i.grid.group} maxLength={20} onChange={group => change(i.key, { grid: { ...i.grid, group } })} />
              {i.table && <><Pick label={t('وحدة المقاسات بالملف', 'Units in the file')} value={i.unit} onChange={unit => reread(i, { unit })} items={(Object.keys(UNIT_NAMES) as Unit[]).map(id => ({ id, label: tx(UNIT_NAMES[id]) }))} /><NumField label={t('زيد ربحك على سعر الملف', 'Add your markup')} suffix="%" value={i.markup} onChange={markup => reread(i, { markup })} /></>}</div>
              {i.table && <Button small onClick={() => reread(i, { table: transpose(i.table!) })}>{t('بدّل العرض والارتفاع', 'Swap width and height')}</Button>}
              {replaces && <p className="problem">{t(`رح يستبدل جدول فئة ${i.grid.group} الموجود بـ «${tx(p.name)}». فيك تتراجع بعدها.`, `This replaces the current group ${i.grid.group} grid of “${tx(p.name)}”. You can undo it later.`)}</p>}
              <GridEditor value={i.grid} onChange={grid => change(i.key, { grid })} /></>}</section> })}
          {!items.length && <Empty>{t('ما في جداول للمراجعة.', 'No tables to review.')}</Empty>}
          {twice && <p className="problem">{t('في جدولين لنفس المنتج ونفس الفئة، غيّر فئة واحد منهم.', 'Two tables share a product and group. Change one of them.')}</p>}
          {items.length > 0 && <Button kind="main" className="full" disabled={busy || !chosen.length || twice || chosen.some(i => (i.productId === NEW && (!i.newName.trim() || !suppliers.data?.length)) || !i.grid.group.trim())} onClick={() => act(confirm, t('انحفظت الأسعار', 'Prices saved'))}>{t(`أكّد واحفظ ${chosen.length} جداول`, `Confirm and save ${chosen.length} tables`)}</Button>}</div></div>}
    </>}</Loaded></Page>
}
