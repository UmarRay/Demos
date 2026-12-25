import type { LineStatus, Money, Text } from '@sys/core'
import { priceLine } from './engine'
import type { Catalog, Product } from './catalog'
import type { LineInput } from './input'
import { cableLength, density, isNode } from './plan'
import type { Design, Device } from './survey'

const T = (ar: string, en: string): Text => ({ ar, en })
export interface BuiltLine { id: string; room: string; qty: number; status: LineStatus; note: string; input: LineInput }

/** A short id that is the same whenever the same thing is on the same floor, so saved prices stay with their line. */
function keyOf(s: string) {
  let a = 0x811c9dc5, b = 0x1b873593
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 0x01000193) >>> 0; b = Math.imul(b ^ s.charCodeAt(i), 0x85ebca6b) >>> 0; b = (b ^ (b >>> 13)) >>> 0 }
  return `sv${a.toString(36)}${b.toString(36)}`
}
export const isBuilt = (lineId: string) => /^sv[0-9a-z]{4,}$/.test(lineId)
const sorted = (a: Record<string, number>) => Object.fromEntries(Object.entries(a).filter(([, n]) => n > 0).sort(([x], [y]) => x.localeCompare(y)))

/** Shares the cameras of a survey between its recorders, filling the first one before the next. */
export function shareCameras(design: Design, cat: Catalog) {
  const find = (d: Device) => cat.products.find(p => p.id === d.productId)
  const all = design.floors.flatMap(f => f.devices)
  const cameras = all.map(find).filter(p => p?.cover?.px).map(p => p!.cover!.mbps)
  const recorders = all.flatMap(d => { const p = find(d); return p?.recorder ? [{ device: d, product: p as Product }] : [] })
  let next = 0
  return recorders.map((r, i) => {
    const take = i === recorders.length - 1 ? cameras.length - next : Math.min(r.product.recorder!.channels, cameras.length - next)
    const mine = cameras.slice(next, (next += take))
    return { ...r, cameras: mine.length, mbps: Math.round(mine.reduce((n, x) => n + x, 0) * 10) / 10 }
  })
}

/** Turns the plan into quote lines: equal devices on a floor become one line, and cable is summed by type. */
export function surveyLines(design: Design, cat: Catalog): BuiltLine[] {
  const out = new Map<string, BuiltLine>()
  const recorders = new Map(shareCameras(design, cat).map(r => [r.device.id, r]))
  for (const f of design.floors) {
    for (const d of f.devices) {
      if (d.existing) continue
      const status: LineStatus = d.optional ? 'optional' : 'included'
      const accessories = sorted(d.accessories)
      const rec = recorders.get(d.id)
      if (rec) {
        const id = keyOf(`${f.id} ${d.id}`)
        out.set(id, { id, room: f.name, qty: 1, status, note: d.label, input: { type: 'recorder', productId: d.productId, accessories, days: design.days, hours: design.hours, cameras: rec.cameras, mbps: rec.mbps, driveId: '' } })
        continue
      }
      const id = keyOf(JSON.stringify([f.id, d.productId, accessories, status]))
      const line = out.get(id)
      if (line) { line.qty++; line.note += `, ${d.label}` } else out.set(id, { id, room: f.name, qty: 1, status, note: d.label, input: { type: 'device', productId: d.productId, accessories } })
    }
    for (const type of cat.cables) {
      const runs = f.cables.filter(c => c.cableId === type.id)
      const length = runs.reduce((n, c) => n + cableLength(f, c, cat.setup.slackPct), 0)
      if (!length) continue
      const id = keyOf(`${f.id} cable ${type.id}`)
      out.set(id, { id, room: f.name, qty: 1, status: 'included', note: '', input: { type: 'cable', cableId: type.id, length, runs: runs.length } })
    }
  }
  for (const l of out.values()) l.note = l.note.slice(0, 1000)
  return [...out.values()]
}

export interface Budget { total: Money; low: Money; high: Money; optional: Money; hours: number; equipment: Money; labour: Money; cable: Money; cost: Money }
/** Three figures are as exact as an estimate can be. */
const rounded = (n: number) => { const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 2); return Math.round(n / step) * step }
/** The budget of a plan before anyone makes a quote. Tax and discounts come later, on the quote. */
export function budget(design: Design, cat: Catalog): Budget {
  const b: Budget = { total: 0, low: 0, high: 0, optional: 0, hours: 0, equipment: 0, labour: 0, cable: 0, cost: 0 }
  for (const l of surveyLines(design, cat)) {
    const c = priceLine(cat, l.input)
    if (l.status === 'optional') { b.optional += c.unitPrice * l.qty; continue }
    b.total += c.unitPrice * l.qty; b.cost += c.unitCost * l.qty
    for (const r of c.breakdown) {
      if (r.unit === 'h') { b.labour += r.amount * l.qty; b.hours += r.qty * l.qty } else if (l.input.type === 'cable') b.cable += r.amount; else b.equipment += r.amount * l.qty
    }
  }
  b.hours = Math.round(b.hours * 10) / 10
  b.low = rounded((b.total * cat.setup.lowPct) / 100); b.high = rounded((b.total * cat.setup.highPct) / 100)
  return b
}

export interface Finding { tone: 'bad' | 'warn'; text: Text; floorId?: string; deviceId?: string }
const LEVEL_NAME = { detect: T('كشف حركة', 'detecting movement'), observe: T('متابعة', 'following what happens'), recognise: T('تمييز شخص معروف', 'recognising a known person'), identify: T('تحديد هوية', 'identifying a stranger') }
/** Everything on the plan that would not work, or was probably forgotten. */
export function review(design: Design, cat: Catalog): Finding[] {
  const out: Finding[] = []
  const say = (tone: Finding['tone'], ar: string, en: string, floorId?: string, deviceId?: string) => out.push({ tone, text: T(ar, en), floorId, deviceId })
  const find = (id: string) => cat.products.find(p => p.id === id)
  const { slackPct, levels } = cat.setup
  const cameras = design.floors.flatMap(f => f.devices).filter(d => find(d.productId)?.cover?.px)
  const recorders = shareCameras(design, cat)
  if (cameras.length && !recorders.length) say('bad', `في ${cameras.length} كاميرا وما في جهاز تسجيل`, `There are ${cameras.length} cameras and no recorder`)
  for (const r of recorders) for (const p of priceLine(cat, { type: 'recorder', productId: r.product.id, accessories: {}, days: design.days, hours: design.hours, cameras: r.cameras, mbps: r.mbps, driveId: '' }).problems) {
    out.push({ tone: 'bad', text: T(`${r.device.label}: ${p.ar}`, `${r.device.label}: ${p.en}`), floorId: design.floors.find(f => f.devices.includes(r.device))?.id, deviceId: r.device.id })
  }
  for (const f of design.floors) {
    const loose: Device[] = []
    for (const d of f.devices) {
      const p = find(d.productId)
      if (!p) { say('bad', `${d.label}: المنتج محذوف من الكتالوج`, `${d.label}: the product was removed from the catalog`, f.id, d.id); continue }
      if (!p.active && !d.existing) say('bad', `${d.label}: المنتج موقوف من الكتالوج`, `${d.label}: the product is switched off in the catalog`, f.id, d.id)
      const wires = f.cables.filter(c => c.from === d.id || c.to === d.id)
      if (!isNode(p) && !wires.length && !d.existing) loose.push(d)
      // A yard may be drawn around the building, so a device in a room inside it is still indoors.
      const around = f.rooms.filter(r => d.x > r.x && d.x < r.x + r.w && d.y > r.y && d.y < r.y + r.h)
      if (!p.outdoor && around.length && around.every(r => r.outdoor)) say('warn', `${d.label}: جهاز داخلي ومكانه برّا`, `${d.label}: an indoor device placed outdoors`, f.id, d.id)
      if (p.cover?.px && d.goal) {
        const got = density(p.cover.px, d.fov, d.goal.distance), need = levels[d.goal.level], m = Math.round(d.goal.distance / 100) / 10
        if (got < need) say('bad', `${d.label}: على بعد ${m} م بتعطي ${Math.round(got)} بكسل/م، و${LEVEL_NAME[d.goal.level].ar} بدو ${need}`, `${d.label}: gives ${Math.round(got)} px/m at ${m} m, and ${LEVEL_NAME[d.goal.level].en} needs ${need}`, f.id, d.id)
        if (d.goal.distance > p.cover.range) say('warn', `${d.label}: الهدف أبعد من مدى الجهاز`, `${d.label}: the target is beyond the device's range`, f.id, d.id)
      }
      if (p.poe) {
        const fed = wires.map(c => f.devices.find(x => x.id === (c.from === d.id ? c.to : c.from))).filter(x => x && !isNode(find(x.productId)) && (find(x.productId)?.watts ?? 0) > 0)
        const watts = fed.reduce((n, x) => n + (find(x!.productId)?.watts ?? 0), 0)
        if (fed.length > p.poe.ports) say('bad', `${d.label}: ${fed.length} جهاز على ${p.poe.ports} منفذ`, `${d.label}: ${fed.length} devices on ${p.poe.ports} ports`, f.id, d.id)
        if (watts > p.poe.watts) say('bad', `${d.label}: الأجهزة بتسحب ${Math.round(watts)} واط والمتوفر ${p.poe.watts}`, `${d.label}: devices draw ${Math.round(watts)} W and it supplies ${p.poe.watts}`, f.id, d.id)
      }
    }
    if (loose.length) say('warn', `${f.name}: بلا كابل: ${loose.map(d => d.label).join('، ')}`, `${f.name}: no cable yet: ${loose.map(d => d.label).join(', ')}`, f.id, loose[0].id)
    for (const c of f.cables) {
      const type = cat.cables.find(x => x.id === c.cableId), length = cableLength(f, c, slackPct)
      const name = [c.from, c.to].map(id => f.devices.find(d => d.id === id)?.label ?? '?').join(' → ')
      if (!type) say('bad', `الكابل ${name}: النوع محذوف`, `Cable ${name}: its type was removed`, f.id, c.from ?? undefined)
      else if (type.maxLength && length > type.maxLength) say('bad', `الكابل ${name}: طوله ${Math.ceil(length / 1000)} م والحد ${type.maxLength / 1000} م`, `Cable ${name}: ${Math.ceil(length / 1000)} m, and the limit is ${type.maxLength / 1000} m`, f.id, c.from ?? undefined)
      if (!c.from || !c.to) say('warn', `الكابل ${name}: طرف مو موصول`, `Cable ${name}: one end is not connected`, f.id, c.from ?? c.to ?? undefined)
    }
  }
  return out.sort((a, b) => a.tone.localeCompare(b.tone))
}
