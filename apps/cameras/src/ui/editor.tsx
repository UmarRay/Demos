import { randomId, type Out } from '@sys/core'
import { Button, Check, Field, Icon, LengthField, Modal, NumberBox, Pick, TextField, UNIT_NAMES, useAction, useApi, useApp } from '@sys/ui'
import { useEffect, useRef, useState } from 'react'
import type { CameraMethods } from '../system'
import { SYSTEMS, type Catalog, type Product, type SystemKind } from '../system/catalog'
import { autoCable, cableLength, density, isNode, levelAt, newDevice } from '../system/plan'
import { boxWalls } from '../system/templates'
import { LEVELS, type Design, type Device, type Floor, type Level, type Point, type Room, type Wall } from '../system/survey'
import { readPicture, toJpeg } from './data'
import { GlyphIcon, SYSTEM } from './glyphs'
import { AccessoryFields, ProductPick } from './line'
import { FloorTabs, LEVEL_TEXT, Layers, LevelKey, PlanCanvas, SHOW, type Target } from './plan'

export type Loaded = Out<CameraMethods['surveys.get']>
export interface Doc { name: string; address: string; design: Design }
/** How a change enters the undo list: as its own step, merged into one a moment ago (typing, sliders), or not at all (mid-drag). */
export type Step = 'own' | 'merge' | 'none'
export type Change = (next: Doc | ((d: Doc) => Doc), step?: Step) => void
type Tool = 'select' | 'device' | 'cable' | 'wall' | 'room' | 'yard' | 'door' | 'window' | 'scale' | 'comment'

const snap = (n: number, step = 100) => Math.round(n / step) * step
const inside = (p: Point, f: Floor) => ({ x: Math.round(Math.min(f.w, Math.max(0, p.x))), y: Math.round(Math.min(f.h, Math.max(0, p.y))) })
/** Lines within a few degrees of level or upright become exactly so. */
function straight(a: Point, b: Point): Point {
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y)
  return dy < dx * 0.12 ? { x: b.x, y: a.y } : dx < dy * 0.12 ? { x: a.x, y: b.y } : b
}
/** The closest spot on any wall, for hanging doors and windows. */
function onWall(p: Point, walls: Wall[]): Point | null {
  let best: { at: Point; d: number } | null = null
  for (const w of walls) {
    if (w.kind !== 'wall') continue
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1, len = dx * dx + dy * dy
    if (!len) continue
    const k = Math.min(1, Math.max(0, ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / len))
    const at = { x: Math.round(w.x1 + k * dx), y: Math.round(w.y1 + k * dy) }, d = Math.hypot(at.x - p.x, at.y - p.y)
    if (!best || d < best.d) best = { at, d }
  }
  return best && best.d < 1500 ? best.at : null
}
const ICON: Record<Exclude<Tool, 'device'>, string> = {
  select: 'M5 3l14 8-6 2-3 6z', cable: 'M5 5h6v14h8M5 5a1 1 0 1 0 0 .010M19 19a1 1 0 1 0 0 .010', wall: 'M3 6h18v12H3zM3 12h18M9 6v6M15 12v6', room: 'M4 4h16v16H4z', yard: 'M4 4h4M12 4h4M20 4v4M20 12v4M20 20h-4M12 20H8M4 20v-4M4 12V8',
  door: 'M6 21V4h10v17M3 21h18M13 13h.010', window: 'M4 4h16v16H4zM12 4v16M4 12h16', scale: 'M3 15 15 3l6 6L9 21zM8 10l2 2M11 7l2 2M14 4l2 2', comment: 'M4 5h16v11H11l-4 4v-4H4z',
}

export function PlanEditor({ data, cat, doc, change, undo, redo, focus, onComment, reloadImages }: {
  data: Loaded; cat: Catalog; doc: Doc; change: Change; undo?: () => void; redo?: () => void
  focus: { floorId?: string; deviceId?: string } | null; onComment(floorId: string, x: number, y: number, text: string): Promise<boolean>; reloadImages(): Promise<void>
}) {
  const { t, tx, settings, lang } = useApp()
  const { floors } = doc.design
  const [floorId, setFloorId] = useState(focus?.floorId ?? floors[0].id)
  const f = floors.find(x => x.id === floorId) ?? floors[0]
  const [tool, setTool] = useState<Tool>('select')
  const [armed, setArmed] = useState<Product | null>(null)
  const [sel, setSel] = useState<Target | null>(focus?.deviceId ? { kind: 'device', id: focus.deviceId } : null)
  const [show, setShow] = useState(SHOW)
  const [line, setLine] = useState<{ a: Point; b: Point } | null>(null)
  const [wire, setWire] = useState<{ from: string | null; points: Point[]; at: Point } | null>(null)
  const [measure, setMeasure] = useState<{ mm: number; real: number } | null>(null)
  const [note, setNote] = useState<{ x: number; y: number; text: string } | null>(null)
  const drag = useRef<{ target: Target; from: Point; first: Floor; moved: boolean } | null>(null)
  const { busy, act } = useAction()
  const board = useRef<HTMLDivElement>(null)
  const find = (id: string) => cat.products.find(p => p.id === id)
  const setFloor = (g: (f: Floor) => Floor, step: Step = 'own') => change(d => ({ ...d, design: { ...d.design, floors: d.design.floors.map(x => (x.id === f.id ? g(x) : x)) } }), step)
  const setDevice = (id: string, p: Partial<Device>, step: Step = 'own') => setFloor(x => ({ ...x, devices: x.devices.map(d => (d.id === id ? { ...d, ...p } : d)) }), step)
  const choose = (next: Tool) => { setTool(next); setWire(null); setLine(null); if (next !== 'device') setArmed(null); if (next !== 'select') setSel(null) }
  const remove = (s: Target) => {
    setSel(null)
    setFloor(x => ({
      ...x, devices: x.devices.filter(d => !(s.kind === 'device' && d.id === s.id)), walls: x.walls.filter(w => !(s.kind === 'wall' && w.id === s.id)), rooms: x.rooms.filter(r => !(s.kind === 'room' && r.id === s.id)),
      cables: x.cables.filter(c => !(s.kind === 'cable' && c.id === s.id) && !(s.kind === 'device' && (c.from === s.id || c.to === s.id))),
    }))
  }
  const addCable = (w: { from: string | null; points: Point[] }, to: string | null) => {
    const p = find(f.devices.find(d => d.id === (w.from ?? to))?.productId ?? ''), other = find(f.devices.find(d => d.id === to)?.productId ?? '')
    const system = p && !isNode(p) ? p.system : other?.system ?? p?.system ?? 'video'
    const type = cat.cables.find(c => c.active && c.systems.includes(system)) ?? cat.cables.find(c => c.active)
    if (!type || (!w.from && !to && w.points.length < 2)) return
    const id = randomId()
    setFloor(x => ({ ...x, cables: [...x.cables, { id, cableId: type.id, from: w.from, to, points: w.points, extra: 0 }] }))
    setSel({ kind: 'cable', id })
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element).closest('input, textarea, select, dialog')) return
      const s = sel && f.devices.find(d => sel.kind === 'device' && d.id === sel.id)
      const step = e.shiftKey ? 1000 : 100, by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? redo : undo)?.() }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo?.() }
      else if (e.key === 'Escape') { choose('select'); setSel(null) }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && sel && sel.kind !== 'comment' && sel.kind !== 'turn') { e.preventDefault(); remove(sel) }
      else if (by && s) { e.preventDefault(); setDevice(s.id, inside({ x: s.x + by[0], y: s.y + by[1] }, f)) }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })

  const down = (p: Point, target: Target | null) => {
    const at = inside(p, f)
    if (tool === 'device' && armed) {
      const d = newDevice(doc.design, armed, at, randomId())
      setFloor(x => ({ ...x, devices: [...x.devices, d] })); setSel({ kind: 'device', id: d.id })
      return
    }
    if (tool === 'comment') { setNote({ ...at, text: '' }); return }
    if (tool === 'cable') {
      const hit = target?.kind === 'device' ? target.id : null
      if (!wire) setWire({ from: hit, points: hit ? [] : [at], at })
      else if (hit && hit !== wire.from) { addCable(wire, hit); setWire(null) }
      else if (!hit) setWire({ ...wire, points: [...wire.points, straight(wire.points.at(-1) ?? f.devices.find(d => d.id === wire.from) ?? at, at)], at })
      return
    }
    if (tool !== 'select') {
      const a = tool === 'door' || tool === 'window' ? onWall(at, f.walls) : tool === 'scale' ? at : { x: snap(at.x), y: snap(at.y) }
      if (a) setLine({ a, b: a })
      return
    }
    setSel(target?.kind === 'turn' ? { kind: 'device', id: target.id } : target)
    if (target && target.kind !== 'comment' && target.kind !== 'cable') drag.current = { target, from: p, first: f, moved: false }
  }
  const move = (p: Point) => {
    if (wire) { setWire({ ...wire, at: inside(p, f) }); return }
    if (line) {
      const at = inside(p, f)
      const b = tool === 'wall' ? straight(line.a, { x: snap(at.x), y: snap(at.y) }) : tool === 'room' || tool === 'yard' ? { x: snap(at.x), y: snap(at.y) } : tool === 'scale' ? at : onWall(at, f.walls) ?? line.b
      setLine({ ...line, b }); return
    }
    const g = drag.current
    if (!g) return
    const dx = p.x - g.from.x, dy = p.y - g.from.y
    if (!g.moved && Math.hypot(dx, dy) < f.w / 300) return
    const step: Step = g.moved ? 'none' : 'own'
    g.moved = true
    const { kind, id } = g.target
    if (kind === 'turn') { const d = f.devices.find(x => x.id === id)!; setDevice(id, { angle: (Math.round((Math.atan2(p.y - d.y, p.x - d.x) * 180) / Math.PI) + 360) % 360 }, step) }
    if (kind === 'device') { const d = g.first.devices.find(x => x.id === id)!; setDevice(id, inside({ x: d.x + dx, y: d.y + dy }, f), step) }
    if (kind === 'wall') { const w = g.first.walls.find(x => x.id === id)!, sx = snap(dx), sy = snap(dy); setFloor(x => ({ ...x, walls: x.walls.map(y => (y.id === id ? { ...w, x1: w.x1 + sx, x2: w.x2 + sx, y1: w.y1 + sy, y2: w.y2 + sy } : y)) }), step) }
    if (kind === 'room') { const r = g.first.rooms.find(x => x.id === id)!; if (r.outdoor) setFloor(x => ({ ...x, rooms: x.rooms.map(y => (y.id === id ? { ...r, x: r.x + snap(dx), y: r.y + snap(dy) } : y)) }), step) }
  }
  const up = () => {
    drag.current = null
    if (!line) return
    const { a, b } = line, long = Math.hypot(b.x - a.x, b.y - a.y)
    setLine(null)
    if (tool === 'scale') { if (long > 200) setMeasure({ mm: long, real: Math.round(long) }); return }
    if (tool === 'room' || tool === 'yard') {
      const box = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
      if (box.w < 500 || box.h < 500) return
      const room: Room = { id: randomId(), name: tool === 'yard' ? t('منطقة خارجية', 'Outdoor area') : `${lang === 'ar' ? 'غرفة' : 'Room'} ${f.rooms.filter(r => !r.outdoor).length + 1}`, ...box, outdoor: tool === 'yard' }
      setFloor(x => ({ ...x, rooms: tool === 'yard' ? [room, ...x.rooms] : [...x.rooms, room], walls: tool === 'yard' ? x.walls : [...x.walls, ...boxWalls(box, randomId)] }))
      choose('select'); setSel({ kind: 'room', id: room.id })
      return
    }
    if (long >= 200) setFloor(x => ({ ...x, walls: [...x.walls, { id: randomId(), kind: tool as Wall['kind'], x1: a.x, y1: a.y, x2: b.x, y2: b.y }] }))
  }

  /** The true length of a drawn line sets the size of the floor and moves everything with it. */
  const rescale = (k: number) => setFloor(x => {
    const m = (n: number) => Math.round(n * k), at = (p: Point) => ({ x: m(p.x), y: m(p.y) })
    return { ...x, w: m(x.w), h: m(x.h), walls: x.walls.map(w => ({ ...w, x1: m(w.x1), y1: m(w.y1), x2: m(w.x2), y2: m(w.y2) })), rooms: x.rooms.map(r => ({ ...r, x: m(r.x), y: m(r.y), w: m(r.w), h: m(r.h) })), devices: x.devices.map(d => ({ ...d, ...at(d) })), cables: x.cables.map(c => ({ ...c, points: c.points.map(at) })) }
  })
  const api = useApi<CameraMethods>()
  const upload = (file?: File) => file && act(async () => {
    const canvas = await readPicture(file)
    const photo = await api('photos.add', { id: data.survey.id, deviceId: '', note: '', data: toJpeg(canvas), plan: true })
    // The floor takes the shape of the picture and keeps its width until the scale is set.
    setFloor(x => ({ ...x, imageId: photo.id, h: Math.max(1000, Math.round((x.w * canvas.height) / canvas.width)) }))
    await reloadImages()
    choose('scale')
  }, t('انرفع المخطط. ارسم خط على شي بتعرف طوله لنضبط القياس', 'Plan added. Draw along something you know the length of to set the scale'))

  const device = sel?.kind === 'device' ? f.devices.find(d => d.id === sel.id) : undefined
  const hints: Partial<Record<Tool, string>> = {
    device: armed ? `${tx(armed.name)}: ${t('اضغط مكانه عالمخطط', 'tap where it goes')}` : t('اختار جهاز من القائمة', 'Choose a device from the list'),
    cable: wire ? t('اضغط للانعطاف، واضغط الجهاز التاني لتخلص', 'Tap to turn a corner, tap the second device to finish') : t('اضغط أول جهاز', 'Tap the first device'),
    wall: t('اسحب لترسم جدار', 'Drag to draw a wall'), room: t('اسحب مستطيل للغرفة', 'Drag a rectangle for the room'), yard: t('اسحب مستطيل للمنطقة الخارجية', 'Drag a rectangle for the outdoor area'),
    door: t('اسحب على جدار موجود', 'Drag along an existing wall'), window: t('اسحب على جدار موجود', 'Drag along an existing wall'), scale: t('ارسم خط على شي بتعرف طوله', 'Draw along something you know the length of'), comment: t('اضغط مكان الملاحظة', 'Tap where the note belongs'),
  }
  const names: Record<Exclude<Tool, 'device'>, string> = { select: t('تحديد وتحريك', 'Select'), cable: t('كابل', 'Cable'), wall: t('جدار', 'Wall'), room: t('غرفة', 'Add room'), yard: t('خارجي', 'Outdoors'), door: t('باب', 'Door'), window: t('شباك', 'Window'), scale: t('القياس', 'Scale'), comment: t('ملاحظة', 'Note') }
  const addFloor = () => {
    const floor: Floor = { ...f, id: randomId(), name: `${t('طابق', 'Floor')} ${floors.length + 1}`, imageId: '', walls: f.walls.map(w => ({ ...w, id: randomId() })), rooms: f.rooms.filter(r => !r.outdoor).map(r => ({ ...r, id: randomId() })), devices: [], cables: [] }
    change(d => ({ ...d, design: { ...d.design, floors: [...d.design.floors, floor] } })); setFloorId(floor.id); setSel(null)
  }
  return <div className="studio2">
    <div className="tools" role="toolbar" aria-label={t('أدوات الرسم', 'Drawing tools')}>{(Object.keys(ICON) as (keyof typeof ICON)[]).map(k => <button key={k} type="button" aria-pressed={tool === k} onClick={() => { choose(k); setSel(null) }}><Icon name={ICON[k] as `M${string}`} /><span>{names[k]}</span></button>)}
      <button type="button" disabled={!undo} onClick={undo}><Icon name="M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2" /><span>{t('تراجع', 'Undo')}</span></button><button type="button" disabled={!redo} onClick={redo}><Icon name="M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10h2" /><span>{t('إعادة', 'Redo')}</span></button></div>
    <div className="board2" ref={board}>
      <FloorTabs floors={floors} value={f.id} onChange={id => { setFloorId(id); setSel(null); setWire(null) }}><button type="button" disabled={floors.length >= 20} onClick={addFloor}>+ {t('طابق', 'Floor')}</button></FloorTabs>
      <Layers show={show} onChange={setShow} floor={f} cat={cat} />
      <p className="hint" role="status">{hints[tool] ?? (device ? t('اسحب الجهاز لتنقله، والدايرة البرتقالية لتلفّه', 'Drag the device to move it, and the orange handle to turn it') : t('اضغط أي شي لتعدله، واسحب الفراغ لتحرك المخطط', 'Tap anything to edit it, drag empty space to move the plan'))}
        {tool !== 'select' && <Button small kind="quiet" onClick={() => { if (tool === 'cable' && wire && wire.points.length + (wire.from ? 1 : 0) > 1) addCable(wire, null); choose('select') }}>{t('خلصت', 'Done')}</Button>}</p>
      <PlanCanvas mode="edit" floor={f} cat={cat} image={data.images[f.imageId]} show={show} selected={sel} comments={data.comments} cursor={tool === 'select' ? undefined : 'crosshair'} label={`${t('مخطط', 'Plan of')} ${f.name}`} onDown={down} onMove={move} onUp={up}>
        {line && (tool === 'room' || tool === 'yard' ? <rect x={Math.min(line.a.x, line.b.x)} y={Math.min(line.a.y, line.b.y)} width={Math.abs(line.a.x - line.b.x)} height={Math.abs(line.a.y - line.b.y)} fill="#d1430a22" stroke="#d1430a" strokeWidth={f.w / 400} /> : <line x1={line.a.x} y1={line.a.y} x2={line.b.x} y2={line.b.y} stroke="#d1430a" strokeWidth={f.w / 200} />)}
        {wire && <polyline points={[...(wire.from ? [f.devices.find(d => d.id === wire.from)!] : []), ...wire.points, wire.at].map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#d1430a" strokeWidth={f.w / 400} pointerEvents="none" />}
      </PlanCanvas>
      {show.cover && f.devices.some(d => find(d.productId)?.cover?.px) && <LevelKey levels={cat.setup.levels} />}
    </div>
    <aside className="inspector panel">
      {device ? <DevicePanel key={device.id} d={device} floor={f} cat={cat} set={p => setDevice(device.id, p, 'merge')} onRemove={() => remove({ kind: 'device', id: device.id })} onCopy={() => { const p = find(device.productId); if (!p) return; const d = { ...device, id: randomId(), label: newDevice(doc.design, p, device, 'x').label, ...inside({ x: device.x + 800, y: device.y + 800 }, f) }; setFloor(x => ({ ...x, devices: [...x.devices, d] })); setSel({ kind: 'device', id: d.id }) }} />
        : sel?.kind === 'cable' ? <CablePanel floor={f} id={sel.id} cat={cat} setFloor={setFloor} onRemove={() => remove(sel)} />
        : sel?.kind === 'room' ? <RoomPanel floor={f} id={sel.id} setFloor={setFloor} onRemove={() => remove(sel)} />
        : sel?.kind === 'wall' ? <WallPanel floor={f} id={sel.id} setFloor={setFloor} onRemove={() => remove(sel)} />
        : sel?.kind === 'comment' ? <Noted text={data.comments.find(c => c.id === sel.id)} />
        : <Palette cat={cat} armed={armed} onArm={p => {
          setArmed(p); setTool('device'); setSel(null); setWire(null)
          // On a phone the list is below the plan, so go back up to where the device will be placed.
          if (board.current!.getBoundingClientRect().top < 0) board.current!.scrollIntoView({ behavior: 'smooth' })
        }} />}
      {!sel && <details className="floorbox"><summary>{t('إعدادات الطابق', 'Floor settings')}</summary>
        <TextField label={t('اسم الطابق', 'Floor name')} value={f.name} maxLength={100} onChange={name => name && setFloor(x => ({ ...x, name }), 'merge')} />
        <div className="grid2"><LengthField label={t('العرض', 'Width')} unit="m" value={f.w} onChange={w => w >= 1000 && w <= 1_000_000 && setFloor(x => ({ ...x, w }))} /><LengthField label={t('الطول', 'Depth')} unit="m" value={f.h} onChange={h => h >= 1000 && h <= 1_000_000 && setFloor(x => ({ ...x, h }))} /><LengthField label={t('ارتفاع السقف', 'Ceiling height')} unit="m" value={f.ceiling} onChange={ceiling => ceiling >= 1000 && ceiling <= 50_000 && setFloor(x => ({ ...x, ceiling }))} /></div>
        <Field label={t('صورة أو PDF للمخطط', 'Picture or PDF of the plan')}>{id => <input id={id} type="file" accept="image/*,application/pdf" disabled={busy} onChange={e => { void upload(e.target.files?.[0]); e.target.value = '' }} />}</Field>
        <div className="row"><Button small disabled={!f.devices.some(d => isNode(find(d.productId)))} onClick={() => setFloor(x => ({ ...x, cables: [...x.cables, ...autoCable(x, cat, randomId)] }))}>{t('وصّل كل الأجهزة بكابلات', 'Cable every device')}</Button>
          {f.imageId && <Button small onClick={() => setFloor(x => ({ ...x, imageId: '' }))}>{t('شيل صورة الخلفية', 'Remove the picture')}</Button>}
          {floors.length > 1 && <Button small kind="danger" onClick={() => { change(d => ({ ...d, design: { ...d.design, floors: d.design.floors.filter(x => x.id !== f.id) } })); setFloorId(floors.find(x => x.id !== f.id)!.id) }}>{t('احذف الطابق', 'Delete floor')}</Button>}</div></details>}
    </aside>
    {measure && <Modal title={t('قديش طول هالخط بالحقيقة؟', 'How long is this line in reality?')} onClose={() => setMeasure(null)}><form onSubmit={e => { e.preventDefault(); const k = measure.real / measure.mm; if (f.w * k < 1000 || f.w * k > 1_000_000 || f.h * k < 1000 || f.h * k > 1_000_000) return; rescale(k); setMeasure(null); choose('select') }}>
      <LengthField label={t('الطول الحقيقي', 'Real length')} unit={settings?.unit} value={measure.real} onChange={real => setMeasure({ ...measure, real })} hint={`${t('عالمخطط هلأ', 'On the plan now')}: ${(measure.mm / 1000).toFixed(2)} ${tx(UNIT_NAMES.m)}`} />
      <footer className="row end"><Button type="submit" kind="main" disabled={measure.real < 1}>{t('اضبط القياس', 'Set the scale')}</Button></footer></form></Modal>}
    {note && <Modal title={t('ملاحظة عالمخطط', 'Note on the plan')} onClose={() => setNote(null)}><form onSubmit={async e => { e.preventDefault(); if (await onComment(f.id, note.x, note.y, note.text)) { setNote(null); choose('select') } }}>
      <TextField label={t('الملاحظة', 'Note')} value={note.text} onChange={text => setNote({ ...note, text })} required maxLength={1000} autoFocus lang={lang} /><footer className="row end"><Button type="submit" kind="main" disabled={!note.text.trim()}>{t('حفظ', 'Save')}</Button></footer></form></Modal>}
  </div>
}
const Noted = ({ text: c }: { text?: Loaded['comments'][number] }) => { const { date } = useApp(); return c ? <><h2>{c.by}</h2><p>{c.text}</p><small>{date(c.at)}</small></> : null }

function Palette({ cat, armed, onArm }: { cat: Catalog; armed: Product | null; onArm(p: Product): void }) {
  const { t, tx, money, has } = useApp()
  const [system, setSystem] = useState<SystemKind>('video')
  const [q, setQ] = useState('')
  const usable = cat.products.filter(p => p.active && p.kind !== 'accessory' && p.kind !== 'drive')
  const list = usable.filter(p => (q ? `${p.name.ar} ${p.name.en} ${p.sku}`.toLowerCase().includes(q.toLowerCase()) : p.system === system))
  return <><h2>{t('ضيف جهاز', 'Add a device')}</h2><input type="search" aria-label={t('دوّر بالكتالوج', 'Search the catalog')} placeholder={t('دوّر بالاسم أو الموديل', 'Search name or model')} value={q} onChange={e => setQ(e.target.value)} />
    {!q && <div className="chips small">{SYSTEMS.filter(s => usable.some(p => p.system === s)).map(s => <button key={s} type="button" aria-pressed={s === system} onClick={() => setSystem(s)}>{tx(SYSTEM[s].name)}</button>)}</div>}
    <ul className="palette">{list.map(p => <li key={p.id}><button type="button" aria-pressed={armed?.id === p.id} onClick={() => onArm(p)}><GlyphIcon glyph={p.glyph} system={p.system} /><span><b>{tx(p.name)}</b><small>{p.sku}{has('sales') && p.price > 0 && ` · ${money(p.price)}`}</small></span></button></li>)}</ul></>
}

function DevicePanel({ d, floor, cat, set, onRemove, onCopy }: { d: Device; floor: Floor; cat: Catalog; set(p: Partial<Device>): void; onRemove(): void; onCopy(): void }) {
  const { t, tx, settings } = useApp()
  const p = cat.products.find(x => x.id === d.productId)
  const c = p?.cover, { levels } = cat.setup
  const got = c?.px && d.goal ? density(c.px, d.fov, d.goal.distance) : 0
  const reached = levelAt(got, levels)
  const zones = c?.px ? LEVELS.toReversed().map(l => ({ l, m: Math.min(c.range, density(c.px, d.fov, 1000) / levels[l] * 1000) / 1000 })) : []
  const cables = floor.cables.filter(x => x.from === d.id || x.to === d.id).length
  return <><div className="row between"><h2>{p && <GlyphIcon glyph={p.glyph} system={p.system} />} {d.label}</h2><div className="row"><Button small onClick={onCopy}>{t('نسخ', 'Copy')}</Button><Button small kind="danger" onClick={onRemove}>{t('حذف', 'Delete')}</Button></div></div>
    <ProductPick cat={cat} label={t('الجهاز', 'Device')} value={d.productId} only={x => x.kind !== 'accessory' && x.kind !== 'drive'} onChange={x => set({ productId: x.id, fov: x.cover ? Math.min(x.cover.fovMax, Math.max(x.cover.fovMin, d.fov || x.cover.fovMax)) : 0, goal: x.cover?.px ? d.goal : null, accessories: Object.fromEntries(x.accessories.filter(a => a.standard).map(a => [a.productId, 1])) })} />
    <div className="grid2"><TextField label={t('الرمز', 'Label')} value={d.label} maxLength={20} onChange={label => set({ label })} /><LengthField label={t('ارتفاع التركيب', 'Mounting height')} unit={settings?.unit} value={d.height} onChange={n => set({ height: Math.min(1_000_000, Math.max(0, n)) })} /></div>
    {c && d.fov < 360 && <><Slide label={t('الاتجاه', 'Direction')} value={d.angle} min={0} max={359} unit="°" onChange={angle => set({ angle })} />{c.fovMin < c.fovMax && <Slide label={t('زاوية العدسة', 'Lens angle')} value={d.fov} min={c.fovMin} max={c.fovMax} unit="°" onChange={fov => set({ fov })} />}</>}
    {c?.px ? <><h3>{t('لوين بتوصل الصورة', 'How far the picture reaches')}</h3><ul className="reach">{zones.map(z => <li key={z.l}><i className={z.l} /><span>{tx(LEVEL_TEXT[z.l])}</span><b dir="ltr">{z.m.toFixed(1)} m</b></li>)}</ul>
      <Pick label={t('شو لازم تعمل هالكاميرا؟', 'What must this camera do?')} value={d.goal?.level ?? 'none'} onChange={v => set({ goal: v === 'none' ? null : { level: v as Level, distance: d.goal?.distance ?? 5000 } })} items={[{ id: 'none', label: t('نظرة عامة', 'General view') }, ...LEVELS.map(l => ({ id: l, label: tx(LEVEL_TEXT[l]) }))]} />
      {d.goal && <><LengthField label={t('على بعد', 'At a distance of')} unit={settings?.unit} value={d.goal.distance} onChange={distance => set({ goal: { ...d.goal!, distance: Math.min(1_000_000, Math.max(100, distance)) } })} />
        <p className={got >= levels[d.goal.level] ? 'okay' : 'problem'}>{got >= levels[d.goal.level] ? t('تمام، بتكفي.', 'Good, that is enough.') : reached ? t(`ما بتكفي، على هالبعد بس ${LEVEL_TEXT[reached].ar}.`, `Not enough. At this distance it can only: ${LEVEL_TEXT[reached].en.toLowerCase()}.`) : t('ما بتكفي على هالبعد.', 'Not enough at this distance.')} <span dir="ltr">{Math.round(got)} / {levels[d.goal.level]} px/m</span></p></>}</> : null}
    <AccessoryFields cat={cat} product={p} value={d.accessories} onChange={accessories => set({ accessories })} />
    <Check label={t('موجود عند الزبون من قبل (بلا سعر)', 'Already on site (not priced)')} value={d.existing} onChange={existing => set({ existing, optional: existing ? false : d.optional })} />
    {!d.existing && <Check label={t('اختياري، الزبون بيقرر', 'Optional, the customer decides')} value={d.optional} onChange={optional => set({ optional })} />}
    <TextField label={t('ملاحظة للفريق', 'Note for the team')} value={d.note} maxLength={500} onChange={note => set({ note })} />
    {!isNode(p) && !cables && <p className="muted">{t('لسا بلا كابل.', 'No cable yet.')}</p>}</>
}
function Slide({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit: string; onChange(n: number): void }) {
  return <Field label={label}>{id => <div className="slide"><input id={id} type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} /><NumberBox aria-label={label} value={value} onChange={n => n !== null && n >= min && n <= max && onChange(n)} /><span>{unit}</span></div>}</Field>
}
type SetFloor = (g: (f: Floor) => Floor, step?: Step) => void
function CablePanel({ floor, id, cat, setFloor, onRemove }: { floor: Floor; id: string; cat: Catalog; setFloor: SetFloor; onRemove(): void }) {
  const { t, tx } = useApp()
  const c = floor.cables.find(x => x.id === id)
  if (!c) return null
  const set = (p: Partial<typeof c>) => setFloor(f => ({ ...f, cables: f.cables.map(x => (x.id === id ? { ...x, ...p } : x)) }), 'merge')
  const name = (end: string | null) => floor.devices.find(d => d.id === end)?.label ?? t('طرف حر', 'loose end')
  const type = cat.cables.find(x => x.id === c.cableId), length = cableLength(floor, c, cat.setup.slackPct)
  return <><div className="row between"><h2 dir="ltr">{name(c.from)} – {name(c.to)}</h2><Button small kind="danger" onClick={onRemove}>{t('حذف', 'Delete')}</Button></div>
    <Pick label={t('نوع الكابل', 'Cable type')} value={c.cableId} onChange={cableId => set({ cableId })} items={cat.cables.map(x => ({ id: x.id, label: tx(x.name) }))} />
    <LengthField label={t('طول زيادة', 'Extra length')} hint={t('طلعة لطابق تاني أو لفة ما بتبين بالرسم', 'A riser to another floor, or a detour the plan does not show')} unit="m" value={c.extra} onChange={n => set({ extra: Math.min(1_000_000, Math.max(0, n)) })} />
    <p className={type?.maxLength && length > type.maxLength ? 'problem' : 'okay'}>{t('الطول المطلوب', 'Length to order')} <b dir="ltr">{(length / 1000).toFixed(1)} m</b></p><small>{t(`مع النزلات و${cat.setup.slackPct}% احتياط`, `Including drops and ${cat.setup.slackPct}% slack`)}</small></>
}
function RoomPanel({ floor, id, setFloor, onRemove }: { floor: Floor; id: string; setFloor: SetFloor; onRemove(): void }) {
  const { t } = useApp()
  const r = floor.rooms.find(x => x.id === id)
  if (!r) return null
  const set = (p: Partial<Room>) => setFloor(f => ({ ...f, rooms: f.rooms.map(x => (x.id === id ? { ...x, ...p } : x)) }), 'merge')
  return <><div className="row between"><h2>{r.name}</h2><Button small kind="danger" onClick={onRemove}>{t('حذف', 'Delete')}</Button></div><TextField label={t('الاسم', 'Name')} value={r.name} maxLength={100} onChange={name => set({ name })} /><Check label={t('منطقة خارجية', 'Outdoors')} value={r.outdoor} onChange={outdoor => set({ outdoor })} />
    <p>{t('المساحة', 'Area')} <b dir="ltr">{((r.w * r.h) / 1e6).toFixed(1)} m²</b></p><small>{t('حذف الغرفة بيشيل الاسم بس، والجدران بتضل.', 'Deleting an area removes its name and keeps the walls.')}</small></>
}
function WallPanel({ floor, id, setFloor, onRemove }: { floor: Floor; id: string; setFloor: SetFloor; onRemove(): void }) {
  const { t } = useApp()
  const w = floor.walls.find(x => x.id === id)
  if (!w) return null
  return <><div className="row between"><h2>{{ wall: t('جدار', 'Wall'), door: t('باب', 'Door'), window: t('شباك', 'Window') }[w.kind]}</h2><Button small kind="danger" onClick={onRemove}>{t('حذف', 'Delete')}</Button></div><p>{t('الطول', 'Length')} <b dir="ltr">{(Math.hypot(w.x2 - w.x1, w.y2 - w.y1) / 1000).toFixed(2)} m</b></p>
    <Pick label={t('النوع', 'Type')} value={w.kind} onChange={kind => setFloor(f => ({ ...f, walls: f.walls.map(x => (x.id === id ? { ...x, kind } : x)) }))} items={[{ id: 'wall', label: t('جدار بيحجب الرؤية', 'Wall, blocks the view') }, { id: 'door', label: t('باب', 'Door') }, { id: 'window', label: t('شباك أو زجاج', 'Window or glass') }]} /></>
}
