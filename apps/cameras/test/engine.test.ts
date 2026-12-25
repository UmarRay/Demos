import { MemoryStore, randomId } from '@sys/core'
import { describe, expect, it } from 'vitest'
import { budget, isBuilt, review, surveyLines } from '../src/system/build'
import { publicCatalog, readCatalog } from '../src/system/catalog'
import { pickDrives, priceLine, storageTb } from '../src/system/engine'
import { autoCable, blindSpots, cableLength, density, inside, newDevice, nextLabel, reach, sight } from '../src/system/plan'
import { seedDemo } from '../src/system/seed'
import { TEMPLATES, suggest } from '../src/system/templates'
import type { Floor } from '../src/system/survey'

const store = new MemoryStore()
seedDemo(store, new Date(2026, 11, 23, 9))
const cat = readCatalog(store, 'demo')
const product = (id: string) => cat.products.find(p => p.id === id)!
const floor = (patch: Partial<Floor> = {}): Floor => ({ id: 'f', name: 'F', w: 20_000, h: 20_000, ceiling: 3000, imageId: '', walls: [], rooms: [], devices: [], cables: [], ...patch })
const put = (f: Floor, id: string, x: number, y: number, patch = {}) => { const d = { ...newDevice({ floors: [f] }, product(id), { x, y }, randomId()), ...patch }; f.devices.push(d); return d }
const design = (...floors: Floor[]) => ({ floors, days: 30, hours: 24 })

describe('what a camera sees', () => {
  it('spreads pixels over the width of the view', () => {
    expect(density(2560, 90, 10_000)).toBeCloseTo(128) // 2 × 10 m × tan 45° = 20 m wide
    expect(density(4000, 360, 5000)).toBeCloseTo(4000 / (5 * 2 * Math.PI))
    expect(density(2560, 90, reach(2560, 90, 250))).toBeCloseTo(250)
    expect(density(0, 90, 1000)).toBe(0)
  })
  const wall = { id: 'w', kind: 'wall' as const, x1: 5000, y1: 0, x2: 5000, y2: 10_000 }
  const eye = { x: 1000, y: 5000, angle: 0, fov: 90 }
  it('stops at walls and goes through doors', () => {
    expect(inside({ x: 4000, y: 5000 }, sight({ walls: [wall] }, eye, 15_000))).toBe(true)
    expect(inside({ x: 7000, y: 5000 }, sight({ walls: [wall] }, eye, 15_000))).toBe(false)
    const door = { id: 'd', kind: 'door' as const, x1: 5000, y1: 4500, x2: 5000, y2: 5500 }
    expect(inside({ x: 7000, y: 5000 }, sight({ walls: [wall, door] }, eye, 15_000))).toBe(true)
    expect(inside({ x: 7000, y: 7500 }, sight({ walls: [wall, door] }, eye, 15_000))).toBe(false)
  })
  it('is not blinded by the wall it hangs on, and does not see behind itself', () => {
    const seen = sight({ walls: [wall] }, { ...eye, x: 5050 }, 8000)
    expect(inside({ x: 9000, y: 5000 }, seen)).toBe(true)
    expect(inside({ x: 3000, y: 5000 }, seen)).toBe(false)
  })
  it('measures blind spots inside the named areas only', () => {
    const f = floor({ rooms: [{ id: 'r', name: '', x: 0, y: 0, w: 5000, h: 5000, outdoor: false }] })
    expect(blindSpots(f, cat).seenPct).toBe(0)
    put(f, 'f12', 2500, 2500)
    expect(blindSpots(f, cat).seenPct).toBe(100)
  })
})

describe('recording', () => {
  it('sizes storage from bitrate, hours and days, with a tenth spare', () => {
    // 8 cameras at 4 Mbps: 32 Mbps = 345.6 GB a day.
    expect(storageTb(32, 24, 30)).toBeCloseTo((345.6 * 30) / 1000 / 0.9)
  })
  it('picks the cheapest disks that fit the bays', () => {
    expect(pickDrives(cat, 7, 2)).toMatchObject({ qty: 1, drive: { id: 'hdd8' } })
    expect(pickDrives(cat, 20, 2)).toMatchObject({ qty: 2, drive: { id: 'hdd12' } })
    expect(pickDrives(cat, 30, 2)).toBeUndefined()
  })
  it('refuses more cameras or traffic than the recorder takes', () => {
    const at = (cameras: number, mbps: number) => priceLine(cat, { type: 'recorder', productId: 'nvr8', accessories: {}, days: 7, hours: 24, cameras, mbps, driveId: '' }).problems.length
    expect([at(8, 32), at(9, 36), at(8, 90)]).toEqual([0, 1, 1])
  })
})

describe('prices', () => {
  it('adds equipment, accessories and hours at the labour rate', () => {
    const c = priceLine(cat, { type: 'device', productId: 'b4', accessories: { jbox: 1 } })
    expect(c.unitPrice).toBe(9500 + 1400 + 1.3 * 4000)
    expect(c.unitCost).toBe(5800 + 600 + 1.3 * 2000)
    expect(c.materials.map(m => m.label.en)).toEqual(['Outdoor camera, 4 MP (NV-B4)', 'Junction box (AC-JB1)'])
  })
  it('prices a set as its parts', () => {
    const c = priceLine(cat, { type: 'device', productId: 'doorkit', accessories: {} })
    expect(c.unitPrice).toBe(13_000 + 9500 + 2200 + 1800 + Math.round((0.5 + 0.8 + 1.2 + 0.4 + 0.4) * 4000))
  })
  it('reports removed products and accessories that do not fit', () => {
    expect(priceLine(cat, { type: 'device', productId: 'nothing', accessories: {} }).problems).toHaveLength(1)
    expect(priceLine(cat, { type: 'device', productId: 'd4', accessories: { ups: 1 } }).problems).toHaveLength(1)
  })
  it('bills cable by whole metres', () => expect(priceLine(cat, { type: 'cable', cableId: 'cat6', length: 100_200, runs: 3 }).breakdown[0]).toMatchObject({ qty: 101, amount: 101 * 110 }))
})

describe('from plan to lines', () => {
  it('measures cable with drops, extra and slack', () => {
    const f = floor()
    const a = put(f, 'b4', 0, 0, { height: 2500 }), b = put(f, 'nvr8', 3000, 4000, { height: 1000 })
    const c = { id: 'c', cableId: 'cat6', from: a.id, to: b.id, points: [], extra: 1000 }
    expect(cableLength(f, c, 0)).toBe(5000 + 500 + 2000 + 1000)
    expect(cableLength(f, c, 10)).toBe(9350)
  })
  it('groups equal devices, keeps optional ones apart and skips existing ones', () => {
    const f = floor()
    put(f, 'd4', 1, 1); put(f, 'd4', 2, 2); put(f, 'd4', 3, 3, { optional: true }); put(f, 'd4', 4, 4, { existing: true }); put(f, 'nvr8', 5, 5)
    const lines = surveyLines(design(f), cat)
    expect(lines.map(l => [l.qty, l.status])).toEqual([[2, 'included'], [1, 'optional'], [1, 'included']])
    // The recorder still has to hold the existing camera.
    expect(lines[2].input).toMatchObject({ type: 'recorder', cameras: 4, mbps: 16 })
    expect(lines.every(l => isBuilt(l.id))).toBe(true)
    expect(surveyLines(design(f), cat).map(l => l.id)).toEqual(lines.map(l => l.id))
    expect(new Set(lines.map(l => l.id)).size).toBe(3)
    const b = budget(design(f), cat)
    expect(b.total).toBe(b.equipment + b.labour + b.cable)
    // The range is rounded to three figures.
    expect(Math.abs(b.low - b.total * 0.9)).toBeLessThanOrEqual(b.total * 0.005)
    expect(b.optional).toBeGreaterThan(0)
  })
  it('cables every loose device to the closest node once', () => {
    const f = floor()
    put(f, 'nvr8', 0, 0); const near = put(f, 'sw8', 10_000, 10_000); put(f, 'd4', 9000, 9000)
    f.cables = autoCable(f, cat, randomId)
    expect(f.cables).toHaveLength(1)
    expect(f.cables[0].to).toBe(near.id)
    expect(autoCable(f, cat, randomId)).toHaveLength(0)
  })
  it('numbers labels per system across floors', () => {
    const f = floor(); put(f, 'd4', 0, 0)
    expect(nextLabel({ floors: [f, floor()] }, product('b4'))).toBe('C2')
    expect(nextLabel({ floors: [f] }, product('motion'))).toBe('S1')
  })
})

describe('the review', () => {
  const texts = (f: Floor) => review(design(f), cat).map(x => x.text.en).join('\n')
  it('finds missing recorders, loose devices and weak pictures', () => {
    const f = floor(); put(f, 'd4', 1, 1, { goal: { level: 'identify', distance: 15_000 } })
    expect(texts(f)).toMatch(/no recorder/); expect(texts(f)).toMatch(/no cable yet: C1/); expect(texts(f)).toMatch(/identifying a stranger needs 250/)
  })
  it('finds long cables, full switches and indoor devices outdoors', () => {
    const f = floor({ w: 200_000, rooms: [{ id: 'y', name: '', x: 0, y: 0, w: 5000, h: 5000, outdoor: true }] })
    const sw = put(f, 'sw8', 150_000, 0)
    for (let i = 0; i < 9; i++) { const d = put(f, 'd4', 1000, 1000); f.cables.push({ id: randomId(), cableId: 'cat6', from: d.id, to: sw.id, points: [], extra: 0 }) }
    expect(texts(f)).toMatch(/the limit is 90 m/); expect(texts(f)).toMatch(/9 devices on 8 ports/); expect(texts(f)).toMatch(/indoor device placed outdoors/)
  })
  it.each(TEMPLATES.map(t => t.id))('has no complaint about the suggested %s', id => {
    for (const k of [0.8, 1, 1.3]) for (const want of [{ cameras: true, doors: true, alarm: true }, { cameras: true, doors: false, alarm: false }]) {
      const d = suggest(id, k, publicCatalog(cat, true), want, 'en', randomId)
      expect(review(d, cat).map(x => x.text.en)).toEqual([])
      expect(blindSpots(d.floors[0], cat).seenPct).toBeGreaterThan(40)
    }
  })
})
