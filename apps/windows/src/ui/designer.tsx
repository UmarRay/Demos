import { fromMm, toMm, type Text, type Unit } from '@sys/core'
import { Button, Field, Icon, NumberBox, Pick, UNIT_NAMES, useApp } from '@sys/ui'
import { Suspense, lazy, useState, type ReactNode } from 'react'
import type { Catalog } from '../system/catalog'
import { OPEN_NAMES, fits, opensFor, shapeInput, shapesFor } from '../system/engine'
import { DEPTH, type Leaf, type Node, type Open, type UnitInput } from '../system/input'
import { areaAt, boxOf, canResize, isDoor, leaves, moveCut, nodeAt, removeAt, replaceAt, resizeField, scale, splitAt } from '../system/layout'
import { UnitDrawing } from './drawing'

const View3D = lazy(() => import('./view3d'))

/** A length that counts once the person is done typing, because a drawing cannot follow half a number. */
export function SizeField({ label, value, onChange, unit, min = 100, max = 20_000 }: { label: ReactNode; value: number; onChange(mm: number): void; unit?: Unit; min?: number; max?: number }) {
  const { settings, tx } = useApp()
  const u = unit ?? settings!.unit, shown = fromMm(value, u)
  const [typed, set] = useState<number | null>(null)
  const done = () => { if (typed !== null && typed !== shown) onChange(Math.min(max, Math.max(min, toMm(typed, u)))); set(null) }
  return <Field label={label}>{id => <span className="suffixed"><NumberBox id={id} value={typed ?? shown} onChange={set} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); done() } }} /><i>{tx(UNIT_NAMES[u])}</i></span>}</Field>
}

const GLYPH: Record<Open, string> = {
  fixed: 'M16 9v14M9 16h14', turnL: 'M4 4l24 12L4 28', turnR: 'M28 4L4 16l24 12', ttL: 'M4 4l24 12L4 28M4 28L16 4l12 24', ttR: 'M28 4L4 16l24 12M4 28L16 4l12 24', tilt: 'M4 28L16 4l12 24', double: 'M16 4v24M4 4l12 12L4 28M28 4L16 16l12 12',
  doorL: 'M4 4l24 12L4 28M2 30h28', doorR: 'M28 4L4 16l24 12M2 30h28', doorDouble: 'M16 4v24M4 4l12 12L4 28M28 4L16 16l12 12M2 30h28', slide2: 'M16 4v24M6 16h7M10 13l3 3-3 3M26 16h-7M22 13l-3 3 3 3', slide3: 'M12 4v24M20 4v24M13 16h6M17 14l2 2-2 2', slide4: 'M10 4v24M16 4v24M22 4v24M15 16h-4M17 16h4',
}
const Glyph = ({ d }: { d: string }) => <svg viewBox="0 0 32 32" aria-hidden="true"><path d={`M4 4h24v24H4z${d}`} /></svg>
export const ShapeIcon = ({ cat, systemId, shape }: { cat: Catalog; systemId: string; shape: string }) => <UnitDrawing cat={cat} input={shapeInput(cat, systemId, shape)} />

const each = (n: Node, f: (l: Leaf) => Leaf): Node => (n.k === 'leaf' ? f(n) : { ...n, kids: n.kids.map(k => each(k, f)) })
const depthOf = (path: string) => (path ? path.split('.').length : 0)

/** The drawing board. Staff, dealers and visitors draw with the same one. */
export function Designer({ cat, value: v, onChange, unit, simple }: { cat: Catalog; value: UnitInput; onChange(v: UnitInput): void; unit?: Unit; simple?: boolean }) {
  const { t, tx, settings } = useApp()
  const u = unit ?? settings!.unit
  const [picked, setPicked] = useState(''), [view, setView] = useState<'in' | 'out' | '3d'>('in'), [open, setOpen] = useState(.35)
  const s = cat.systems.find(x => x.id === v.systemId)
  const up = (p: Partial<UnitInput>) => onChange({ ...v, ...p })
  if (!s) return <SystemPick cat={cat} value={v} onChange={onChange} />
  const box = boxOf(cat, v), W = v.width, H = v.height - box
  // After fields are joined or a new shape is chosen, the old path may lead nowhere.
  const paths = (n: Node, p = ''): string[] => n.k === 'leaf' ? [p] : n.kids.flatMap((k, i) => paths(k, p ? `${p}.${i}` : String(i)))
  const all = paths(v.root), at = all.includes(picked) ? picked : all[0], leaf = nodeAt(v.root, at) as Leaf, area = areaAt(v.root, at, W, H)
  const usable = cat.glass.filter(g => (g.active || g.id === leaf.glassId) && fits(s, g)), glass = usable.find(g => g.id === leaf.glassId)
  const safe = usable.find(g => g.safety)?.id
  const setLeaf = (p: Partial<Leaf>) => up({ root: replaceAt(v.root, at, { ...leaf, ...p }) })
  const setOpenKind = (o: Open) => setLeaf({ open: o, ...(isDoor(o) && !glass?.safety && safe ? { glassId: safe } : {}) })
  const resize = (width: number, height: number, options = v.options) => { const h2 = height - boxOf(cat, { ...v, options }); up({ width, height, options, root: scale(v.root, width / W, Math.max(1, h2) / Math.max(1, H)) }) }
  const setOption = (group: string, id: string) => { const options = { ...v.options }; if (id) options[group] = id; else delete options[group]; resize(v.width, v.height, options) }
  const add = (dir: 'v' | 'h') => { const root = splitAt(v.root, at, dir, area); up({ root }); setPicked(at ? `${at}.0` : '0') }
  const sizeOf = (path: string) => { const a = areaAt(v.root, path, W, H), n = nodeAt(v.root, path); return n?.k === 'split' && n.dir === 'h' ? a.h : a.w }
  const colors = cat.colors.filter(c => c.systemIds.includes(s.id) && (c.active || c.id === v.colorIn || c.id === v.colorOut))
  const hardware = cat.hardware.filter(h => h.systemIds.includes(s.id) && (h.active || h.id === v.hardwareId))
  const moving = leaves(v.root).some(l => l.open !== 'fixed')
  const Swatches = ({ label, id, on }: { label: string; id: string; on(id: string): void }) => <div className="swatches" role="group" aria-label={label}><span>{label}</span>{colors.map(c => <button key={c.id} type="button" title={tx(c.name)} aria-label={tx(c.name)} aria-pressed={c.id === id} style={{ background: c.hex }} onClick={() => on(c.id)} />)}<em>{tx(colors.find(c => c.id === id)?.name)}</em></div>
  return <div className="designer">
    <div className="board2">
      <div className="viewbar chips" role="group" aria-label={t('المنظر', 'View')}>{([['in', t('من جوّا', 'Inside')], ['out', t('من برّا', 'Outside')], ['3d', '3D']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}</div>
      <div className="sheet2">{view === '3d' ? <Suspense fallback={<p className="loading">{t('عم يحمّل…', 'Loading…')}</p>}><View3D input={v} cat={cat} open={open} /></Suspense>
        : <UnitDrawing input={v} cat={cat} dims={u} outside={view === 'out'} selected={at} onSelect={setPicked} onCut={(p, i, to) => { const a = areaAt(v.root, p, W, H), n = nodeAt(v.root, p); up({ root: moveCut(v.root, p, i, to, n?.k === 'split' && n.dir === 'h' ? a.h : a.w) }) }} />}</div>
      {view === '3d' ? <label className="opener"><span>{t('مسكّر', 'Closed')}</span><input id="unit-open" type="range" min="0" max="1" step="0.02" value={open} aria-label={t('افتح وسكّر', 'Open and close')} onChange={e => setOpen(Number(e.target.value))} /><span>{t('مفتوح', 'Open')}</span></label>
        : <small className="legend">{t('اضغط قسم لتعدّله، واسحب القاطع لتحرّكه. راس المثلث عند المسكة، والخط المتقطع بيفتح لبعيد عنك.', 'Tap a field to change it, drag a mullion to move it. Triangles point to the handle; dashed lines open away from you.')}</small>}
    </div>
    <div className="tools">
      <section><h3>{all.length > 1 ? t(`القسم ${all.indexOf(at) + 1} من ${all.length}`, `Field ${all.indexOf(at) + 1} of ${all.length}`) : t('الفتح', 'Opening')} <small>{tx(OPEN_NAMES[leaf.open])}</small></h3>
        <div className="opens" role="group" aria-label={t('طريقة الفتح', 'How it opens')}>{opensFor(s).map(o => <button key={o} type="button" title={tx(OPEN_NAMES[o])} aria-label={tx(OPEN_NAMES[o])} aria-pressed={leaf.open === o} onClick={() => setOpenKind(o)}><Glyph d={GLYPH[o]} /></button>)}</div>
        <div className="row fieldtools"><Button small disabled={depthOf(at) >= DEPTH} onClick={() => add('v')}><Glyph d="M16 4v24" />{t('قسّم بالعرض', 'Split sideways')}</Button><Button small disabled={depthOf(at) >= DEPTH} onClick={() => add('h')}><Glyph d="M4 16h24" />{t('قسّم بالطول', 'Split in height')}</Button><Button small kind="danger" disabled={!at} onClick={() => up({ root: removeAt(v.root, at, sizeOf) })}><Icon name="close" />{t('شيل القسم', 'Remove field')}</Button></div>
        {(canResize(v.root, at, 'v') || canResize(v.root, at, 'h')) && <div className="grid2">{canResize(v.root, at, 'v') && <SizeField label={t('عرض القسم', 'Field width')} unit={u} value={area.w} max={W} onChange={mm => up({ root: resizeField(v.root, at, 'v', mm, W, H) })} />}{canResize(v.root, at, 'h') && <SizeField label={t('ارتفاع القسم', 'Field height')} unit={u} value={area.h} max={H} onChange={mm => up({ root: resizeField(v.root, at, 'h', mm, W, H) })} />}</div>}
        <Pick label={all.length > 1 ? t('زجاج هالقسم', 'Glass in this field') : t('الزجاج', 'Glass')} value={leaf.glassId} onChange={glassId => setLeaf({ glassId })} items={[...(glass ? [] : [{ id: leaf.glassId, label: t('اختار', 'Choose') }]), ...usable.map(g => ({ id: g.id, label: `${tx(g.name)} · ${g.build}` }))]} hint={glass && glass.kind === 'glass' ? <span dir="ltr">Ug {glass.ug} · Rw {glass.rw} dB</span> : undefined} />
        {all.length > 1 && <Button small kind="quiet" onClick={() => up({ root: each(v.root, l => (isDoor(l.open) && !glass?.safety ? l : { ...l, glassId: leaf.glassId })) })}>{t('نفس الزجاج لكل الأقسام', 'Use this glass everywhere')}</Button>}
      </section>
      <section><h3>{t('المقاس الكامل', 'Overall size')}</h3><div className="grid2"><SizeField label={t('العرض', 'Width')} unit={u} value={v.width} onChange={w => resize(w, v.height)} /><SizeField label={t('الارتفاع', 'Height')} unit={u} value={v.height} min={300} onChange={h => resize(v.width, h)} /></div>{box > 0 && <small>{t(`الارتفاع بيشمل علبة الأباجور ${fromMm(box, u)} ${tx(UNIT_NAMES[u])}`, `Height includes the ${fromMm(box, u)} ${tx(UNIT_NAMES[u])} shutter box`)}</small>}</section>
      <section><h3>{t('اللون', 'Colour')}</h3><Swatches label={t('برّا', 'Outside')} id={v.colorOut} on={colorOut => up({ colorOut })} /><Swatches label={t('جوّا', 'Inside')} id={v.colorIn} on={colorIn => up({ colorIn })} /></section>
      <section className="grid2">
        {moving && (!simple || hardware.length > 1) && <Pick label={t('الإكسسوار', 'Hardware')} value={v.hardwareId} onChange={hardwareId => up({ hardwareId })} items={[...(hardware.some(h => h.id === v.hardwareId) ? [] : [{ id: v.hardwareId, label: t('اختار', 'Choose') }]), ...hardware.map(h => ({ id: h.id, label: tx(h.name) }))]} />}
        {moving && s.kind === 'casement' && !simple && <Pick label={t('جهة الفتح', 'Opens')} value={v.swing} onChange={swing => up({ swing })} items={[{ id: 'in', label: t('لجوّا', 'Inwards') }, { id: 'out', label: t('لبرّا', 'Outwards') }]} />}
        {cat.extras.filter(g => g.systemIds.includes(s.id)).map(g => <Pick key={g.id} label={tx(g.name)} value={v.options[g.id] ?? ''} onChange={id => setOption(g.id, id)} items={[...(g.required ? [] : [{ id: '', label: t('بلا', 'None') }]), ...g.choices.map(c => ({ id: c.id, label: tx(c.name) }))]} />)}
      </section>
    </div>
  </div>
}

/** Changing the system keeps the drawing when the new one can make it. */
export function switchSystem(cat: Catalog, v: UnitInput, systemId: string): UnitInput {
  const from = cat.systems.find(x => x.id === v.systemId), to = cat.systems.find(x => x.id === systemId)!
  if (!from || from.kind !== to.kind) return shapeInput(cat, systemId, '', undefined, v)
  const fresh = shapeInput(cat, systemId, 'door', undefined, v), can = opensFor(to)
  const good = cat.glass.filter(g => g.active && g.kind === 'glass' && fits(to, g)), safe = good.find(g => g.safety)?.id ?? good[0]?.id ?? ''
  const root = each(v.root, l => ({ ...l, open: can.includes(l.open) ? l.open : 'fixed', glassId: cat.glass.some(g => g.id === l.glassId && fits(to, g)) ? l.glassId : isDoor(l.open) ? safe : good[0]?.id ?? '' }))
  const before = v.height - boxOf(cat, v), after = v.height - boxOf(cat, { ...v, systemId, options: fresh.options })
  return { ...fresh, width: v.width, height: v.height, swing: v.swing, root: scale(root, 1, after / before) }
}
export function SystemPick({ cat, value: v, onChange }: { cat: Catalog; value: UnitInput; onChange(v: UnitInput): void }) {
  const { t, tx } = useApp()
  return <div className="chips" role="group" aria-label={t('النظام', 'System')}>{cat.systems.filter(x => x.active || x.id === v.systemId).map(x => <button key={x.id} type="button" aria-pressed={x.id === v.systemId} onClick={() => x.id !== v.systemId && onChange(switchSystem(cat, v, x.id))}>{tx(x.name)}</button>)}</div>
}
export function ShapePick({ cat, value: v, onChange }: { cat: Catalog; value: UnitInput; onChange(v: UnitInput): void }) {
  const { t, tx } = useApp()
  const s = cat.systems.find(x => x.id === v.systemId)
  if (!s) return null
  const label = (x: { name: Text }) => tx(x.name)
  return <div className="shapes" role="group" aria-label={t('شكل جاهز', 'Ready shape')}>{shapesFor(s).map(x => <button key={x.id} type="button" onClick={() => onChange(shapeInput(cat, s.id, x.id, undefined, v))}><ShapeIcon cat={cat} systemId={s.id} shape={x.id} /><span>{label(x)}</span></button>)}</div>
}
