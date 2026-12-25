import { randomId } from '@sys/core'
import { Button, Check, LengthField, Pick, useApp } from '@sys/ui'
import { useMemo, useState, type ReactNode } from 'react'
import { WALLS, type FinishPart, type Kind, type Model } from '../system/catalog'
import { KINDS, PART, ROOFS, WALL, check, defaultDesign, fits, freeFloor, freeSpot } from '../system/engine'
import { THICK, clamp, isDoor, itemBox, resize, wallLength } from '../system/geometry'
import type { Design } from '../system/input'
import { HouseArt } from './art'
import { useSize } from './parts'
import { Stage, type Mode } from './stage'
import type { Catalog, Unit } from './types'

type Tab = 'size' | 'look' | 'openings' | 'inside' | 'extras'
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * The designer used on the public site, in quotes and for saved designs. onChange fires when a change is
 * finished; while something is being dragged the design only changes in here.
 */
export function Designer({ cat, value, onChange, unit, head, foot }: { cat: Catalog; value: Design; onChange(d: Design): void; unit?: Unit; head?: ReactNode; foot?: ReactNode }) {
  const { t, tx, toast } = useApp()
  const [tab, setTab] = useState<Tab>('size')
  const [mode, setMode] = useState<Mode>('out')
  const [picked, setPicked] = useState<string | null>(null)
  const [live, setLive] = useState<Design | null>(null)
  const [past, setPast] = useState<{ done: Design[]; undone: Design[] }>({ done: [], undone: [] })
  const d = live ?? value
  const issues = useMemo(() => check(cat, d), [cat, d]), bad = useMemo(() => new Set(issues.flatMap(i => (i.id ? [i.id] : []))), [issues])
  const model = cat.models.find(m => m.id === d.modelId)
  const commit = (next: Design) => { setLive(null); if (same(next, value)) return; setPast(p => ({ done: [...p.done.slice(-39), value], undone: [] })); onChange(next) }
  const step = (back: boolean) => setPast(p => {
    const from = back ? p.done : p.undone, to = from.at(-1)
    if (!to) return p
    setLive(null); setPicked(null); onChange(to)
    return back ? { done: p.done.slice(0, -1), undone: [...p.undone, value] } : { done: [...p.done, value], undone: p.undone.slice(0, -1) }
  })
  const up = (p: Partial<Design>) => commit({ ...d, ...p })
  const change = (next: Design, done: boolean) => (done ? commit(next) : setLive(next))
  const select = (id: string | null) => {
    setPicked(id)
    if (id) setTab(d.openings.some(o => o.id === id) ? 'openings' : 'inside')
  }
  const go = (next: Tab) => { setTab(next); setPicked(null); setMode(next === 'inside' ? (mode === 'plan' ? 'plan' : 'in') : mode === 'in' ? 'out' : mode) }
  const TABS: [Tab, string][] = [['size', t('الموديل والمقاس', 'Model and size')], ['look', t('الشكل والألوان', 'Roof and colours')], ['openings', t('أبواب وشبابيك', 'Doors and windows')], ['inside', t('من جوّا', 'Inside')], ['extras', t('التجهيزات', 'Fittings')]]
  const body = { cat, d, commit, up, unit, picked, setPicked, toast }
  return <div className="designer">
    <Stage cat={cat} d={d} unit={unit} mode={mode} setMode={setMode} selected={picked} bad={bad} onSelect={select} onChange={change} />
    <div className="panel3">
      {head}
      <div className="steps3" role="tablist" aria-label={t('خطوات التصميم', 'Design steps')}>{TABS.map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => go(id)}>{l}</button>)}</div>
      <div className="tabbody">
        {!model?.active && <p className="problem">{t('هالموديل مو متوفر حالياً. اختار غيره.', 'This model is not available now. Choose another.')}</p>}
        {tab === 'size' && <SizeTab {...body} model={model} />}
        {model && tab === 'look' && <LookTab {...body} model={model} />}
        {model && tab === 'openings' && <OpeningsTab {...body} />}
        {model && tab === 'inside' && <InsideTab {...body} />}
        {model && tab === 'extras' && <ExtrasTab {...body} />}
        {issues.length > 0 && <ul className="issues" aria-live="polite">{issues.slice(0, 4).map((i, n) => <li key={n}>{i.id ? <button type="button" onClick={() => select(i.id!)}>{tx(i.text)}</button> : tx(i.text)}</li>)}</ul>}
        <div className="row undo"><Button small disabled={!past.done.length} onClick={() => step(true)}>{t('تراجع', 'Undo')}</Button><Button small disabled={!past.undone.length} onClick={() => step(false)}>{t('أعد', 'Redo')}</Button></div>
      </div>
      {foot}
    </div>
  </div>
}

interface Body { cat: Catalog; d: Design; commit(d: Design): void; up(p: Partial<Design>): void; unit?: Unit; picked: string | null; setPicked(id: string | null): void; toast(text: string, bad?: boolean): void }

function SizeTab({ cat, d, commit, up, unit, model }: Body & { model?: Model }) {
  const { t, tx } = useApp()
  const { long } = useSize(unit)
  const models = cat.models.filter(m => m.active || m.id === d.modelId), kinds = (Object.keys(KINDS) as Kind[]).filter(k => models.some(m => m.kind === k))
  const [kind, setKind] = useState<Kind>(model?.kind ?? kinds[0])
  const made = (l: number, w: number) => { const x = model!.table; return x.prices[x.widths.indexOf(w)]?.[x.lengths.indexOf(l)] != null }
  /** The nearest size that is made, when the other side has to give way. */
  const near = (list: number[], from: number, ok: (n: number) => boolean) => list.filter(ok).sort((a, b) => Math.abs(a - from) - Math.abs(b - from))[0]
  return <>
    <div className="chips" role="group" aria-label={t('النوع', 'Type')}>{kinds.map(k => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{tx(KINDS[k])}</button>)}</div>
    <div className="modelpick">{models.filter(m => m.kind === kind).map(m => <button key={m.id} type="button" aria-pressed={m.id === d.modelId} onClick={() => m.id !== d.modelId && commit(defaultDesign(cat, m.id, d.regionId))}><HouseArt cat={cat} d={m.id === d.modelId ? d : defaultDesign(cat, m.id)} /><b>{tx(m.name)}</b><span>{tx(m.about)}</span></button>)}</div>
    {model && <>
      <Choice label={t('الطول', 'Length')} items={model.table.lengths.filter(l => model.table.widths.some(w => made(l, w)))} value={d.length} show={long} onPick={length => commit(resize(d, { length, width: made(length, d.width) ? d.width : near(model.table.widths, d.width, w => made(length, w)) }, cat))} />
      <Choice label={t('العرض', 'Width')} items={model.table.widths.filter(w => model.table.lengths.some(l => made(l, w)))} value={d.width} show={long} onPick={width => commit(resize(d, { width, length: made(d.length, width) ? d.length : near(model.table.lengths, d.length, l => made(l, width)) }, cat))} />
      <Choice label={t('ارتفاع الجدار', 'Wall height')} items={model.heights.map(h => h.mm)} value={d.height} show={long} onPick={height => up({ height })} />
    </>}
  </>
}
const Choice = ({ label, items, value, show, onPick }: { label: string; items: number[]; value: number; show(n: number): string; onPick(n: number): void }) =>
  <div className="field"><span className="lbl">{label}</span><div className="chips" role="group" aria-label={label}>{items.map(n => <button key={n} type="button" aria-pressed={n === value} onClick={() => n !== value && onPick(n)}>{show(n)}</button>)}</div></div>

function LookTab({ cat, d, up, model }: Body & { model: Model }) {
  const { t, tx } = useApp()
  return <>
    <div className="field"><span className="lbl">{t('شكل السقف', 'Roof shape')}</span><div className="chips" role="group">{model.roofs.map(r => <button key={r.shape} type="button" aria-pressed={r.shape === d.roof} onClick={() => up({ roof: r.shape })}>{tx(ROOFS[r.shape])}</button>)}</div></div>
    {(['wall', 'roof', 'trim', 'floor'] as FinishPart[]).map(part => {
      const list = cat.finishes.filter(f => f.part === part && fits(f, d.modelId) && (f.active || f.id === d.finishes[part].id)), pick = d.finishes[part]
      return list.length > 0 && <div key={part} className="field"><span className="lbl">{tx(PART[part])}</span>
        {list.map(f => <div key={f.id} className="swatches" role="group" aria-label={tx(f.name)}><span>{tx(f.name)}</span>{f.colors.map(c => <button key={c.id} type="button" title={tx(c.name)} aria-label={`${tx(f.name)} ${tx(c.name)}`} aria-pressed={pick.id === f.id && pick.color === c.id} style={{ background: c.hex }} onClick={() => up({ finishes: { ...d.finishes, [part]: { id: f.id, color: c.id } } })} />)}
          {pick.id === f.id && <em>{tx(f.colors.find(c => c.id === pick.color)?.name)}</em>}</div>)}</div>
    })}
  </>
}

function OpeningsTab({ cat, d, commit, unit, picked, setPicked, toast }: Body) {
  const { t, tx } = useApp()
  const { size } = useSize(unit)
  const list = cat.openings.filter(o => o.active && fits(o, d.modelId)), o = d.openings.find(x => x.id === picked), type = cat.openings.find(x => x.id === o?.openingId)
  const add = (openingId: string) => {
    const spot = freeSpot(cat, d, openingId)
    if (!spot) return toast(t('ما في مكان فاضي إله. كبّر المقاس أو شيل شي.', 'There is no free place for it. Go up a size or remove something.'), true)
    const id = randomId(8)
    commit({ ...d, openings: [...d.openings, { id, openingId, ...spot }] }); setPicked(id)
  }
  const edit = (p: Partial<Design['openings'][number]>) => commit({ ...d, openings: d.openings.map(x => (x.id === picked ? { ...x, ...p } : x)) })
  return <>
    <p className="muted">{t('اضغط لتضيف، وبعدها اسحبه بمكانه على الرسمة.', 'Tap to add, then drag it into place on the picture.')}</p>
    {o && type && <div className="picked"><h3>{tx(type.name)}</h3><div className="grid2">
      <Pick label={t('الجدار', 'Wall')} value={o.wall} onChange={wall => edit({ wall, at: clamp(o.at, 0, wallLength(d, wall) - type.w) })} items={WALLS.map(id => ({ id, label: tx(WALL[id]) }))} />
      <LengthField label={o.wall === 'front' || o.wall === 'back' ? t('البعد عن الطرف اليسار', 'From the left end') : t('البعد عن الجدار اللي ورا', 'From the back')} unit={unit} value={o.at} onChange={at => edit({ at: clamp(at, 0, 40_000) })} /></div>
      <Button small kind="danger" onClick={() => { commit({ ...d, openings: d.openings.filter(x => x.id !== picked) }); setPicked(null) }}>{t('شيله', 'Remove')}</Button></div>}
    <Adders items={list.map(x => ({ id: x.id, name: tx(x.name), note: `${size(x.w)} × ${size(x.h)}`, count: d.openings.filter(p => p.openingId === x.id).length, door: isDoor(x) }))} onAdd={add} />
  </>
}
const Adders = ({ items, onAdd }: { items: { id: string; name: string; note: string; count: number; door?: boolean }[]; onAdd(id: string): void }) => {
  const { t } = useApp()
  return <ul className="adders">{items.map(i => <li key={i.id}><button type="button" onClick={() => onAdd(i.id)} aria-label={`${t('ضيف', 'Add')} ${i.name}`}><span><b>{i.name}</b><small dir="ltr">{i.note}</small></span>{i.count > 0 && <em>{i.count}</em>}<i aria-hidden="true">+</i></button></li>)}</ul>
}

function InsideTab({ cat, d, commit, unit, picked, setPicked, toast }: Body) {
  const { t, tx } = useApp()
  const { size } = useSize(unit)
  const list = cat.items.filter(i => i.active && fits(i, d.modelId)), item = d.items.find(x => x.id === picked), type = cat.items.find(x => x.id === item?.itemId), wall = d.walls.find(x => x.id === picked)
  const full = () => toast(t('ما في مكان فاضي إله. كبّر المقاس أو شيل شي.', 'There is no free place for it. Go up a size or remove something.'), true)
  const add = (itemId: string) => {
    const spot = freeFloor(cat, d, itemId)
    if (!spot) return full()
    const id = randomId(8)
    commit({ ...d, items: [...d.items, { id, itemId, ...spot }] }); setPicked(id)
  }
  const addWall = (dir: 'across' | 'along') => {
    const long = dir === 'across' ? d.length : d.width, to = (dir === 'across' ? d.width : d.length) - THICK, id = randomId(8), before = check(cat, d).length
    // The free line nearest the middle; the middle itself when there is none, for the person to sort out.
    const spots = Array.from({ length: Math.floor((long - 1200) / 50) + 1 }, (_, i) => 600 + i * 50).sort((a, b) => Math.abs(a - long / 2) - Math.abs(b - long / 2))
    if (!spots.length) return full()
    const at = (n: number): Design => ({ ...d, walls: [...d.walls, { id, dir, at: n, from: THICK, to, door: to > 1200 }] })
    commit(at(spots.find(n => check(cat, at(n)).length <= before) ?? spots[0])); setPicked(id)
  }
  const drop = () => { commit({ ...d, items: d.items.filter(x => x.id !== picked), walls: d.walls.filter(x => x.id !== picked) }); setPicked(null) }
  const turn = () => commit({ ...d, items: d.items.map(x => {
    if (x.id !== picked || !type) return x
    // Turns about its middle and stays between the walls.
    const next = { ...x, turn: ((x.turn + 90) % 360) as typeof x.turn }, a = itemBox(type, x), b = itemBox(type, next)
    return { ...next, x: clamp(Math.round(a.x + (a.w - b.w) / 2), THICK, d.length - THICK - b.w), z: clamp(Math.round(a.z + (a.d - b.d) / 2), THICK, d.width - THICK - b.d) }
  }) })
  const slide = (p: Partial<Design['items'][number]>) => commit({ ...d, items: d.items.map(x => (x.id === picked ? { ...x, ...p } : x)) })
  const editWall = (p: Partial<Design['walls'][number]>) => commit({ ...d, walls: d.walls.map(x => (x.id === picked ? { ...x, ...p } : x)) })
  return <>
    <p className="muted">{t('حرّك الجدران والأغراض على «المخطط».', 'Move walls and furniture on the floor plan.')}</p>
    {item && type && <div className="picked"><h3>{tx(type.name)}</h3><div className="grid2"><LengthField label={t('من اليسار', 'From the left')} unit={unit} value={item.x} onChange={x => slide({ x: clamp(x, 0, 40_000) })} /><LengthField label={t('من ورا', 'From the back')} unit={unit} value={item.z} onChange={z => slide({ z: clamp(z, 0, 40_000) })} /></div>
      <div className="row"><Button small onClick={turn}>{t('دوّره', 'Turn')}</Button><Button small kind="danger" onClick={drop}>{t('شيله', 'Remove')}</Button></div></div>}
    {wall && <div className="picked"><h3>{t('جدار داخلي', 'Inside wall')}</h3><div className="grid2"><LengthField label={wall.dir === 'across' ? t('البعد عن اليسار', 'From the left') : t('البعد عن ورا', 'From the back')} unit={unit} value={wall.at} onChange={at => editWall({ at: clamp(at, 0, 40_000) })} /><LengthField label={t('بيبلش عند', 'Starts at')} unit={unit} value={wall.from} onChange={from => editWall({ from: clamp(from, 0, 40_000) })} /><LengthField label={t('بيخلص عند', 'Ends at')} unit={unit} value={wall.to} onChange={to => editWall({ to: clamp(to, 0, 40_000) })} /></div>
      <Check label={t('فيه باب', 'With a door')} value={wall.door} onChange={door => editWall({ door })} /><Button small kind="danger" onClick={drop}>{t('شيله', 'Remove')}</Button></div>}
    <div className="field"><span className="lbl">{t('جدران', 'Walls')}</span><div className="row"><Button small onClick={() => addWall('across')}>{t('جدار بالعرض', 'Wall across')}</Button><Button small onClick={() => addWall('along')}>{t('جدار بالطول', 'Wall along')}</Button></div></div>
    <Adders items={list.map(x => ({ id: x.id, name: tx(x.name), note: `${size(x.w)} × ${size(x.d)}`, count: d.items.filter(p => p.itemId === x.id).length }))} onAdd={add} />
  </>
}

function ExtrasTab({ cat, d, up }: Body) {
  const { t, tx } = useApp()
  return <>{cat.options.filter(g => fits(g, d.modelId)).map(g => <div key={g.id} className="field"><span className="lbl">{tx(g.name)}</span><div className="chips" role="group" aria-label={tx(g.name)}>
    {!g.required && <button type="button" aria-pressed={!d.options[g.id]} onClick={() => { const { [g.id]: _, ...options } = d.options; up({ options }) }}>{t('بلا', 'None')}</button>}
    {g.choices.map(c => <button key={c.id} type="button" aria-pressed={d.options[g.id] === c.id} onClick={() => up({ options: { ...d.options, [g.id]: c.id } })}>{tx(c.name)}</button>)}</div></div>)}</>
}
