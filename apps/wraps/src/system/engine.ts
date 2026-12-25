import { pct, type Calc, type Money, type Text } from '@sys/core'
import { partsOf, type Catalog, type Finish, type Part, type Service } from './catalog'
import type { CarInput, LineInput } from './input'

const T = (ar: string, en: string): Text => ({ ar, en })
export const SERVICE: Record<Service, Text> = { wrap: T('تغليف لون', 'Colour wrap'), ppf: T('حماية PPF', 'Paint protection'), tint: T('تظليل زجاج', 'Window tint') }
export const PART: Record<Part, Text> = {
  hood: T('الكبوت', 'Hood'), roof: T('السقف', 'Roof'), trunk: T('الصندوق', 'Trunk'), fenders: T('الرفاريف', 'Fenders'), doorsFront: T('الأبواب القدامية', 'Front doors'),
  doorsRear: T('الأبواب الخلفية', 'Rear doors'), quarters: T('الجوانب الخلفية', 'Rear quarters'), bumperFront: T('الصدام القدامي', 'Front bumper'), bumperRear: T('الصدام الخلفي', 'Rear bumper'),
  sills: T('العتبات', 'Side sills'), mirrors: T('المرايات', 'Mirrors'), windshield: T('الزجاج القدامي', 'Windshield'), glassFront: T('الشبابيك القدامية', 'Front side windows'),
  glassRear: T('الشبابيك الخلفية', 'Rear side windows'), glassBack: T('الزجاج الخلفي', 'Rear window'),
}
export const FINISH: Record<Finish, Text> = {
  gloss: T('لامع', 'Gloss'), satin: T('ساتان', 'Satin'), matte: T('مطفي', 'Matte'), metallic: T('ميتاليك', 'Metallic'), chrome: T('كروم', 'Chrome'), carbon: T('كربون', 'Carbon'),
}

const blank = (title: Text, problem?: Text): Calc => ({ title, unitPrice: 0, unitCost: 0, breakdown: [], specs: [], materials: [], problems: problem ? [problem] : [] })
/** The parts a line covers, each once and in the usual order. */
export function coveredParts(cat: Catalog, i: CarInput): Part[] {
  const chosen = i.packageId ? cat.packages.find(p => p.id === i.packageId && p.service === i.service)?.parts ?? [] : i.parts
  return partsOf(i.service).filter(p => chosen.includes(p))
}
export const shareOf = (cat: Catalog, parts: Part[]) => Math.round(parts.reduce((n, p) => n + cat.rules.shares[p], 0) * 100) / 100
const names = (parts: Part[], lang: 'ar' | 'en') => parts.map(p => PART[p][lang]).join(lang === 'ar' ? '، ' : ', ')

export function priceLine(cat: Catalog, input: LineInput): Calc {
  if (input.type === 'custom') return { ...blank(T(input.title, input.title)), unitPrice: input.price, unitCost: input.cost }
  return priceCar(cat, input)
}

/**
 * Full base price of the car size × covered share × film factor, then one-by-one picking,
 * taking off an old film, the design and the extras.
 */
function priceCar(cat: Catalog, i: CarInput): Calc {
  const { rules } = cat
  const size = cat.classes.find(c => c.id === i.classId)
  if (!size) return blank(SERVICE[i.service], T('اختار حجم السيارة', 'Choose the size of the car'))
  const film = cat.films.find(f => f.id === i.filmId && f.service === i.service)
  if (!film) return blank(SERVICE[i.service], T('اختار الفيلم', 'Choose a film'))
  const color = film.colors.find(c => c.id === i.colorId)
  const pack = i.packageId ? cat.packages.find(p => p.id === i.packageId && p.service === i.service) : undefined
  const parts = coveredParts(cat, i)
  const out = blank(T(`${SERVICE[i.service].ar}: ${film.name.ar || film.name.en}`, `${SERVICE[i.service].en}: ${film.name.en || film.name.ar}`))
  const problem = (ar: string, en: string) => out.problems.push(T(ar, en))
  const spec = (label: Text, value: Text, staff?: boolean) => out.specs.push(staff ? { label, value, staff } : { label, value })
  const round = (n: number): Money => Math.round(n / rules.step) * rules.step
  const add = (label: Text, qty: number, unit: string, rate: Money, amount: Money, cost: Money) => { if (amount || cost) out.breakdown.push({ label, qty, unit, rate, amount, cost }) }

  if (!size.base[i.service]) problem('ما في سعر لهالحجم بعد', 'This car size has no price yet')
  if (!film.active) problem('الفيلم موقوف من الكتالوج', 'This film is switched off')
  if (!color) problem(i.service === 'tint' ? 'اختار درجة التظليل' : 'اختار اللون', i.service === 'tint' ? 'Choose a shade' : 'Choose a colour')
  if (i.packageId && !pack) problem('الباقة ما عادت موجودة', 'This package no longer exists')
  if (pack && !pack.active) problem('الباقة موقوفة', 'This package is switched off')
  if (!parts.length) problem('اختار باقة أو قطعة وحدة على الأقل', 'Choose a package or at least one part')

  const model = cat.models.find(m => m.id === i.modelId && m.classId === size.id)
  const car = model ? `${model.make} ${model.model}` : ''
  const year = i.year ? ` ${i.year}` : ''
  spec(T('السيارة', 'Car'), car ? T(`${car}${year}`, `${car}${year}`) : T(`${size.name.ar}${year}`, `${size.name.en}${year}`))
  if (color) spec(i.service === 'tint' ? T('الدرجة', 'Shade') : T('اللون', 'Colour'), T([color.name.ar || color.name.en, color.code].filter(Boolean).join(' · '), [color.name.en || color.name.ar, color.code].filter(Boolean).join(' · ')))
  spec(T('التغطية', 'Coverage'), pack ? pack.name : T(names(parts, 'ar'), names(parts, 'en')))
  if (i.service !== 'tint') spec(T('الملمس', 'Finish'), FINISH[film.finish])

  const share = shareOf(cat, parts)
  const billed = pack?.pricePct ?? share
  const base = size.base[i.service]
  const area = (i.service === 'tint' ? size.glassM2 : size.paintM2) * (share / 100)
  const metres = parts.length ? Math.ceil(((area * (1 + rules.wastePct / 100)) / (film.rollWidth / 1000)) * 10) / 10 : 0
  const hours = Math.round(size.hours[i.service] * (share / 100) * 10) / 10
  const plain = round(pct(base, billed))
  const full = round((base * billed * film.factorPct) / 10_000)
  add(T(`${size.name.ar}، ${SERVICE[i.service].ar}`, `${size.name.en}, ${SERVICE[i.service].en.toLowerCase()}`), billed, '%', base, plain, Math.round(metres * film.costPerM) + Math.round(hours * rules.hourCost))
  add(T(`فرق فيلم ${film.name.ar || film.name.en}`, `Film difference, ${film.name.en || film.name.ar}`), film.factorPct - 100, '%', plain, full - plain, 0)
  if (!pack) { const extra = round(pct(full, rules.customPct)); add(T('اختيار قطع متفرقة', 'Parts picked one by one'), rules.customPct, '%', full, extra, 0) }
  if (i.oldFilm) {
    const off = round(pct(pct(base, share), rules.removalPct))
    add(T('شيل الفيلم القديم', 'Taking off the old film'), share, '%', pct(base, rules.removalPct), off, Math.round(off * 0.5))
    spec(T('فيلم قديم', 'Old film'), T('منشيله قبل الشغل', 'Taken off first'))
  }
  if (i.designId && i.service === 'wrap') {
    const d = cat.designs.find(x => x.id === i.designId)
    if (!d || !d.active) problem('التصميم ما عاد موجود', 'This design is no longer available')
    else { add(T(`تصميم: ${d.name.ar || d.name.en}`, `Design: ${d.name.en || d.name.ar}`), 1, 'pc', d.price, d.price, d.cost); spec(T('التصميم', 'Design'), d.name) }
  }
  for (const id of i.extras) {
    const x = cat.extras.find(e => e.id === id)
    if (!x || !x.active || !x.services.includes(i.service)) { problem('في إضافة ما عادت متوفرة', 'An extra is no longer available'); continue }
    add(x.name, 1, 'pc', x.price, x.price, x.cost)
    spec(T('إضافة', 'Extra'), x.name)
  }
  if (film.years > 0) spec(T('الكفالة', 'Warranty'), T(`${film.years} سنين`, `${film.years} years`))
  spec(T('القطع', 'Parts'), T(names(parts, 'ar'), names(parts, 'en')), true)
  spec(T('الفيلم المطلوب', 'Film needed'), T(`${metres} م من توب عرض ${film.rollWidth / 10} سم`, `${metres} m from a ${film.rollWidth / 10} cm roll`), true)
  spec(T('وقت الشغل', 'Working time'), T(`${hours} ساعة`, `${hours} hours`), true)
  if (metres) out.materials.push({ supplierId: film.supplierId, qty: metres, unit: 'm', label: T([film.name.ar || film.name.en, color?.name.ar, color?.code].filter(Boolean).join('، '), [film.name.en || film.name.ar, color?.name.en, color?.code].filter(Boolean).join(', ')) })
  out.unitPrice = out.breakdown.reduce((n, r) => n + r.amount, 0)
  out.unitCost = out.breakdown.reduce((n, r) => n + r.cost, 0)
  return out
}

/** Things worth saying before the job starts. They inform and never block a quote. */
export function advise(cat: Catalog, i: CarInput): Text[] {
  const film = cat.films.find(f => f.id === i.filmId)
  const color = film?.colors.find(c => c.id === i.colorId)
  const parts = coveredParts(cat, i)
  const out: Text[] = []
  if (film?.finish === 'chrome' && parts.some(p => p === 'bumperFront' || p === 'bumperRear' || p === 'mirrors'))
    out.push(T('الكروم صعب على الصدامات والمرايات، وممكن تبين وصلات.', 'Chrome is hard to stretch over bumpers and mirrors, so joins may show.'))
  if (film?.finish === 'carbon' && parts.length > 5) out.push(T('نقشة الكربون لازم تمشي باتجاه واحد، فبتاخد فيلم ووقت أكتر.', 'The carbon weave must run one way, which takes more film and time.'))
  if (i.service === 'wrap' && !film?.clear && parts.length > 0 && parts.length < 11 && !i.designId && i.packageId === '') out.push(T('القطع اللي ما بتتغلف بتضل بلون السيارة الأصلي.', 'Parts you leave out keep the car’s own colour.'))
  if (i.service === 'tint' && color?.vlt !== undefined) {
    if (parts.includes('glassFront') && color.vlt < cat.rules.legalVlt) out.push(T(`هالدرجة غامقة للشبابيك القدامية (أقل من ${cat.rules.legalVlt}%). تأكد من قانون السير عندك.`, `This shade is dark for the front windows (under ${cat.rules.legalVlt}%). Check your local traffic rules.`))
    if (parts.includes('windshield') && color.vlt < 70) out.push(T('تظليل الزجاج القدامي كامل ممنوع ببلدان كتيرة.', 'Tinting the whole windshield is not allowed in many countries.'))
  }
  if (i.service === 'ppf') out.push(T('الفيلم الشفاف بيحمي الدهان وما بيخبي الخدوش الموجودة.', 'Protection film guards the paint but does not hide scratches already there.'))
  if (i.oldFilm) out.push(T('حالة الدهان تحت الفيلم القديم بتبين بعد ما نشيله.', 'The paint under the old film can only be checked once it is off.'))
  return out
}

/** A sensible first choice for a service, keeping what is known about the car. */
export function defaultInput(cat: Catalog, service: Service, car: Partial<CarInput> = {}): CarInput {
  const film = cat.films.find(f => f.active && f.service === service)
  const pack = cat.packages.find(p => p.active && p.service === service)
  const size = cat.classes.find(c => c.id === car.classId) ?? cat.classes.find(c => c.body === 'sedan') ?? cat.classes[0]
  return {
    type: 'car', service, classId: size?.id ?? 'none', modelId: car.modelId ?? '', year: car.year ?? null, paint: car.paint ?? '#d9dcdc', filmId: film?.id ?? '', colorId: film?.colors[0]?.id ?? '',
    packageId: pack?.id ?? '', parts: pack ? pack.parts : [], designId: '', accent: '#ffffff', oldFilm: false, extras: [], photoId: car.photoId ?? '',
  }
}
