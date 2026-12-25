import {
  DEFAULT_SETTINGS, addDays, dayOf, draftQuote, nextNumber, pad, randomId, versionTotals,
  type Appointment, type Company, type Ctx, type Customer, type Line, type Order, type OrderStage, type Quote, type Stage, type Store, type Supplier, type Text, type User,
} from '@sys/core'
import { surveyLines } from './build'
import { readCatalog, type CableType, type CarePlan, type Product } from './catalog'
import { priceLine } from './engine'
import type { LineInput } from './input'
import { newSurvey } from './methods'
import { newDevice } from './plan'
import { suggest } from './templates'
import type { Comment, Design, Install, InstallStatus, Photo, Share, Snapshot, Survey } from './survey'

const T = (ar: string, en: string): Text => ({ ar, en })
/** Two drawn site pictures, so the photo screens are not empty. */
const scene = (body: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480">${body}</svg>`)}`
const GATE = scene('<rect width="640" height="480" fill="#9fc3d8"/><rect y="330" width="640" height="150" fill="#8b8a86"/><rect x="60" y="120" width="520" height="220" fill="#d9c7a6"/><rect x="230" y="160" width="180" height="180" fill="#4d5a63"/><path d="M230 200h180M230 240h180M230 280h180" stroke="#36414a" stroke-width="6"/><rect x="440" y="180" width="90" height="70" fill="#5f7f92"/><circle cx="320" cy="135" r="26" fill="none" stroke="#e2231a" stroke-width="7"/>')
const RACK = scene('<rect width="640" height="480" fill="#e4e1da"/><rect y="390" width="640" height="90" fill="#a59c8c"/><rect x="210" y="60" width="220" height="340" fill="#2b2f36"/><rect x="230" y="80" width="180" height="300" fill="#12151a"/><rect x="238" y="96" width="164" height="30" fill="#59636f"/><rect x="238" y="136" width="164" height="30" fill="#59636f"/><rect x="238" y="186" width="164" height="54" fill="#3d4650"/><path d="M250 111h100M250 151h100" stroke="#8fe388" stroke-width="6" stroke-dasharray="8 8"/><path d="M320 60V0M350 60V0" stroke="#2d6cdf" stroke-width="7"/>')

export function seedDemo(store: Store, now: Date) {
  const cid = 'demo'
  const at = (d: number, h = 10) => { const x = addDays(now, d); x.setHours(h, 15, 0, 0); return x }
  const company: Company = {
    id: cid, companyId: cid, slug: 'demo', name: T('درع الأمان', 'Dera Security'), active: true, createdAt: at(-260).toISOString(), counters: {},
    settings: {
      ...DEFAULT_SETTINGS, taxPct: 10, unit: 'm', phone: '+1 555 0150', email: 'hello@example.com', address: T('شارع الصناعة 40', '40 Industry Road'),
      intro: T('اختار شكل مكانك، حط الكاميرات، وشوف شو بتغطي وقديش بتكلف.', 'Pick a building, place the cameras, and see what they cover and cost.'),
      terms: T('الدفعة الأولى قبل طلب الأجهزة، والباقي بعد التشغيل والتسليم. الكفالة حسب كل جهاز.', 'The deposit is due before we order equipment, the balance after commissioning. Warranty is as listed for each device.'),
      closeHour: 18, visitMins: 90,
    },
  }
  const second: Company = { ...company, id: 'sahel', companyId: 'sahel', slug: 'sahel', name: T('الساحل للأنظمة', 'Sahel Systems'), createdAt: at(-35).toISOString(), counters: {}, settings: { ...DEFAULT_SETTINGS } }
  store.put('companies', company)
  store.put('companies', second)
  // No passwords in the demo: people enter by picking a role, and an empty hash never matches a login.
  const user = (id: string, name: string, role: User['role'], maxDiscountPct: number, companyId = cid) => store.put<User>('users', { id, companyId, name, email: `${id}@example.com`, hash: '', role, active: true, maxDiscountPct })
  user('owner', 'هادي', 'owner', 100); user('manager', 'سلمى', 'manager', 25); user('sales1', 'زين', 'sales', 10); user('sales2', 'مايا', 'sales', 10)
  user('workshop', 'فادي', 'workshop', 0); user('platform', 'إدارة المنصة', 'platform', 0, 'platform'); user('sahel1', 'طارق', 'owner', 100, 'sahel')

  const supplier = (id: string, name: string, contact: string, n: string, leadDays: number) => store.put<Supplier>('suppliers', { id, companyId: cid, name, contact, phone: `+1 555 01${n}`, email: `${id}@example.com`, leadDays })
  supplier('vision', 'Northgate Vision', 'Elena', '61', 7); supplier('entry', 'توريدات المداخل', 'نبيل', '62', 10); supplier('wires', 'Cable Depot', 'Omar', '63', 3)

  // ---------- catalog, with invented models and prices ----------
  const usd = (n: number) => Math.round(n * 100)
  const product = (id: string, sku: string, ar: string, en: string, price: number, cost: number, hours: number, p: Partial<Product>) => store.put<Product>('products', {
    id, companyId: cid, sku, name: T(ar, en), about: T('', ''), system: 'video', glyph: 'part', supplierId: 'vision', active: true, isPublic: false, outdoor: false, price: usd(price), cost: usd(cost), hours, watts: 0, warrantyMonths: 24,
    accessories: [], kind: 'device', cover: null, poe: null, recorder: null, tb: 0, parts: [], ...p,
  })
  const eye = (px: number, fovMin: number, fovMax: number, range: number, mbps: number) => ({ px, fovMin, fovMax, range: range * 1000, mbps })
  const part = { kind: 'accessory' as const, warrantyMonths: 12 }
  product('jbox', 'AC-JB1', 'علبة توصيل', 'Junction box', 14, 6, 0.1, part)
  product('pole', 'AC-PM2', 'قاعدة عمود', 'Pole mount', 32, 16, 0.4, part)
  product('ups', 'AC-UP6', 'بطارية احتياط 600VA', 'Backup battery 600 VA', 110, 68, 0.3, { ...part, warrantyMonths: 24 })
  const mounts = [{ productId: 'jbox', standard: true }, { productId: 'pole', standard: false }]
  product('b4', 'NV-B4', 'كاميرا خارجية 4 ميغا', 'Outdoor camera, 4 MP', 95, 58, 1.2, { glyph: 'bullet', isPublic: true, outdoor: true, watts: 7, warrantyMonths: 36, cover: eye(2560, 98, 98, 30, 4), accessories: mounts, about: T('رؤية ليلية لـ 30 متر، بتتحمل المطر', 'Night vision to 30 m, weatherproof') })
  product('b8', 'NV-B8Z', 'كاميرا خارجية 8 ميغا بعدسة زوم', 'Outdoor zoom camera, 8 MP', 240, 150, 1.5, { glyph: 'bullet', isPublic: true, outdoor: true, watts: 12, warrantyMonths: 36, cover: eye(3840, 31, 105, 60, 8), accessories: mounts, about: T('للمداخل ولوحات السيارات من بعيد', 'For gates and number plates from a distance') })
  product('d4', 'NV-D4', 'كاميرا داخلية دوم 4 ميغا', 'Indoor dome, 4 MP', 85, 50, 1, { glyph: 'dome', isPublic: true, watts: 6, warrantyMonths: 36, cover: eye(2560, 100, 100, 20, 4), about: T('صغيرة وهادية، مع ميكروفون', 'Small and discreet, with a microphone') })
  product('f12', 'NV-F12', 'كاميرا بانوراما 12 ميغا', 'Panoramic camera, 12 MP', 380, 240, 1.2, { glyph: 'fisheye', isPublic: true, watts: 11, warrantyMonths: 36, cover: eye(4000, 360, 360, 9, 10), about: T('كاميرا وحدة بتشوف كل الغرفة', 'One camera that sees the whole room') })
  product('ptz', 'NV-P25', 'كاميرا متحركة زوم 25×', 'Moving camera, 25× zoom', 950, 610, 3, { glyph: 'ptz', outdoor: true, watts: 25, warrantyMonths: 24, cover: eye(2560, 3, 58, 120, 6), accessories: mounts })
  const spare = [{ productId: 'ups', standard: true }]
  product('nvr8', 'NV-R8P', 'جهاز تسجيل 8 كاميرات', 'Recorder for 8 cameras', 260, 165, 2, { glyph: 'recorder', kind: 'node', isPublic: true, warrantyMonths: 36, recorder: { channels: 8, mbps: 80, bays: 2 }, poe: { ports: 8, watts: 110 }, accessories: spare, about: T('بيشغّل الكاميرات من نفس الكابل', 'Powers the cameras through the same cable') })
  product('nvr16', 'NV-R16P', 'جهاز تسجيل 16 كاميرا', 'Recorder for 16 cameras', 480, 310, 2.5, { glyph: 'recorder', kind: 'node', isPublic: true, warrantyMonths: 36, recorder: { channels: 16, mbps: 160, bays: 2 }, poe: { ports: 16, watts: 200 }, accessories: spare })
  product('nvr32', 'NV-R32', 'جهاز تسجيل 32 كاميرا', 'Recorder for 32 cameras', 890, 590, 3, { glyph: 'recorder', kind: 'node', warrantyMonths: 36, recorder: { channels: 32, mbps: 320, bays: 4 }, accessories: spare })
  for (const [tb, price, cost] of [[4, 120, 84], [8, 210, 150], [12, 330, 240]]) product(`hdd${tb}`, `HD-${tb}T`, `قرص تسجيل ${tb} تيرا`, `Recording disk, ${tb} TB`, price, cost, 0.1, { kind: 'drive', tb, warrantyMonths: 36 })
  product('sw8', 'NW-S8P', 'سويتش 8 منافذ مع طاقة', '8-port powered switch', 180, 112, 0.8, { system: 'network', glyph: 'switch', kind: 'node', supplierId: 'wires', poe: { ports: 8, watts: 120 }, warrantyMonths: 36 })
  product('sw24', 'NW-S24P', 'سويتش 24 منفذ مع طاقة', '24-port powered switch', 520, 345, 1.5, { system: 'network', glyph: 'switch', kind: 'node', supplierId: 'wires', poe: { ports: 24, watts: 370 }, warrantyMonths: 36 })
  product('rack', 'NW-RK9', 'خزانة أجهزة 9U', 'Wall cabinet, 9U', 160, 98, 2, { system: 'network', glyph: 'rack', kind: 'node', supplierId: 'wires', warrantyMonths: 12 })
  product('ap', 'NW-AP6', 'نقطة واي فاي', 'Wi-Fi access point', 165, 104, 0.8, { system: 'network', glyph: 'wifi', supplierId: 'wires', isPublic: true, watts: 13, cover: eye(0, 360, 360, 15, 0) })
  product('reader', 'EN-RD', 'قارئ بطاقات ورمز', 'Card and code reader', 130, 80, 0.8, { system: 'access', glyph: 'reader', supplierId: 'entry', outdoor: true })
  product('lock', 'EN-ML', 'قفل مغناطيسي', 'Magnetic lock', 95, 57, 1.2, { system: 'access', glyph: 'lock', supplierId: 'entry' })
  product('exit', 'EN-XB', 'زر خروج', 'Exit button', 22, 11, 0.4, { system: 'access', glyph: 'button', supplierId: 'entry' })
  product('contact', 'AL-DC', 'حساس فتح باب', 'Door contact', 18, 8, 0.4, { system: 'intrusion', glyph: 'contact', supplierId: 'entry' })
  product('doorkit', '', 'باب بقارئ وقفل', 'Controlled door', 0, 0, 0.5, { system: 'access', glyph: 'door', kind: 'kit', supplierId: 'entry', isPublic: true, about: T('قارئ وقفل وزر خروج وحساس', 'Reader, lock, exit button and contact'), parts: ['reader', 'lock', 'exit', 'contact'].map(productId => ({ productId, qty: 1 })) })
  product('acp', 'EN-C4', 'لوحة تحكم 4 أبواب', '4-door controller', 340, 215, 3, { system: 'access', glyph: 'panel', kind: 'node', supplierId: 'entry', isPublic: true })
  product('intercom', 'EN-IC', 'إنتركم بكاميرا', 'Video intercom', 420, 270, 2, { system: 'access', glyph: 'intercom', supplierId: 'entry', outdoor: true, watts: 10, cover: eye(1920, 95, 95, 5, 2) })
  product('alp', 'AL-P16', 'لوحة إنذار', 'Alarm panel', 210, 130, 2.5, { system: 'intrusion', glyph: 'panel', kind: 'node', supplierId: 'entry', isPublic: true })
  product('motion', 'AL-M12', 'حساس حركة', 'Motion sensor', 45, 22, 0.6, { system: 'intrusion', glyph: 'motion', supplierId: 'entry', isPublic: true, cover: eye(0, 110, 110, 12, 0) })
  product('siren', 'AL-SR', 'صفارة خارجية', 'Outdoor siren', 65, 36, 0.8, { system: 'intrusion', glyph: 'siren', supplierId: 'entry', outdoor: true })
  product('keypad', 'AL-KP', 'لوحة أرقام', 'Keypad', 80, 46, 0.6, { system: 'intrusion', glyph: 'keypad', supplierId: 'entry' })
  product('smoke', 'FR-SM', 'حساس دخان', 'Smoke detector', 38, 19, 0.5, { system: 'fire', glyph: 'smoke', supplierId: 'entry', cover: eye(0, 360, 360, 7, 0) })
  product('call', 'FR-CP', 'زر حريق', 'Fire call point', 42, 21, 0.6, { system: 'fire', glyph: 'callpoint', supplierId: 'entry' })
  product('speaker', 'AU-S6', 'سماعة سقف', 'Ceiling speaker', 75, 42, 0.7, { system: 'audio', glyph: 'speaker', supplierId: 'wires', cover: eye(0, 360, 360, 5, 0) })

  const cable = (id: string, ar: string, en: string, perM: number, costPerM: number, hoursPer100m: number, max: number, systems: CableType['systems']) => store.put<CableType>('cables', { id, companyId: cid, name: T(ar, en), supplierId: 'wires', active: true, perM: usd(perM), costPerM: usd(costPerM), hoursPer100m, maxLength: max * 1000, systems })
  cable('cat6', 'كابل شبكة Cat6', 'Cat6 network cable', 1.1, 0.5, 6, 90, ['video', 'network'])
  cable('access', 'كابل تحكم 6 أسلاك', '6-core control cable', 1.4, 0.65, 6, 150, ['access'])
  cable('alarm', 'كابل إنذار 4 أسلاك', '4-core alarm cable', 0.8, 0.3, 5, 300, ['intrusion', 'fire'])
  cable('sound', 'كابل سماعات', 'Speaker cable', 0.9, 0.4, 5, 100, ['audio'])
  const plan = (id: string, ar: string, en: string, aar: string, aen: string, perMonth: number, costPerMonth: number) => store.put<CarePlan>('care', { id, companyId: cid, name: T(ar, en), about: T(aar, aen), active: true, perMonth: usd(perMonth), costPerMonth: usd(costPerMonth) })
  plan('monitor', 'مراقبة عن بعد 24/7', 'Remote monitoring, 24/7', 'فريق بيتابع الإنذارات وبيتصل فيك', 'A team watches alarms and calls you', 45, 21)
  plan('service', 'عقد صيانة', 'Maintenance plan', 'زيارتين بالسنة وتحديث الأجهزة', 'Two visits a year and device updates', 25, 9)

  // ---------- customers and visits ----------
  const people: [string, string, string, Stage, string | null, number][] = [
    ['c1', 'سوبرماركت الريف', 'referral', 'quoted', 'sales1', -7], ['c2', 'شركة أفق للمحاسبة', 'website', 'won', 'sales1', -34], ['c3', 'عائلة الحداد', 'instagram', 'measured', 'sales1', -3], ['c4', 'Bright Dental', 'website', 'quoted', 'sales2', -11],
    ['c5', 'مستودعات الميناء', 'referral', 'won', 'sales2', -118], ['c6', 'مدرسة النخيل', 'referral', 'won', 'sales1', -80], ['c7', 'Cedar Café', 'instagram', 'lost', 'sales2', -46], ['c8', 'صيدلية الشفاء', 'website', 'lead', null, -1], ['c9', 'فيلا عبود', 'phone', 'contacted', 'sales1', -2],
  ]
  people.forEach(([id, name, source, stage, ownerId, d], n) => store.put<Customer>('customers', {
    id, companyId: cid, name, source, stage, ownerId, createdAt: at(d).toISOString(), phone: `+1 555 03${pad(n + 10)}`, email: `${id}@example.com`, address: `شارع ${n + 5}، بناية ${n * 3 + 2}`,
    notes: n === 0 ? [{ at: at(-6).toISOString(), by: 'زين', text: 'صار عندهم سرقتين من المخزن، بدهم صورة واضحة للوجوه عند الكاشير.' }] : [],
  }))
  const openDay = (d: number) => { while (company.settings.daysOff.includes(addDays(now, d).getDay())) d++; return dayOf(addDays(now, d)) }
  const visit = (id: string, customerId: string, userId: string | null, kind: Appointment['kind'], d: number, time: string, status: Appointment['status'], note = '') => store.put<Appointment>('appointments', { id, companyId: cid, customerId, userId, kind, start: `${openDay(d)}T${time}`, mins: 90, status, note })
  visit('v1', 'c9', 'sales1', 'measure', 0, '11:00', 'confirmed', 'فيلا طابقين مع حديقة'); visit('v2', 'c2', 'workshop', 'install', 0, '09:00', 'confirmed', 'تركيب كاميرات الممر'); visit('v3', 'c8', null, 'measure', 1, '10:30', 'requested', 'طلب من الموقع'); visit('v4', 'c4', 'sales2', 'visit', 2, '13:00', 'confirmed')

  // ---------- surveys, quotes and orders ----------
  const cat = readCatalog(store, cid)
  const ctxAt = (d: Date): Ctx => ({ store, now: d, demo: true, company: store.get<Company>('companies', cid), log() {} })
  const survey = (id: string, customerId: string, name: string, d: number, design: Design): Survey => {
    const customer = store.get<Customer>('customers', customerId)!
    const v = newSurvey(ctxAt(at(d)), customer, name, customer.address, design)
    store.del('surveys', v.id)
    return store.put<Survey>('surveys', { ...v, id, updatedBy: store.get<User>('users', customer.ownerId ?? '')?.name ?? customer.name })
  }
  const byHand = (room: string, input: LineInput, qty = 1, status: Line['status'] = 'included'): Omit<Line, 'calc'> => ({ id: randomId(), room, qty, status, note: '', input })
  type State = 'draft' | 'sent' | 'viewed' | 'declined' | 'approved'
  const quote = (customerId: string, d: number, lines: Omit<Line, 'calc'>[], state: State, opts: { discount?: number; id?: string; token?: string; survey?: Survey } = {}): Quote => {
    const customer = store.get<Customer>('customers', customerId)!
    const q = draftQuote(ctxAt(at(d)), customerId, customer.ownerId!, lines.map(l => ({ ...l, calc: priceLine(cat, l.input as LineInput) })))
    q.id = opts.id ?? q.id; q.token = opts.token ?? q.token
    const v = q.versions[0]
    v.discount = { kind: 'pct', value: opts.discount ?? 0 }
    if (state !== 'draft') Object.assign(v, { status: state === 'viewed' ? 'sent' : state, sentAt: at(d, 12).toISOString(), validUntil: dayOf(addDays(at(d), 14)) })
    if (state !== 'draft' && state !== 'sent') Object.assign(v, { viewedAt: at(d, 17).toISOString(), views: 3 })
    if (state === 'declined') Object.assign(v, { decidedAt: at(d + 3).toISOString(), reason: 'أجّلنا المشروع للسنة الجاي' })
    if (state === 'approved') Object.assign(v, { decidedAt: at(d + 2).toISOString(), signedBy: customer.name, picked: v.lines.filter(l => l.status === 'optional').map(l => l.id) })
    if (opts.survey) {
      const { floors, days, hours } = opts.survey
      store.put<Survey>('surveys', { ...opts.survey, quoteIds: [q.id] })
      store.put<Snapshot>('snapshots', { id: `${q.id}v1`, companyId: cid, quoteId: q.id, n: 1, surveyId: opts.survey.id, name: opts.survey.name, design: { floors, days, hours } })
    }
    return store.put('quotes', q)
  }
  const order = (q: Quote, d: number, stage: OrderStage, paid: number) => {
    const v = q.versions[0], totals = versionTotals(v), when = at(d)
    store.put<Order>('orders', {
      id: randomId(), companyId: cid, number: nextNumber(ctxAt(when), 'O'), quoteId: q.id, versionN: 1, customerId: q.customerId, ownerId: q.ownerId, createdAt: when.toISOString(), stage,
      history: [{ at: when.toISOString(), by: v.signedBy!, stage: 'confirmed' }], lines: v.lines, totals, currency: 'USD', due: dayOf(addDays(when, 21)), workNote: '',
      payments: paid ? [{ id: randomId(), at: when.toISOString(), amount: Math.round((totals.total * paid) / 100), method: 'transfer', by: 'سلمى' }] : [],
    })
  }
  const all = { cameras: true, doors: true, alarm: true }
  const installs = (v: Survey, f: (n: number) => InstallStatus, d: number, live: number) => v.floors.flatMap(x => x.devices).forEach((x, n) => {
    const status = f(n)
    store.put<Install>('installs', {
      id: randomId(), companyId: cid, surveyId: v.id, deviceId: x.id, status, by: 'فادي', at: at(d).toISOString(), installedAt: status === 'live' ? dayOf(at(live)) : '', note: status === 'issue' ? 'الجدار بيتون، بدنا ماسورة خارجية' : '',
      serial: status === 'live' ? `NG${4100 + n * 37}` : '', ip: status === 'live' && cat.products.find(p => p.id === x.productId)?.cover?.px ? `10.0.20.${20 + n}` : '',
    })
  })

  const depot = survey('s5', 'c5', 'مستودع الرصيف 4', -112, suggest('warehouse', 1, cat, { cameras: true, doors: true, alarm: false }, 'ar', randomId))
  order(quote('c5', -110, surveyLines(depot, cat), 'approved', { discount: 5, survey: depot }), -108, 'installed', 100)
  installs(depot, () => 'live', -88, -88)
  const school = [byHand('المدخل', { type: 'device', productId: 'b8', accessories: { jbox: 1 } }, 2), byHand('الممرات', { type: 'device', productId: 'd4', accessories: {} }, 9), byHand('غرفة الإدارة', { type: 'recorder', productId: 'nvr16', accessories: { ups: 1 }, days: 21, hours: 24, cameras: 11, mbps: 52, driveId: '' }), byHand('الممرات', { type: 'cable', cableId: 'cat6', length: 410_000, runs: 11 }), byHand('', { type: 'care', careId: 'service', months: 12 })]
  order(quote('c6', -72, school, 'approved', { discount: 8 }), -70, 'installed', 100)
  const office = survey('s2', 'c2', 'المكتب الرئيسي', -30, suggest('office', 1, cat, all, 'ar', randomId))
  order(quote('c2', -27, surveyLines(office, cat), 'approved', { survey: office }), -14, 'making', 50)
  installs(office, n => (['live', 'live', 'mounted', 'cabled', 'issue', 'live', 'cabled', 'mounted'] as const)[n] ?? 'planned', -1, -2)

  const shopDesign = suggest('shop', 1.1, cat, all, 'ar', randomId)
  const zoom = newDevice(shopDesign, cat.products.find(p => p.id === 'b8')!, { x: 17_200, y: 11_100 }, randomId())
  shopDesign.floors[0].devices.push({ ...zoom, angle: 180, fov: 60, optional: true, goal: { level: 'identify', distance: 8000 } })
  shopDesign.floors[0].cables.push({ id: randomId(), cableId: 'cat6', from: zoom.id, to: shopDesign.floors[0].devices.find(d => d.productId.startsWith('nvr'))!.id, points: [{ x: 17_200, y: 10_120 }], extra: 0 })
  const shop = survey('s1', 'c1', 'الفرع الرئيسي', -6, shopDesign)
  quote('c1', -3, [...surveyLines(shop, cat), byHand('', { type: 'care', careId: 'monitor', months: 12 }, 1, 'optional')], 'viewed', { discount: 5, id: 'q1', token: 'demoquote', survey: shop })
  store.put<Share>('shares', { id: 'demoplan', companyId: cid, surveyId: 's1', name: 'مهندس السوبرماركت', mode: 'comment', expires: dayOf(addDays(now, 30)), createdAt: at(-4).toISOString(), by: 'زين', openedAt: at(-3).toISOString() })
  store.put<Share>('shares', { id: 'democrew', companyId: cid, surveyId: 's2', name: 'فريق تمديد خارجي', mode: 'work', expires: dayOf(addDays(now, 30)), createdAt: at(-9).toISOString(), by: 'زين', openedAt: '' })
  const comment = (surveyId: string, floorId: string, x: number, y: number, by: string, guest: boolean, text: string, d: number) => store.put<Comment>('comments', { id: randomId(), companyId: cid, surveyId, floorId, x, y, by, guest, text, at: at(d).toISOString(), done: false })
  comment('s1', shop.floors[0].id, 9_000, 9_000, 'مهندس السوبرماركت', true, 'الكاشير رح ينتقل متر لليمين، الكاميرا لازم تضل شايفة الدرج.', -3)
  comment('s2', office.floors[0].id, 18_500, 12_500, 'فادي', false, 'السقف مستعار هون، التمديد سهل.', -2)
  const photo = (surveyId: string, deviceId: string, note: string, data: string, d: number) => store.put<Photo>('photos', { id: randomId(), companyId: cid, surveyId, deviceId, note, data, by: 'زين', at: at(d).toISOString(), plan: false })
  photo('s1', shop.floors[0].devices[0].id, 'فوق الباب الرئيسي، بدها سلم 3 متر', GATE, -6); photo('s2', '', 'خزانة الشبكة، في مكان لجهاز التسجيل', RACK, -29)

  // A half-finished survey, with mistakes for the review to find.
  const house = suggest('house', 1, cat, { cameras: true, doors: false, alarm: true }, 'ar', randomId)
  const f = house.floors[0]
  f.devices[0].goal = { level: 'identify', distance: 9000 }
  f.cables = f.cables.filter(c => c.from !== f.devices[3].id)
  survey('s3', 'c3', 'بيت الحداد', -1, house)
  const clinic = [byHand('Reception', { type: 'device', productId: 'd4', accessories: {} }, 3), byHand('Entrance', { type: 'device', productId: 'doorkit', accessories: {} }), byHand('Entrance', { type: 'device', productId: 'acp', accessories: {} }), byHand('Back office', { type: 'recorder', productId: 'nvr8', accessories: { ups: 1 }, days: 30, hours: 12, cameras: 3, mbps: 12, driveId: '' })]
  quote('c4', -8, clinic, 'sent')
  quote('c7', -42, [byHand('', { type: 'device', productId: 'f12', accessories: {} }, 2)], 'declined')
}
