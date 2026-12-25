import type { Text } from '@sys/core'
import type { Catalog, Product } from './catalog'
import { autoCable, newDevice } from './plan'
import type { Design, Device, Floor, Level, Wall } from './survey'

const T = (ar: string, en: string): Text => ({ ar, en })
type Use = 'outdoor' | 'indoor' | 'recorder' | 'door' | 'motion'
interface Template {
  id: string; name: Text; w: number; h: number
  /** Metres: name, x, y, width, height, outdoors. */
  rooms: [Text, number, number, number, number, boolean?][]
  doors: [number, number, number, number, 'window'?][]
  spots: [Use, number, number, number, [Level, number]?][]
}
/** Four plain buildings to start from. Sizes are in metres and scale together. */
export const TEMPLATES: Template[] = [
  {
    id: 'house', name: T('بيت', 'House'), w: 22, h: 16,
    rooms: [[T('الحوش', 'Yard'), 0.5, 0.5, 21, 15, true], [T('الصالون', 'Living room'), 4, 3, 8, 6], [T('المطبخ', 'Kitchen'), 12, 3, 5, 4], [T('الممر', 'Hall'), 12, 7, 5, 2], [T('غرفة نوم', 'Bedroom'), 4, 9, 6, 4], [T('غرفة نوم', 'Bedroom'), 10, 9, 7, 4]],
    doors: [[7, 3, 8.2, 3], [12, 7.5, 12, 8.4], [13, 7, 14, 7], [6, 9, 7, 9], [14, 9, 15, 9], [5, 13, 7, 13, 'window'], [12.500, 13, 14.500, 13, 'window'], [17, 4, 17, 6, 'window']],
    spots: [['outdoor', 3.9, 2.9, 115], ['outdoor', 17.1, 2.9, 205, ['recognise', 5]], ['outdoor', 17.1, 13.1, 295], ['outdoor', 3.9, 13.1, 25], ['indoor', 11.7, 3.4, 145, ['recognise', 6]], ['recorder', 16.400, 7.500, 0], ['motion', 4.4, 8.600, 315], ['door', 7.600, 3.300, 90]],
  },
  {
    id: 'shop', name: T('محل', 'Shop'), w: 18, h: 13,
    rooms: [[T('الرصيف', 'Pavement'), 0.5, 10, 17, 2.5, true], [T('صالة البيع', 'Shop floor'), 2, 2, 10, 8], [T('المخزن', 'Stock room'), 12, 2, 4, 5], [T('المكتب', 'Office'), 12, 7, 4, 3]],
    doors: [[6, 10, 7.800, 10], [2.8, 10, 5.4, 10, 'window'], [8.600, 10, 11.2, 10, 'window'], [12, 4, 12, 5], [12, 8, 12, 9]],
    spots: [['outdoor', 7, 10.1, 90, ['recognise', 3]], ['indoor', 2.3, 2.3, 45, ['observe', 8]], ['indoor', 11.7, 2.3, 135, ['observe', 8]], ['indoor', 6.9, 8.900, 270, ['recognise', 5]], ['indoor', 15.7, 2.3, 135], ['recorder', 15.4, 9.2, 0], ['motion', 2.4, 9.600, 315], ['door', 12.300, 8.500, 0]],
  },
  {
    id: 'office', name: T('مكتب', 'Office'), w: 26, h: 16,
    rooms: [[T('الاستقبال', 'Reception'), 2, 6, 6, 5], [T('الممر', 'Corridor'), 8, 7.5, 16, 2], [T('اجتماعات', 'Meeting room'), 8, 2, 6, 5.5], [T('مكتب مفتوح', 'Open office'), 14, 2, 10, 5.5], [T('المدير', 'Manager'), 8, 9.5, 5, 4.5], [T('الأرشيف', 'Archive'), 13, 9.5, 5, 4.5], [T('غرفة الشبكة', 'Network room'), 18, 9.5, 6, 4.5]],
    doors: [[2, 8, 2, 9.4], [8, 8, 8, 9], [10, 7.5, 11, 7.5], [17, 7.5, 18.2, 7.5], [10, 9.5, 11, 9.5], [15, 9.5, 16, 9.5], [20, 9.5, 21, 9.5], [16, 2, 22, 2, 'window'], [9, 2, 13, 2, 'window']],
    spots: [['outdoor', 1.900, 8.7, 180, ['recognise', 3]], ['indoor', 7.7, 6.3, 135, ['recognise', 5]], ['indoor', 23.7, 8.5, 180, ['observe', 12]], ['indoor', 14.3, 2.3, 45, ['observe', 8]], ['indoor', 18.3, 13.7, 315], ['recorder', 23.2, 13, 0], ['door', 2.300, 8.7, 0], ['door', 20.500, 9.800, 90], ['motion', 13.300, 13.600, 315]],
  },
  {
    id: 'warehouse', name: T('مستودع', 'Warehouse'), w: 46, h: 30,
    rooms: [[T('ساحة التحميل', 'Loading yard'), 1, 20, 44, 9, true], [T('المستودع', 'Storage hall'), 3, 3, 32, 17], [T('المكتب', 'Office'), 35, 3, 8, 7], [T('التغليف', 'Packing'), 35, 10, 8, 10]],
    doors: [[8, 20, 12, 20], [18, 20, 22, 20], [35, 6, 35, 7.2], [35, 14, 35, 17], [38, 20, 41, 20]],
    spots: [['outdoor', 2.9, 20.1, 45, ['observe', 12]], ['outdoor', 24, 20.1, 90, ['recognise', 6]], ['outdoor', 43.1, 20.1, 135, ['observe', 12]], ['indoor', 3.4, 3.4, 45, ['detect', 20]], ['indoor', 34.6, 3.4, 135, ['detect', 20]], ['indoor', 3.4, 19.6, 315, ['detect', 20]], ['indoor', 34.600, 19.600, 225, ['detect', 20]], ['indoor', 42.600, 10.400, 135], ['recorder', 42, 4, 0], ['door', 35.300, 6.600, 0], ['motion', 42.600, 9.600, 225]],
  },
]

/** Draws a template at a scale, without devices. */
export function drawTemplate(id: string, scale: number, lang: 'ar' | 'en', newId: () => string): Floor {
  const t = TEMPLATES.find(x => x.id === id)!
  const mm = (n: number) => Math.round(n * scale * 1000)
  const rooms = t.rooms.map(([name, x, y, w, h, outdoor = false]) => ({ id: newId(), name: name[lang], x: mm(x), y: mm(y), w: mm(w), h: mm(h), outdoor }))
  return {
    id: newId(), name: lang === 'ar' ? 'الأرضي' : 'Ground floor', w: mm(t.w), h: mm(t.h), ceiling: id === 'warehouse' ? 6000 : 3000, imageId: '', rooms,
    walls: [...rooms.filter(r => !r.outdoor).flatMap(r => boxWalls(r, newId)), ...t.doors.map(([x1, y1, x2, y2, kind = 'door']): Wall => ({ id: newId(), kind: kind as Wall['kind'], x1: mm(x1), y1: mm(y1), x2: mm(x2), y2: mm(y2) }))],
    devices: [], cables: [],
  }
}
export const boxWalls = (r: { x: number; y: number; w: number; h: number }, newId: () => string): Wall[] =>
  [[r.x, r.y, r.x + r.w, r.y], [r.x + r.w, r.y, r.x + r.w, r.y + r.h], [r.x + r.w, r.y + r.h, r.x, r.y + r.h], [r.x, r.y + r.h, r.x, r.y]].map(([x1, y1, x2, y2]) => ({ id: newId(), kind: 'wall', x1, y1, x2, y2 }))

/** A sensible first set of devices for a template, taken from whatever the company sells. */
export function suggest(id: string, scale: number, cat: Catalog, want: { cameras: boolean; doors: boolean; alarm: boolean }, lang: 'ar' | 'en', newId: () => string): Design {
  const t = TEMPLATES.find(x => x.id === id)!
  const floor = drawTemplate(id, scale, lang, newId)
  const sold = cat.products.filter(p => p.active && p.isPublic).sort((a, b) => a.price - b.price)
  const eyes = t.spots.filter(([use]) => use === 'outdoor' || use === 'indoor').length
  const camera = (outdoor: boolean) => sold.find(p => p.cover?.px && p.outdoor === outdoor) ?? sold.find(p => p.cover?.px && p.outdoor)
  const pick: Record<Use, Product | undefined> = {
    outdoor: want.cameras ? camera(true) : undefined, indoor: want.cameras ? camera(false) : undefined,
    recorder: want.cameras ? sold.find(p => p.recorder && p.recorder.channels >= eyes) : undefined,
    door: want.doors ? sold.find(p => p.kind === 'kit' && p.system === 'access') : undefined,
    motion: want.alarm ? sold.find(p => p.glyph === 'motion') : undefined,
  }
  const panels = [want.doors ? sold.find(p => p.kind === 'node' && p.system === 'access') : undefined, want.alarm ? sold.find(p => p.kind === 'node' && p.system === 'intrusion') : undefined].filter(p => !!p)
  const design: Design = { floors: [floor], days: 30, hours: 24 }
  const put = (p: Product, x: number, y: number, patch: Partial<Device> = {}) => floor.devices.push({ ...newDevice(design, p, { x: x * scale * 1000, y: y * scale * 1000 }, newId()), ...patch })
  for (const [use, x, y, angle, goal] of t.spots) {
    const p = pick[use]
    if (p) put(p, x, y, { angle, goal: p.cover?.px && goal ? { level: goal[0], distance: Math.min(p.cover.range, Math.round(goal[1] * scale * 1000)) } : null })
  }
  const [, rx, ry] = t.spots.find(([use]) => use === 'recorder')!
  panels.forEach((p, i) => put(p, rx - 0.9 * (i + 1), ry))
  floor.cables = autoCable(floor, cat, newId)
  return design
}
