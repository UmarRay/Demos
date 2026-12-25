import {
  DEFAULT_SETTINGS, addDays, computeTotals, dayOf, draftQuote, nextNumber, pad, randomId,
  type Appointment, type Company, type Ctx, type Customer, type Line, type LineStatus, type Order, type OrderStage, type Quote, type Stage, type Store, type Supplier, type Text, type User,
} from '@sys/core'
import {
  DEFAULT_RULES, DEFAULT_STUDIO, GLASS, PANELS,
  type Body, type CarClass, type CarModel, type Design, type Extra, type Film, type FilmColor, type Package, type Part, type Rules, type Service, type Studio, type Traffic,
} from './catalog'
import { defaultInput, priceLine } from './engine'
import type { CarInput, LineInput } from './input'
import { carName, readCatalog, type Lead } from './methods'

const T = (ar: string, en: string): Text => ({ ar, en })
const FULL = [...PANELS]
const FRONT: Part[] = ['hood', 'fenders', 'bumperFront', 'mirrors']
/** id, name, shape, then price and hours for wrap, protection and tint, then square metres of paint and of glass. */
const SIZES: [string, Text, Body, [number, number, number], [number, number, number], number, number][] = [
  ['small', T('صغيرة / هاتشباك', 'Small hatchback'), 'hatch', [2300, 4200, 300], [26, 40, 4], 13, 2.6],
  ['sedan', T('سيدان', 'Sedan'), 'sedan', [2800, 5200, 360], [32, 48, 5], 16, 3],
  ['coupe', T('كوبيه', 'Coupe'), 'coupe', [2900, 5400, 320], [34, 50, 4.5], 15, 2.5],
  ['suv', T('جيب / SUV', 'SUV'), 'suv', [3500, 6400, 420], [40, 58, 6], 20, 3.8],
  ['pickup', T('بيك أب', 'Pickup'), 'pickup', [3600, 6200, 360], [40, 56, 5], 21, 3],
  ['van', T('فان', 'Van'), 'van', [4200, 7200, 460], [46, 64, 6], 26, 4.2],
]
const PACKS: [string, Service, Text, Text, Part[], number | null][] = [
  ['full', 'wrap', T('السيارة كاملة', 'Whole car'), T('كل القطع المدهونة من برا', 'Every painted part on the outside'), FULL, null],
  ['top', 'wrap', T('سقف وكبوت وصندوق', 'Hood, roof and trunk'), T('لونين بلا ما تغلف السيارة كلها', 'A two-colour look without a whole wrap'), ['hood', 'roof', 'trunk'], 36],
  ['roof', 'wrap', T('سقف ومرايات', 'Roof and mirrors'), T('لمسة صغيرة بتغير الشكل', 'A small touch that changes the look'), ['roof', 'mirrors'], 18],
  ['front', 'ppf', T('المقدمة كاملة', 'Full front'), T('الكبوت والرفاريف والصدام والمرايات', 'Hood, fenders, bumper and mirrors'), FRONT, 36],
  ['pfull', 'ppf', T('السيارة كاملة', 'Whole car'), T('حماية لكل الدهان', 'Protection for all the paint'), FULL, null],
  ['daily', 'ppf', T('حماية الاستخدام اليومي', 'Daily wear'), T('الصدامات والعتبات والمرايات', 'Bumpers, sills and mirrors'), ['bumperFront', 'bumperRear', 'sills', 'mirrors'], 24],
  ['sides', 'tint', T('الجوانب والخلف', 'Sides and rear'), T('كل الزجاج عدا القدامي', 'All glass except the windshield'), ['glassFront', 'glassRear', 'glassBack'], null],
  ['rear', 'tint', T('النص الخلفي', 'Rear half'), T('الشبابيك الخلفية والزجاج الخلفي', 'Rear side windows and rear window'), ['glassRear', 'glassBack'], null],
  ['all', 'tint', T('كل الزجاج', 'All glass'), T('مع الزجاج القدامي', 'Including the windshield'), [...GLASS], null],
]

/** What a new company opens with: car sizes and packages without prices, so nothing is sold by mistake. */
export function setup(store: Store, company: Company) { base(store, company.id, false) }
function base(store: Store, companyId: string, prices: boolean) {
  const demo = companyId === 'demo'
  const key = (id: string) => (demo ? id : randomId())
  SIZES.forEach(([id, name, body, p, h, paintM2, glassM2], order) => store.put<CarClass>('classes', {
    id: key(id), companyId, name, body, order, paintM2, glassM2, hours: { wrap: h[0], ppf: h[1], tint: h[2] },
    base: prices ? { wrap: p[0] * 100, ppf: p[1] * 100, tint: p[2] * 100 } : { wrap: 0, ppf: 0, tint: 0 },
  }))
  for (const [id, service, name, about, parts, pricePct] of PACKS) store.put<Package>('packages', { id: key(id), companyId, service, name, about, parts, pricePct, active: true })
  store.put<Rules>('rules', { ...DEFAULT_RULES, id: companyId, companyId })
  store.put<Studio>('studios', { ...DEFAULT_STUDIO, id: companyId, companyId })
}

export function seedDemo(store: Store, now: Date) {
  const cid = 'demo'
  const at = (d: number, h = 10) => { const x = addDays(now, d); x.setHours(h, 15, 0, 0); return x }
  const company: Company = {
    id: cid, companyId: cid, slug: 'demo', name: T('ورشة المسار', 'Masar Auto Studio'), active: true, createdAt: at(-200).toISOString(), counters: {},
    settings: {
      ...DEFAULT_SETTINGS, taxPct: 10, phone: '+1 555 0130', email: 'hello@example.com', address: T('المنطقة الصناعية، شارع 8', '8 Workshop Road'),
      intro: T('اختار اللون والفيلم، وشوف السيارة والسعر قبل ما تحجز.', 'Pick a colour and film, and see the car and the price before you book.'),
      terms: T('الدفعة الأولى بتثبت الموعد، والباقي عند الاستلام. السعر النهائي بعد ما نفحص الدهان بالورشة.', 'The deposit holds your date and the balance is due on collection. The final price follows a paint check at the shop.'),
      closeHour: 19, visitMins: 45, depositPct: 30,
    },
  }
  const other: Company = { ...company, id: 'rima', companyId: 'rima', slug: 'rima', name: T('ريما لتغليف السيارات', 'Rima Car Wraps'), createdAt: at(-30).toISOString(), counters: {}, settings: { ...DEFAULT_SETTINGS } }
  store.put('companies', company)
  store.put('companies', other)
  base(store, cid, true)
  base(store, 'rima', false)

  // No passwords in the demo: people enter by picking a role, and an empty hash never matches a login.
  const user = (id: string, name: string, role: User['role'], maxDiscountPct: number, companyId = cid) =>
    store.put<User>('users', { id, companyId, name, email: `${id}@example.com`, hash: '', role, active: true, maxDiscountPct })
  user('owner', 'وائل', 'owner', 100)
  user('manager', 'هبة', 'manager', 25)
  user('sales1', 'تالا', 'sales', 10)
  user('sales2', 'زياد', 'sales', 10)
  user('workshop', 'أبو كرم', 'workshop', 0)
  user('platform', 'إدارة المنصة', 'platform', 0, 'platform')
  user('rima1', 'ريما', 'owner', 100, 'rima')

  const supplier = (id: string, name: string, contact: string, n: string, leadDays: number) =>
    store.put<Supplier>('suppliers', { id, companyId: cid, name, contact, phone: `+1 555 01${n}`, email: `${id}@example.com`, leadDays })
  supplier('vinyl', 'Orbit Vinyl Supply', 'Dana', '51', 5)
  supplier('shield', 'درع للأفلام', 'مازن', '52', 8)
  supplier('glass', 'Clearline Tint', 'Sam', '53', 3)

  const c = (id: string, ar: string, en: string, hex: string, code: string, vlt?: number): FilmColor => ({ id, name: T(ar, en), hex, code, ...(vlt && { vlt }) })
  const film = (f: Partial<Film> & Pick<Film, 'id' | 'service' | 'name' | 'colors'>) => store.put<Film>('films', {
    companyId: cid, about: T('', ''), finish: 'gloss', clear: false, factorPct: 100, costPerM: 1900, rollWidth: 1520, years: 5, supplierId: 'vinyl', active: true, isPublic: true, ...f,
  })
  film({ id: 'gloss', service: 'wrap', name: T('مدار لامع', 'Orbit Gloss'), about: T('لمعة الدهان الأصلي', 'The shine of factory paint'), colors: [
    c('coral', 'مرجاني', 'Coral', '#e8472b', 'G-21'), c('sky', 'سماوي', 'Sky', '#3d9bd6', 'G-34'), c('sun', 'أصفر شمسي', 'Sun yellow', '#f4b41a', 'G-12'), c('racing', 'أخضر سباق', 'Racing green', '#0f5a3c', 'G-47'), c('white', 'أبيض', 'White', '#f1f2f0', 'G-01'), c('black', 'أسود', 'Black', '#17191b', 'G-02')] })
  film({ id: 'satin', service: 'wrap', name: T('مدار ساتان', 'Orbit Satin'), about: T('بين اللامع والمطفي', 'Between gloss and matte'), finish: 'satin', factorPct: 112, costPerM: 2200, colors: [
    c('petrol', 'بترولي', 'Petrol', '#0d6470', 'S-40'), c('bronze', 'برونزي', 'Bronze', '#8a6244', 'S-18'), c('pearl', 'لؤلؤي', 'Pearl', '#dcd8cf', 'S-05'), c('plum', 'خوخي', 'Plum', '#5b2a4e', 'S-29')] })
  film({ id: 'matte', service: 'wrap', name: T('كثبان مطفي', 'Dune Matte'), about: T('بلا انعكاس وبشكل قوي', 'No reflections, strong shape'), finish: 'matte', factorPct: 115, costPerM: 2250, colors: [
    c('graphite', 'غرافيت', 'Graphite', '#43484c', 'M-08'), c('sand', 'رملي', 'Sand', '#b39b76', 'M-15'), c('olive', 'زيتي', 'Olive', '#575c3c', 'M-42'), c('storm', 'أزرق عاصفة', 'Storm blue', '#32506b', 'M-36')] })
  film({ id: 'metal', service: 'wrap', name: T('نوفا ميتاليك', 'Nova Metallic'), about: T('حبيبات بتلمع بالشمس', 'Flakes that light up in the sun'), finish: 'metallic', factorPct: 122, costPerM: 2600, colors: [
    c('copper', 'نحاسي', 'Copper', '#b4582f', 'N-17'), c('ice', 'جليدي', 'Ice', '#9db9c6', 'N-31'), c('violet', 'بنفسجي', 'Violet', '#5a3fa0', 'N-28')] })
  film({ id: 'mirror', service: 'wrap', name: T('مرايا كروم', 'Mirror Chrome'), about: T('للي بدو كل العيون عليه', 'For cars that want every eye'), finish: 'chrome', factorPct: 210, costPerM: 5400, years: 2, colors: [c('silver', 'فضي', 'Silver', '#c3ccd1', 'C-01'), c('gold', 'ذهبي', 'Gold', '#d0a33c', 'C-07')] })
  film({ id: 'carbon', service: 'wrap', name: T('نسيج كربون', 'Carbon Weave'), about: T('للسقف والكبوت والمرايات', 'For roofs, hoods and mirrors'), finish: 'carbon', factorPct: 118, costPerM: 2400, colors: [c('black', 'أسود', 'Black', '#26292c', 'K-02')] })
  film({ id: 'clear', service: 'ppf', name: T('درع شفاف لامع', 'Shield Clear Gloss'), about: T('بيختفي على الدهان، وخدوشه الخفيفة بتروح بالحرارة', 'Vanishes on the paint, and light marks fade with heat'), clear: true, costPerM: 6200, years: 10, supplierId: 'shield', colors: [c('clear', 'شفاف', 'Clear', '#e9eff0', 'P-10')] })
  film({ id: 'clearmatte', service: 'ppf', name: T('درع شفاف مطفي', 'Shield Clear Matte'), about: T('حماية وبتصير السيارة مطفية', 'Protection that turns gloss paint matte'), clear: true, finish: 'matte', factorPct: 110, costPerM: 6900, years: 8, supplierId: 'shield', colors: [c('clear', 'شفاف مطفي', 'Clear matte', '#dfe5e6', 'P-20')] })
  film({ id: 'colorppf', service: 'ppf', name: T('درع ملوّن', 'Shield Colour'), about: T('حماية ولون بنفس الفيلم', 'Protection and colour in one film'), factorPct: 128, costPerM: 8100, years: 8, supplierId: 'shield', colors: [c('ink', 'أسود لامع', 'Gloss black', '#15171a', 'P-31'), c('deep', 'أزرق غامق', 'Deep blue', '#1b3a6b', 'P-34'), c('smoke', 'رمادي دخاني', 'Smoke grey', '#7f868a', 'P-38')] })
  const shades = [c('v50', '50% خفيف', '50% light', '#5c6a6e', '50', 50), c('v35', '35% وسط', '35% medium', '#3f4a4e', '35', 35), c('v20', '20% غامق', '20% dark', '#262e31', '20', 20), c('v5', '5% ليموزين', '5% limousine', '#0d1112', '05', 5)]
  film({ id: 'dyed', service: 'tint', name: T('تظليل عادي', 'Standard tint'), about: T('خصوصية بسعر خفيف', 'Privacy at a low price'), costPerM: 700, years: 3, supplierId: 'glass', colors: shades })
  film({ id: 'ceramic', service: 'tint', name: T('تظليل سيراميك', 'Ceramic tint'), about: T('بيعزل الحرارة وما بيشوش على الإشارة', 'Keeps heat out without blocking signals'), factorPct: 165, costPerM: 1700, years: 10, supplierId: 'glass', colors: shades })

  const design = (id: string, name: Text, pattern: Design['pattern'], price: number, cost: number) => store.put<Design>('designs', { id, companyId: cid, name, pattern, price, cost, active: true })
  design('stripes', T('خطين سباق', 'Twin racing stripes'), 'stripes', 32000, 9000)
  design('side', T('خط جانبي', 'Side line'), 'side', 18000, 5000)
  design('twotone', T('لونين', 'Two-tone'), 'twotone', 45000, 15000)
  design('geo', T('مثلثات', 'Shards'), 'geo', 68000, 24000)
  design('wave', T('موجة', 'Wave'), 'wave', 54000, 19000)
  const extra = (id: string, name: Text, services: Service[], price: number, cost: number) => store.put<Extra>('extras', { id, companyId: cid, name, services, price, cost, active: true })
  extra('ceramic', T('طبقة سيراميك فوق الفيلم', 'Ceramic coating on the film'), ['wrap', 'ppf'], 38000, 12000)
  extra('jambs', T('داخل حواف الأبواب', 'Door edges and jambs'), ['wrap'], 42000, 16000)
  extra('lamps', T('حماية الأضوية', 'Headlight film'), ['wrap', 'ppf'], 15000, 4500)
  extra('trim', T('تسويد الكروم', 'Chrome trim blackout'), ['wrap'], 26000, 9000)
  extra('polish', T('تلميع قبل التركيب', 'Paint polish before fitting'), ['ppf'], 29000, 11000)
  extra('logo', T('شعار أو كتابة على الجانبين', 'Logo or lettering on both sides'), ['wrap'], 22000, 7000)

  // Common models, only to find the size quickly. The names belong to their makers.
  const models: Record<string, string> = {
    small: 'Toyota Yaris,Volkswagen Golf,Kia Picanto,Hyundai i20,Peugeot 208', sedan: 'Toyota Corolla,Toyota Camry,Honda Civic,Hyundai Elantra,Kia K5,BMW 3 Series,Mercedes-Benz C-Class,Tesla Model 3',
    coupe: 'Ford Mustang,BMW 4 Series,Porsche 911', suv: 'Toyota RAV4,Toyota Land Cruiser,Hyundai Tucson,Kia Sportage,Nissan Patrol,Tesla Model Y,BMW X5', pickup: 'Toyota Hilux,Ford F-150,Mitsubishi L200', van: 'Mercedes-Benz Sprinter,Ford Transit,Hyundai Staria',
  }
  for (const [classId, list] of Object.entries(models)) for (const full of list.split(',')) {
    const [make, ...rest] = full.split(' ')
    store.put<CarModel>('models', { id: full.toLowerCase().replace(/[^a-z0-9]/g, ''), companyId: cid, make, model: rest.join(' '), classId })
  }
  store.put<Studio>('studios', {
    ...DEFAULT_STUDIO, id: cid, companyId: cid, aiPrompt: 'Natural daylight. Do not add badges, people or number plates.',
    branches: [{ id: 'main', name: T('الفرع الرئيسي', 'Main branch'), address: T('المنطقة الصناعية، شارع 8', '8 Workshop Road'), phone: '+1 555 0130' }, { id: 'north', name: T('فرع الشمال', 'North branch'), address: T('طريق المعارض 21', '21 Showroom Road'), phone: '+1 555 0131' }],
  })

  // ---------- customers, visits, quotes and orders ----------
  const cat = readCatalog(store, cid)
  type Car = [modelId: string, service: Service, patch?: Partial<CarInput>, status?: LineStatus]
  const car = ([modelId, service, patch]: Car): CarInput => ({ ...defaultInput(cat, service, { modelId, classId: cat.models.find(m => m.id === modelId)!.classId, year: 2023 }), ...patch })
  const people: [string, string, string, Stage, string | null, number][] = [
    ['c1', 'لين الحموي', 'website', 'quoted', 'sales1', -4], ['c2', 'شركة رواد للتوصيل', 'referral', 'won', 'sales1', -36], ['c3', 'فادي نصار', 'instagram', 'measured', 'sales1', -5],
    ['c4', 'Owen Hart', 'website', 'quoted', 'sales2', -11], ['c5', 'سيف العلي', 'instagram', 'won', 'sales2', -66], ['c6', 'دانا قاسم', 'showroom', 'won', 'sales1', -98],
    ['c7', 'مجد سليمان', 'referral', 'won', 'sales2', -126], ['c8', 'يارا خوري', 'instagram', 'lost', 'sales2', -48], ['c9', 'نور زيدان', 'website', 'lead', null, -1], ['c10', 'Elena Moss', 'website', 'contacted', 'sales1', -2], ['c11', 'باسل درويش', 'website', 'lead', null, 0],
  ]
  people.forEach(([id, name, source, stage, ownerId, d], n) => store.put<Customer>('customers', {
    id, companyId: cid, name, source, stage, ownerId, createdAt: at(d).toISOString(), phone: `+1 555 02${pad(n + 10)}`, email: `${id}@example.com`, address: '',
    notes: n === 0 ? [{ at: at(-3).toISOString(), by: 'تالا', text: 'بدها السيارة جاهزة قبل آخر الشهر، ومترددة بين المرجاني والبترولي.' }] : [],
  }))
  // A visit never lands on the shop's day off.
  const openDay = (d: number) => { while (company.settings.daysOff.includes(addDays(now, d).getDay())) d++; return dayOf(addDays(now, d)) }
  const visit = (id: string, customerId: string, userId: string | null, kind: Appointment['kind'], d: number, time: string, status: Appointment['status'], note = '') =>
    store.put<Appointment>('appointments', { id, companyId: cid, customerId, userId, kind, start: `${openDay(d)}T${time}`, mins: 45, status, note })
  visit('v1', 'c3', 'sales1', 'measure', 0, '11:15', 'confirmed', 'فحص الدهان، في خدش على الباب')
  visit('v2', 'c10', 'sales1', 'visit', 0, '15:00', 'confirmed', 'بدها تشوف عينات الألوان')
  visit('v3', 'c9', null, 'measure', 1, '09:45', 'requested', 'طلب من الموقع')
  visit('v4', 'c2', 'workshop', 'install', 2, '09:00', 'confirmed', 'الفان الثاني')
  visit('v5', 'c4', 'sales2', 'visit', 3, '13:30', 'confirmed')

  const ctxAt = (d: Date): Ctx => ({ store, now: d, demo: true, company: store.get<Company>('companies', cid), log() {} })
  const lines = (cars: Car[]): Line[] => cars.map(x => {
    const input: LineInput = car(x)
    return { id: randomId(), room: carName(cat, input, 'ar'), qty: 1, status: x[3] ?? 'included', note: '', input, calc: priceLine(cat, input) }
  })
  const quote = (customerId: string, d: number, cars: Car[], state: 'draft' | 'sent' | 'viewed' | 'declined' | 'approved', discount = 0, id = randomId(), token?: string, qty = 1): Quote => {
    const q = draftQuote(ctxAt(at(d)), customerId, store.get<Customer>('customers', customerId)!.ownerId ?? '', lines(cars).map(l => ({ ...l, qty })))
    q.id = id
    if (token) q.token = token
    const v = q.versions[0]
    v.discount = { kind: 'pct', value: discount }
    if (state !== 'draft') Object.assign(v, { status: state === 'viewed' ? 'sent' : state, sentAt: at(d, 12).toISOString(), validUntil: dayOf(addDays(at(d), 14)) })
    if (state !== 'draft' && state !== 'sent') Object.assign(v, { viewedAt: at(d, 17).toISOString(), views: 2 })
    if (state === 'declined') Object.assign(v, { decidedAt: at(d + 3).toISOString(), reason: 'أجّلت الموضوع لبعد الصيف' })
    if (state === 'approved') Object.assign(v, { decidedAt: at(d + 2).toISOString(), signedBy: store.get<Customer>('customers', customerId)!.name, picked: v.lines.filter(l => l.status === 'optional').map(l => l.id) })
    return store.put('quotes', q)
  }
  const order = (customerId: string, d: number, cars: Car[], stage: OrderStage, paid: number, discount = 0, qty = 1) => {
    const q = quote(customerId, d, cars, 'approved', discount, randomId(), undefined, qty), v = q.versions[0], when = at(d + 2)
    const totals = computeTotals(v.lines.map(l => ({ ...l, unitPrice: l.calc.unitPrice, unitCost: l.calc.unitCost })), v.discount, v.rules, v.picked)
    store.put<Order>('orders', {
      id: randomId(), companyId: cid, number: nextNumber(ctxAt(when), 'O'), quoteId: q.id, versionN: 1, customerId, ownerId: q.ownerId, createdAt: when.toISOString(),
      stage, history: [{ at: when.toISOString(), by: v.signedBy!, stage: 'confirmed' }], lines: v.lines, totals, currency: 'USD', due: dayOf(addDays(when, 21)), workNote: '',
      payments: paid ? [{ id: randomId(), at: when.toISOString(), amount: Math.round((totals.total * paid) / 100), method: 'transfer', by: 'هبة' }] : [],
    })
  }
  order('c7', -121, [['bmw3series', 'wrap', { filmId: 'satin', colorId: 'petrol' }], ['bmw3series', 'tint', { filmId: 'ceramic', colorId: 'v20', packageId: 'rear' }]], 'installed', 100, 5)
  order('c6', -92, [['teslamodely', 'ppf', { filmId: 'clear', colorId: 'clear', packageId: 'front' }]], 'installed', 100)
  order('c5', -60, [['fordmustang', 'wrap', { filmId: 'matte', colorId: 'graphite', designId: 'stripes', accent: '#e8472b' }]], 'installed', 100, 3)
  order('c2', -28, [['fordtransit', 'wrap', { filmId: 'gloss', colorId: 'sun', extras: ['logo'] }]], 'ready', 30, 10, 2)
  order('c6', -10, [['teslamodely', 'tint', { filmId: 'ceramic', colorId: 'v35' }]], 'making', 30)
  order('c5', -4, [['toyotahilux', 'wrap', { packageId: 'top', filmId: 'carbon', colorId: 'black' }], ['toyotahilux', 'ppf', { packageId: 'daily' }]], 'confirmed', 0)
  const q1 = quote('c1', -3, [
    ['toyotacorolla', 'wrap', { filmId: 'gloss', colorId: 'coral', extras: ['lamps'] }], ['toyotacorolla', 'tint', { filmId: 'ceramic', colorId: 'v35' }],
    ['toyotacorolla', 'ppf', { packageId: 'daily', extras: ['polish'] }, 'optional'],
  ], 'viewed', 5, 'q1', 'demoquote')
  const q4 = quote('c4', -8, [['fordf150', 'wrap', { filmId: 'matte', colorId: 'olive' }]], 'sent')
  quote('c8', -42, [['volkswagengolf', 'wrap', { filmId: 'mirror', colorId: 'gold' }]], 'declined')
  quote('c3', 0, [['toyotalandcruiser', 'ppf', { packageId: 'pfull', filmId: 'clearmatte' }]], 'draft', 0, 'q3')
  const q9 = quote('c9', -1, [['kiasportage', 'wrap', { filmId: 'metal', colorId: 'ice' }]], 'draft')
  const q10 = quote('c10', -2, [['teslamodel3', 'wrap', { filmId: 'gloss', colorId: 'coral', designId: 'side', accent: '#17191b' }]], 'draft')
  const q11 = quote('c11', 0, [['porsche911', 'wrap', { filmId: 'satin', colorId: 'petrol' }], ['porsche911', 'tint', { filmId: 'ceramic', colorId: 'v20', packageId: 'rear' }]], 'draft')
  const lead = (id: string, customerId: string, q: Quote, d: number, branchId = 'main') => store.put<Lead>('leads', { id, companyId: cid, customerId, quoteId: q.id, cars: q.versions[0].lines.map(l => l.input as CarInput), photoId: '', branchId, ai: false, createdAt: at(d, 14).toISOString() })
  lead('demolook', 'c1', q1, -4)
  lead('look4', 'c4', q4, -11, 'north')
  lead('look9', 'c9', q9, -1)
  lead('look10', 'c10', q10, -2, 'north')
  lead('look11', 'c11', q11, 0)
  // Made-up visits, busier at weekends, for the studio numbers.
  for (let d = -59; d <= 0; d++) {
    const day = dayOf(addDays(now, d)), views = 9 + ((d * d * 7) % 13) + ([5, 6].includes(addDays(now, d).getDay()) ? 9 : 0)
    store.put<Traffic>('traffic', { id: `${cid}${day.replaceAll('-', '')}`, companyId: cid, day, views, previews: Math.round(views * 0.55) })
  }
}
