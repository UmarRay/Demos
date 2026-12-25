import type { BreakdownRow, Calc, Money, SpecRow, Text } from '@sys/core'
import type { Catalog, Product } from './catalog'
import type { DeviceLine, LineInput, RecorderLine } from './input'

const T = (ar: string, en: string): Text => ({ ar, en })
const round = (n: number, digits = 1) => Number(n.toFixed(digits))
const times = (qty: number, rate: Money) => Math.round(qty * rate)

/** Disks lose some room to formatting, and a full recorder overwrites early, so a tenth is kept spare. */
export const storageTb = (mbps: number, hours: number, days: number) => (mbps * 3600 * hours * days) / 8 / 1e6 / 0.9
/** The cheapest number of equal disks that holds the recording and fits the recorder. */
export function pickDrives(cat: Catalog, tb: number, bays: number, driveId = '') {
  const fits = cat.products.filter(p => p.kind === 'drive' && p.tb > 0 && (driveId ? p.id === driveId : p.active))
    .map(drive => ({ drive, qty: Math.max(1, Math.ceil(tb / drive.tb - 1e-9)) })).filter(x => x.qty <= bays)
  return fits.sort((a, b) => a.qty * a.drive.price - b.qty * b.drive.price || a.qty - b.qty || a.drive.tb - b.drive.tb)[0]
}

interface Draft { calc: Calc; add(label: Text, qty: number, unit: string, rate: Money, amount: Money, cost: Money): void; spec(label: Text, value: string | Text, staff?: boolean): void; problem(ar: string, en: string): void }
function start(title: Text): Draft {
  const calc: Calc = { title, unitPrice: 0, unitCost: 0, breakdown: [], specs: [], materials: [], problems: [] }
  return {
    calc,
    add: (label, qty, unit, rate, amount, cost) => { calc.breakdown.push({ label, qty, unit, rate, amount, cost } satisfies BreakdownRow) },
    spec: (label, value, staff) => { const v = typeof value === 'string' ? T(value, value) : value; calc.specs.push({ label, value: v, ...(staff && { staff }) } satisfies SpecRow) },
    problem: (ar, en) => { calc.problems.push(T(ar, en)) },
  }
}
const total = (d: Draft): Calc => ({ ...d.calc, unitPrice: d.calc.breakdown.reduce((n, r) => n + r.amount, 0), unitCost: d.calc.breakdown.reduce((n, r) => n + r.cost, 0) })

/** Adds one product with its parts, and returns the hours to install it. */
function addProduct(d: Draft, cat: Catalog, p: Product, qty: number): number {
  if (p.kind === 'kit') return p.hours * qty + p.parts.reduce((n, x) => {
    const part = cat.products.find(y => y.id === x.productId)
    if (!part || part.kind === 'kit') { d.problem('في قطعة ناقصة من الطقم', 'A part of this set is missing'); return n }
    return n + addProduct(d, cat, part, x.qty * qty)
  }, 0)
  if (!p.active) d.problem(`${p.name.ar || p.name.en}: موقوف من الكتالوج`, `${p.name.en || p.name.ar}: switched off in the catalog`)
  d.add(p.name, qty, 'pc', p.price, p.price * qty, p.cost * qty)
  d.calc.materials.push({ supplierId: p.supplierId, label: p.sku ? T(`${p.name.ar} (${p.sku})`, `${p.name.en} (${p.sku})`) : p.name, qty, unit: 'pc' })
  return p.hours * qty
}
function addLabour(d: Draft, cat: Catalog, hours: number) {
  const h = round(hours, 2)
  if (h > 0) d.add(T('تركيب وضبط', 'Installation and setup'), h, 'h', cat.setup.hourPrice, times(h, cat.setup.hourPrice), times(h, cat.setup.hourCost))
}
function addAccessories(d: Draft, cat: Catalog, p: Product, accessories: Record<string, number>) {
  let hours = 0
  const names: Text[] = []
  for (const [id, qty] of Object.entries(accessories)) {
    if (!qty) continue
    const a = cat.products.find(x => x.id === id)
    if (!a || !p.accessories.some(x => x.productId === id)) { d.problem('في ملحق ما بيركب على هالجهاز', 'An accessory does not fit this device'); continue }
    hours += addProduct(d, cat, a, qty)
    names.push(qty > 1 ? T(`${a.name.ar} × ${qty}`, `${a.name.en} × ${qty}`) : a.name)
  }
  if (names.length) d.spec(T('الملحقات', 'Accessories'), T(names.map(n => n.ar).join('، '), names.map(n => n.en).join(', ')))
  return hours
}
const gone = (): Calc => { const d = start(T('منتج محذوف', 'Removed product')); d.problem('هالمنتج ما عاد موجود بالكتالوج', 'This product is no longer in the catalog'); return d.calc }
export const megapixels = (px: number) => round((px * px * 9) / 16 / 1e6, 0)

function priceDevice(cat: Catalog, i: DeviceLine): Calc {
  const p = cat.products.find(x => x.id === i.productId)
  if (!p) return gone()
  const d = start(p.name)
  if (p.recorder) d.problem('المسجّل بيتسعّر من بند التسجيل', 'Price a recorder with a recording line')
  const hours = addProduct(d, cat, p, 1)
  if (p.kind === 'kit') d.spec(T('الطقم فيه', 'The set includes'), T(p.parts.map(x => `${cat.products.find(y => y.id === x.productId)?.name.ar ?? ''} × ${x.qty}`).join('، '), p.parts.map(x => `${cat.products.find(y => y.id === x.productId)?.name.en ?? ''} × ${x.qty}`).join(', ')))
  if (p.cover?.px) d.spec(T('الدقة', 'Resolution'), T(`${megapixels(p.cover.px)} ميغابكسل`, `${megapixels(p.cover.px)} MP`))
  if (p.poe) d.spec(T('منافذ الطاقة', 'Powered ports'), T(`${p.poe.ports} منفذ، ${p.poe.watts} واط`, `${p.poe.ports} ports, ${p.poe.watts} W`))
  const extra = addAccessories(d, cat, p, i.accessories)
  if (p.warrantyMonths) d.spec(T('الكفالة', 'Warranty'), T(`كفالة ${p.warrantyMonths} شهر`, `${p.warrantyMonths}-month warranty`))
  if (p.outdoor) d.spec(T('الاستخدام', 'Use'), T('داخلي وخارجي', 'Indoor and outdoor'))
  addLabour(d, cat, hours + extra)
  return total(d)
}
function priceRecorder(cat: Catalog, i: RecorderLine): Calc {
  const p = cat.products.find(x => x.id === i.productId)
  if (!p) return gone()
  const d = start(p.name)
  if (!p.recorder) { d.problem('هالمنتج مو جهاز تسجيل', 'This product is not a recorder'); return d.calc }
  let hours = addProduct(d, cat, p, 1)
  const { channels, mbps, bays } = p.recorder
  if (i.cameras > channels) d.problem(`المسجّل بياخد ${channels} كاميرا، والمطلوب ${i.cameras}`, `This recorder takes ${channels} cameras and ${i.cameras} are planned`)
  if (i.mbps > mbps) d.problem(`المسجّل بيستقبل ${mbps} ميغابت بالثانية، والمطلوب ${round(i.mbps)}`, `This recorder takes ${mbps} Mbps and ${round(i.mbps)} are planned`)
  const tb = storageTb(i.mbps, i.hours, i.days)
  if (i.cameras > 0) {
    const disks = pickDrives(cat, tb, bays, i.driveId)
    if (disks) hours += addProduct(d, cat, disks.drive, disks.qty)
    else d.problem(`التسجيل بدو ${round(tb)} تيرابايت وما بيساعوا بالمسجّل`, `Recording needs ${round(tb)} TB, which does not fit this recorder`)
    d.spec(T('مدة التسجيل', 'Recording kept'), T(`${i.days} يوم، ${i.hours} ساعة باليوم`, `${i.days} days, ${i.hours} hours a day`))
    d.spec(T('السعة المطلوبة', 'Storage needed'), T(`${round(tb)} تيرابايت لـ ${i.cameras} كاميرا`, `${round(tb)} TB for ${i.cameras} cameras`))
  }
  hours += addAccessories(d, cat, p, i.accessories)
  addLabour(d, cat, hours)
  return total(d)
}

export function priceLine(cat: Catalog, i: LineInput): Calc {
  if (i.type === 'device') return priceDevice(cat, i)
  if (i.type === 'recorder') return priceRecorder(cat, i)
  if (i.type === 'cable') {
    const c = cat.cables.find(x => x.id === i.cableId)
    if (!c) return gone()
    const d = start(c.name), m = Math.ceil(i.length / 1000)
    if (!c.active) d.problem('هالكابل موقوف من الكتالوج', 'This cable is switched off in the catalog')
    d.add(c.name, m, 'm', c.perM, m * c.perM, m * c.costPerM)
    addLabour(d, cat, (m * c.hoursPer100m) / 100)
    d.spec(T('الطول', 'Length'), T(`${m} م بـ ${i.runs} خط`, `${m} m in ${i.runs} runs`))
    d.calc.materials.push({ supplierId: c.supplierId, label: c.name, qty: m, unit: 'm' })
    return total(d)
  }
  if (i.type === 'care') {
    const c = cat.care.find(x => x.id === i.careId)
    if (!c) return gone()
    const d = start(c.name)
    if (!c.active) d.problem('هالاشتراك موقوف', 'This plan is switched off')
    d.add(c.name, i.months, 'month', c.perMonth, i.months * c.perMonth, i.months * c.costPerMonth)
    d.spec(T('المدة', 'Period'), T(`${i.months} شهر`, `${i.months} months`))
    return total(d)
  }
  if (i.type === 'labour') { const d = start(T(i.title, i.title)); addLabour(d, cat, i.hours); d.spec(T('الساعات', 'Hours'), String(i.hours)); return total(d) }
  return { ...start(T(i.title, i.title)).calc, unitPrice: i.price, unitCost: i.cost }
}
