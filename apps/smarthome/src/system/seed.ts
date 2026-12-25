import {
  DEFAULT_SETTINGS, addDays, computeTotals, dayOf, draftQuote, nextNumber, pad, randomId,
  type Appointment, type Company, type Ctx, type Customer, type Line, type LineStatus, type Order, type OrderStage, type Purchase, type Stage, type Store, type Supplier, type Text, type User,
} from '@sys/core'
import { NO_HOURS, PHASE, PHASES, type Bundle, type Effect, type Item, type Look, type Phase, type Plan, type Rates, type Tech, type Trade } from './catalog'
import { partsOf, priceLine, soldHours } from './engine'
import type { LineInput } from './input'
import { EMPTY_RATES, readCatalog } from './methods'
import type { Change, Device, Review, Stock, StockMove, Task, Ticket, Time } from './records'

const T = (ar: string, en: string): Text => ({ ar, en })
export const TRADES: Omit<Trade, 'companyId'>[] = [
  { id: 'screens', name: T('شاشات وسينما', 'Screens and cinema'), color: '#7a4bd1', order: 1 }, { id: 'sound', name: T('صوت', 'Sound'), color: '#d1487a', order: 2 },
  { id: 'light', name: T('إضاءة', 'Lighting'), color: '#c07a00', order: 3 }, { id: 'climate', name: T('تكييف وستائر', 'Climate and shades'), color: '#1c7fa6', order: 4 },
  { id: 'guard', name: T('أمان ودخول', 'Security and entry'), color: '#b3452b', order: 5 }, { id: 'net', name: T('شبكة وتحكم', 'Network and control'), color: '#2d7a4f', order: 6 },
]

export function seedDemo(store: Store, now: Date) {
  const cid = 'demo'
  const at = (d: number, h = 10) => { const x = addDays(now, d); x.setHours(h, 15, 0, 0); return x }
  const company: Company = {
    id: cid, companyId: cid, slug: 'demo', name: T('بيت النبض', 'Pulse House'), active: true, createdAt: at(-240).toISOString(), counters: {},
    settings: {
      ...DEFAULT_SETTINGS, taxPct: 10, phone: '+1 555 0100', email: 'hello@example.com', address: T('شارع المعرض 40', '40 Showroom Street'), depositPct: 40, validDays: 21, closeHour: 18,
      intro: T('شغّل غرفة غرفة وشوف كم بتكلّف: ضو وصوت وشاشات وأمان، من التصميم للتركيب.', 'Switch it on room by room and see the cost: light, sound, screens and security, designed and installed.'),
      terms: T('الدفعة الأولى قبل طلب الأجهزة. أي تعديل بعد التوقيع بيوصلك كطلب تغيير بسعره قبل ما ننفذه. كفالة الأجهزة من تاريخ التركيب.', 'The first payment is due before we order equipment. Any change after signing reaches you as a priced change order before we carry it out. Equipment warranty runs from the installation date.'),
    },
  }
  const other: Company = { ...company, id: 'nova', companyId: 'nova', slug: 'nova', name: T('نوفا للأنظمة', 'Nova Systems'), createdAt: at(-20).toISOString(), counters: {}, settings: { ...DEFAULT_SETTINGS } }
  store.put('companies', company)
  store.put('companies', other)
  store.put<Rates>('rates', { ...EMPTY_RATES, id: 'nova', companyId: 'nova' })

  // No passwords in the demo: people enter by picking a role, and an empty hash never matches a login.
  const user = (id: string, name: string, role: User['role'], maxDiscountPct: number, companyId = cid) =>
    store.put<User>('users', { id, companyId, name, email: `${id}@example.com`, hash: '', role, active: true, maxDiscountPct })
  user('owner', 'رنا', 'owner', 100)
  user('manager', 'سامر', 'manager', 25)
  user('sales1', 'ليلى', 'sales', 10)
  user('sales2', 'كريم', 'sales', 10)
  user('workshop', 'يزن', 'workshop', 0)
  user('tech2', 'دانا', 'workshop', 0)
  user('platform', 'إدارة المنصة', 'platform', 0, 'platform')
  user('nova1', 'نور', 'owner', 100, 'nova')

  const supplier = (id: string, name: string, contact: string, nr: string, leadDays: number) =>
    store.put<Supplier>('suppliers', { id, companyId: cid, name, contact, phone: `+1 555 01${nr}`, email: `${id}@example.com`, leadDays })
  supplier('avworks', 'AV Works Trading', 'Dana', '41', 7)
  supplier('daw', 'ضو للكهربائيات', 'ماهر', '42', 5)
  supplier('netline', 'Netline Supply', 'Sam', '43', 3)

  for (const t of TRADES) store.put<Trade>('trades', { ...t, companyId: cid })
  store.put<Rates>('rates', {
    id: cid, companyId: cid, marginPct: 35,
    labour: { design: { price: 9500, cost: 5200 }, install: { price: 6500, cost: 3200 }, program: { price: 11000, cost: 6000 }, manage: { price: 8000, cost: 4500 } },
    extras: [
      { id: 'cables', name: T('كبلات وقطع صغيرة', 'Cables and small parts'), on: 'equipment', pct: 4, costPct: 5 },
      { id: 'shipping', name: T('شحن الأجهزة', 'Equipment shipping'), on: 'equipment', pct: 2, costPct: 2.5 },
    ],
    schedule: [{ name: T('عند وصول الأجهزة', 'When equipment arrives'), pct: 60, stage: 'making' }, { name: T('عند التسليم', 'On handover'), pct: 40, stage: 'installed' }],
  })

  // ---------- invented equipment ----------
  const h = (install = 0, program = 0, design = 0, manage = 0) => ({ ...NO_HOURS, install, program, design, manage })
  const item = (id: string, tradeId: string, look: Look, supplierId: string, ar: string, en: string, brand: string, sku: string, price: number, cost: number, hours: Item['hours'], tech: Partial<Tech> = {}, tracked = true, warrantyMonths = 24) =>
    store.put<Item>('items', {
      id, companyId: cid, tradeId, look, supplierId, name: T(ar, en), about: T('', ''), brand, sku, price: price * 100, cost: cost * 100, hours, tracked, warrantyMonths, active: true,
      tech: { watts: 0, units: 0, unitsOut: 0, ports: 0, portsOut: 0, poe: 0, poeOut: 0, ...tech },
    })
  item('tv65', 'screens', 'screen', 'avworks', 'شاشة 65 إنش', '65-inch screen', 'Vistora', 'VX-65', 1150, 790, h(1.5, 0.25), { watts: 140, ports: 1 })
  item('tv85', 'screens', 'screen', 'avworks', 'شاشة 85 إنش', '85-inch screen', 'Vistora', 'VX-85', 2450, 1720, h(2.5, 0.25), { watts: 240, ports: 1 })
  item('projector', 'screens', 'projector', 'avworks', 'بروجكتر ليزر 4K', '4K laser projector', 'Lumenar', 'LP-4', 3900, 2750, h(3, 1, 1), { watts: 360, ports: 1 })
  item('canvas', 'screens', 'screen', 'avworks', 'شاشة عرض ثابتة 120 إنش', '120-inch fixed projection screen', 'Lumenar', 'FS-120', 980, 610, h(2), {}, false, 24)
  item('player', 'screens', 'hub', 'avworks', 'مشغّل أفلام وبث', 'Film and streaming player', 'Vistora', 'P-2', 420, 280, h(0.5, 0.5), { watts: 25, units: 1, ports: 1 })
  item('confbar', 'screens', 'camera', 'avworks', 'كاميرا وصوت لاجتماعات الفيديو', 'Video meeting bar', 'Vistora', 'MB-1', 1650, 1130, h(1, 1), { watts: 40, ports: 1 })
  item('ceiling', 'sound', 'ceiling', 'avworks', 'سماعة سقف', 'Ceiling speaker', 'Tarnel', 'C6', 135, 78, h(0.75), {}, false, 60)
  item('garden', 'sound', 'speaker', 'avworks', 'سماعة خارجية', 'Outdoor speaker', 'Tarnel', 'G6', 210, 126, h(1), {}, false, 36)
  item('tower', 'sound', 'speaker', 'avworks', 'سماعة سينما', 'Cinema speaker', 'Tarnel', 'T9', 540, 345, h(1), {}, false, 60)
  item('sub', 'sound', 'speaker', 'avworks', 'صب ووفر', 'Subwoofer', 'Tarnel', 'S12', 690, 440, h(0.75), { watts: 180 }, true, 36)
  item('zoneamp', 'sound', 'amp', 'avworks', 'مضخم صوت لغرفتين', 'Two-room amplifier', 'Tarnel', 'A2', 580, 385, h(0.5, 0.5), { watts: 120, units: 1, ports: 1 })
  item('receiver', 'sound', 'amp', 'avworks', 'رسيفر سينما 7.1', '7.1 cinema receiver', 'Tarnel', 'R71', 1350, 930, h(1, 1.5), { watts: 420, units: 3, ports: 1 })
  item('dimmer', 'light', 'light', 'daw', 'مفتاح إضاءة ذكي', 'Smart dimmer', 'Halvor', 'D1', 88, 49, h(0.4, 0.1), { watts: 1 }, false, 36)
  item('keypad', 'light', 'keypad', 'daw', 'لوحة أزرار مشاهد', 'Scene keypad', 'Halvor', 'K4', 195, 118, h(0.5, 0.5), { watts: 1 }, false, 36)
  item('motion', 'light', 'sensor', 'daw', 'حساس حركة وضو', 'Motion and light sensor', 'Halvor', 'M1', 72, 38, h(0.3, 0.1), {}, false, 24)
  item('shade', 'climate', 'shade', 'daw', 'موتور ستارة', 'Shade motor', 'Halvor', 'SM-2', 310, 198, h(1, 0.25), { watts: 35 }, true, 60)
  item('thermo', 'climate', 'climate', 'daw', 'ثرموستات ذكي', 'Smart thermostat', 'Halvor', 'TH-1', 185, 112, h(0.75, 0.25), { watts: 2 })
  item('camera', 'guard', 'camera', 'netline', 'كاميرا خارجية 4K', '4K outdoor camera', 'Oculis', 'OC-8', 260, 158, h(1.25, 0.25), { ports: 1, poe: 13 })
  item('doorbell', 'guard', 'doorbell', 'netline', 'جرس باب بكاميرا', 'Video doorbell', 'Oculis', 'DB-2', 240, 145, h(0.75, 0.25), { ports: 1, poe: 7 })
  item('lock', 'guard', 'lock', 'netline', 'قفل باب ذكي', 'Smart door lock', 'Oculis', 'LK-1', 330, 212, h(1, 0.25))
  item('recorder', 'guard', 'hub', 'netline', 'مسجّل كاميرات 8 قنوات', '8-channel recorder', 'Oculis', 'NVR-8', 520, 340, h(0.75, 0.75), { watts: 45, units: 1, ports: 1 })
  item('ap', 'net', 'wifi', 'netline', 'نقطة واي فاي سقفية', 'Ceiling Wi-Fi point', 'Packetry', 'W7', 215, 134, h(0.75, 0.25), { ports: 1, poe: 18 })
  item('switch24', 'net', 'switch', 'netline', 'سويتش 24 منفذ PoE', '24-port PoE switch', 'Packetry', 'S24P', 640, 425, h(0.5, 0.75), { watts: 60, units: 1, portsOut: 24, poeOut: 250 })
  item('switch8', 'net', 'switch', 'netline', 'سويتش 8 منافذ PoE', '8-port PoE switch', 'Packetry', 'S8P', 210, 132, h(0.25, 0.25), { watts: 20, units: 1, portsOut: 8, poeOut: 70 })
  item('router', 'net', 'hub', 'netline', 'راوتر وجدار حماية', 'Router and firewall', 'Packetry', 'R1', 380, 248, h(0.5, 1), { watts: 20, units: 1, ports: 1 })
  item('rack', 'net', 'rack', 'netline', 'خزانة أجهزة 18U', '18U equipment rack', 'Packetry', 'RK18', 460, 290, h(2, 0, 0.5), { unitsOut: 18 }, false, 24)
  item('brain', 'net', 'hub', 'netline', 'وحدة تحكم بالبيت', 'Home controller', 'Halvor', 'HC-3', 890, 605, h(0.5, 4, 1, 1), { watts: 15, units: 1, ports: 1 })
  item('panel', 'net', 'panel', 'netline', 'شاشة تحكم بالحيط 8 إنش', '8-inch wall panel', 'Halvor', 'WP-8', 480, 318, h(1, 0.75), { ports: 1, poe: 12 })

  const bundle = (id: string, tradeId: string, look: Look, effect: Effect, ar: string, en: string, aar: string, aen: string, parts: [string, number][], rooms: string[], discountPct = 0, isPublic = true) =>
    store.put<Bundle>('bundles', { id, companyId: cid, tradeId, look, effect, name: T(ar, en), about: T(aar, aen), parts: parts.map(([itemId, qty]) => ({ itemId, qty })), rooms, discountPct, active: true, isPublic })
  const homes = ['living', 'kitchen', 'bedroom', 'kids', 'cinema'], work = ['meeting', 'boss', 'training', 'reception', 'desks']
  bundle('blight', 'light', 'light', 'light', 'إضاءة ذكية', 'Smart lighting', 'مشاهد بكبسة: سهرة، شغل، نوم', 'Scenes at one touch: evening, work, sleep', [['dimmer', 4], ['keypad', 1], ['motion', 1]], [...homes, 'entrance', ...work, 'lobby'], 5)
  bundle('bmusic', 'sound', 'ceiling', 'sound', 'صوت بالسقف', 'Ceiling music', 'موسيقى بكل زاوية بلا أجهزة ظاهرة', 'Music in every corner with nothing on show', [['ceiling', 2], ['zoneamp', 1]], ['living', 'kitchen', 'bedroom', 'kids', 'reception', 'desks', 'boss'], 5)
  bundle('btv', 'screens', 'screen', 'screen', 'شاشة وتركيبها', 'Screen, fitted', 'شاشة 65 إنش عالحيط والكبلات مخفية', 'A 65-inch wall screen with hidden cables', [['tv65', 1]], ['living', 'bedroom', 'kitchen', 'kids', 'boss', 'reception'])
  bundle('bcinema', 'screens', 'projector', 'screen', 'سينما بيتية كاملة', 'Full home cinema', 'بروجكتر وشاشة 120 إنش وصوت 5.1', 'Projector, 120-inch screen and 5.1 sound', [['projector', 1], ['canvas', 1], ['tower', 5], ['sub', 1], ['receiver', 1], ['player', 1]], ['cinema'], 8)
  bundle('bmeet', 'screens', 'camera', 'screen', 'غرفة اجتماعات فيديو', 'Video meeting room', 'شاشة كبيرة وكاميرا وصوت بكبسة وحدة', 'Large screen, camera and sound on one button', [['tv85', 1], ['confbar', 1], ['panel', 1]], ['meeting', 'training'], 6)
  bundle('bshade', 'climate', 'shade', 'shade', 'ستائر بموتور', 'Motorised shades', 'بتفتح مع الصبح وبتسكّر بالحر', 'Open in the morning, close in the heat', [['shade', 2]], ['living', 'bedroom', 'kids', 'cinema', 'meeting', 'boss', 'training'])
  bundle('bclimate', 'climate', 'climate', 'climate', 'تحكم بالتكييف', 'Climate control', 'حرارة لكل غرفة، ومن الموبايل', 'A temperature for each room, from your phone', [['thermo', 1], ['motion', 1]], [...homes, ...work])
  bundle('bguard', 'guard', 'camera', 'guard', 'حماية المدخل', 'Entrance security', 'كاميرتين وجرس فيديو وقفل ذكي', 'Two cameras, a video doorbell and a smart lock', [['camera', 2], ['doorbell', 1], ['lock', 1], ['recorder', 1]], ['entrance', 'lobby'], 5)
  bundle('bwifi', 'net', 'wifi', 'wifi', 'واي فاي قوي', 'Strong Wi-Fi', 'نقطة سقفية بتغطي الغرفة وجيرانها', 'A ceiling point covering this room and the next', [['ap', 1]], [...homes, 'entrance', ...work, 'lobby'])
  bundle('bcore', 'net', 'rack', 'none', 'خزانة الشبكة والتحكم', 'Network and control rack', 'قلب النظام: شبكة وتحكم وخزانة مرتبة', 'The heart of the system: network, control and a tidy rack', [['rack', 1], ['router', 1], ['switch24', 1], ['brain', 1]], [], 5, false)

  const plan = (id: string, ar: string, en: string, aar: string, aen: string, monthly: number, cost: number, visitsPerYear: number, replyHours: number) =>
    store.put<Plan>('plans', { id, companyId: cid, name: T(ar, en), about: T(aar, aen), monthly: monthly * 100, cost: cost * 100, visitsPerYear, replyHours, active: true, isPublic: true })
  plan('basic', 'متابعة', 'Watch', 'مساعدة عن بعد وتحديثات', 'Remote help and updates', 25, 9, 1, 48)
  plan('plus', 'راحة بال', 'Peace of mind', 'زيارات دورية وأولوية بالرد', 'Regular visits and faster replies', 60, 26, 3, 12)
  plan('pro', 'أعمال', 'Business', 'للمكاتب: رد خلال ساعات الدوام', 'For offices: a reply within working hours', 145, 70, 6, 4)

  // ---------- customers, visits, quotes and projects ----------
  const cat = readCatalog(store, cid)
  const people: [string, string, string, Stage, string | null, number][] = [
    ['c1', 'هالة منصور', 'website', 'quoted', 'sales1', -8], ['c2', 'فيلا الخطيب', 'referral', 'won', 'sales1', -46], ['c3', 'عمر الصافي', 'showroom', 'measured', 'sales1', -5],
    ['c4', 'Maya Collins', 'website', 'quoted', 'sales2', -13], ['c5', 'عيادة الياسمين', 'referral', 'won', 'sales2', -80], ['c6', 'جود حداد', 'instagram', 'won', 'sales1', -120],
    ['c7', 'مكتب سند للمحاماة', 'referral', 'won', 'sales2', -30], ['c8', 'ريم شاهين', 'instagram', 'lost', 'sales2', -55], ['c9', 'بشار عيد', 'website', 'lead', null, -1], ['c10', 'Nora Beck', 'showroom', 'contacted', 'sales1', -2],
  ]
  people.forEach(([id, name, source, stage, ownerId, d], n) => store.put<Customer>('customers', {
    id, companyId: cid, name, source, stage, ownerId, createdAt: at(d).toISOString(), phone: `+1 555 02${pad(n + 10)}`, email: `${id}@example.com`,
    address: `شارع ${n + 3}، بناية ${n * 2 + 1}`, notes: n === 0 ? [{ at: at(-7).toISOString(), by: 'ليلى', text: 'البيت لسا عالعظم، فينا نمدد كبلات قبل الدهان.' }] : [],
  }))
  const openDay = (d: number) => { while (company.settings.daysOff.includes(addDays(now, d).getDay())) d++; return dayOf(addDays(now, d)) }
  const visit = (id: string, customerId: string, userId: string | null, kind: Appointment['kind'], d: number, time: string, status: Appointment['status'], note = '') =>
    store.put<Appointment>('appointments', { id, companyId: cid, customerId, userId, kind, start: `${openDay(d)}T${time}`, mins: 60, status, note })
  visit('v1', 'c3', 'sales1', 'measure', 0, '11:00', 'confirmed', 'بيت طابقين، مهتم بالصوت والكاميرات')
  visit('v2', 'c10', 'sales1', 'visit', 0, '15:00', 'confirmed')
  visit('v3', 'c9', null, 'measure', 1, '10:00', 'requested', 'طلب من الموقع')
  visit('v4', 'c2', 'workshop', 'install', 1, '09:00', 'confirmed', 'تكملة تركيب السينما')
  visit('v5', 'c7', 'tech2', 'install', 2, '13:00', 'confirmed')
  visit('v6', 'c6', 'workshop', 'visit', 3, '12:00', 'confirmed', 'طلب صيانة: جرس الباب')

  const ctxAt = (d: Date): Ctx => ({ store, now: d, demo: true, company: store.get<Company>('companies', cid), log() {} })
  const B = (bundleId: string): LineInput => ({ type: 'bundle', bundleId })
  const I = (itemId: string, owned = false): LineInput => ({ type: 'item', itemId, owned, hours: null })
  const P = (planId: string, months: number): LineInput => ({ type: 'plan', planId, months })
  const W = (title: string, phase: Phase, hours: number, tradeId = 'net'): LineInput => ({ type: 'work', title, phase, hours, tradeId })
  type L = [room: string, input: LineInput, qty?: number, status?: LineStatus]
  const lines = (ls: L[]): Line[] => ls.map(([room, input, qty = 1, status = 'included']) => ({ id: randomId(), room, qty, status, note: '', input, calc: priceLine(cat, input) }))
  const quote = (customerId: string, d: number, ls: L[], state: 'draft' | 'sent' | 'viewed' | 'declined' | 'approved', discount = 0, id = randomId(), token?: string, picked: string[] = []) => {
    const ctx = ctxAt(at(d))
    const q = draftQuote(ctx, customerId, store.get<Customer>('customers', customerId)!.ownerId!, lines(ls))
    q.id = id
    if (token) q.token = token
    const v = q.versions[0]
    v.discount = { kind: 'pct', value: discount }
    if (state !== 'draft') Object.assign(v, { status: state === 'viewed' ? 'sent' : state, sentAt: at(d, 12).toISOString(), validUntil: dayOf(addDays(at(d), 21)) })
    if (state !== 'draft' && state !== 'sent') Object.assign(v, { viewedAt: at(d, 17).toISOString(), views: 3 })
    if (state === 'declined') Object.assign(v, { decidedAt: at(d + 4).toISOString(), reason: 'أجّلنا المشروع للسنة الجاي' })
    if (state === 'approved') Object.assign(v, { decidedAt: at(d + 3).toISOString(), signedBy: store.get<Customer>('customers', customerId)!.name, picked })
    return store.put('quotes', q)
  }
  const order = (id: string, customerId: string, d: number, ls: L[], stage: OrderStage, paid: number, discount = 0, token?: string) => {
    const q = quote(customerId, d, ls, 'approved', discount, `q${id}`, token)
    const v = q.versions[0]
    const own = v.lines.filter(l => l.status !== 'optional')
    const totals = computeTotals(own.map(l => ({ ...l, unitPrice: l.calc.unitPrice, unitCost: l.calc.unitCost })), v.discount, v.rules)
    const when = at(d + 3)
    return store.put<Order>('orders', {
      id, companyId: cid, number: nextNumber(ctxAt(when), 'O'), quoteId: q.id, versionN: 1, customerId, ownerId: q.ownerId, createdAt: when.toISOString(),
      stage, history: [{ at: when.toISOString(), by: v.signedBy!, stage: 'confirmed' }, ...(stage === 'confirmed' ? [] : [{ at: at(Math.min(d + 24, -2)).toISOString(), by: 'سامر', stage }])],
      lines: own, totals, currency: 'USD', due: dayOf(addDays(when, stage === 'installed' ? 24 : 50)), workNote: '',
      payments: paid ? [{ id: randomId(), at: when.toISOString(), amount: Math.round((totals.total * paid) / 100), method: 'transfer', by: 'سامر' }] : [],
    })
  }
  const tasks = (o: Order, done: number, who: (string | null)[]) => {
    let i = 0
    const rooms = [...new Set(o.lines.map(l => l.room))]
    const all = PHASES.flatMap(phase => rooms.map(room => ({ phase, room, hours: soldHours(o.lines.filter(l => l.room === room))[phase] }))).filter(x => x.hours)
    for (const x of all) {
      const finished = i < all.length * done
      store.put<Task>('tasks', {
        ...x, id: randomId(), companyId: cid, orderId: o.id, title: T(`${PHASE[x.phase].ar}: ${x.room}`, `${PHASE[x.phase].en}: ${x.room}`), userId: who[i % who.length], due: finished ? '' : dayOf(addDays(now, 1 + (i % 9))),
        done: finished, doneAt: finished ? at(-6).toISOString() : '', doneBy: finished ? 'يزن' : '', note: '',
      })
      i++
    }
  }
  const time = (o: Order, rows: [string, Phase, number, number, string?][]) => {
    for (const [userId, phase, d, hours, note = ''] of rows) store.put<Time>('time', { id: randomId(), companyId: cid, orderId: o.id, userId, phase, day: dayOf(addDays(now, d)), mins: hours * 60, started: '', note, rate: cat.rates.labour[phase].cost })
  }
  let serial = 40210
  const devices = (o: Order, d: number | null, filled = 1) => {
    const all = o.lines.flatMap(line => partsOf(cat, line.input as LineInput).filter(p => p.item.tracked).flatMap(p => Array.from({ length: p.qty * line.qty }, () => ({ line, item: p.item }))))
    return all.map(({ line, item: x }, i) => {
      const on = d !== null && i < all.length * filled
      return store.put<Device>('devices', {
        id: randomId(), companyId: cid, orderId: o.id, customerId: o.customerId, lineId: line.id, itemId: x.id, name: x.name, model: `${x.brand} ${x.sku}`, look: x.look, room: line.room,
        serial: on ? `${x.sku.replace(/\W/g, '')}-${(serial += 137)}` : '', note: '', installedAt: on ? dayOf(addDays(now, d)) : '', warrantyMonths: x.warrantyMonths,
      })
    })
  }

  // A finished home with a service request.
  const home = order('o1', 'c6', -115, [['الصالون', B('btv')], ['الصالون', B('bmusic')], ['المدخل', B('bguard')], ['غرفة الأجهزة', I('switch8')], ['', P('plus', 12)]], 'installed', 100, 0, 'demohome')
  tasks(home, 1, ['workshop'])
  time(home, [['workshop', 'install', -92, 7], ['tech2', 'program', -91, 4], ['workshop', 'manage', -91, 1]])
  const placed = devices(home, -91)
  const bell = placed.find(d => d.itemId === 'doorbell')!
  store.put<Ticket>('tickets', { id: 't1', companyId: cid, number: nextNumber(ctxAt(at(-1)), 'S'), orderId: home.id, customerId: 'c6', ownerId: 'sales1', deviceId: bell.id, status: 'scheduled', userId: 'workshop', visitId: 'v6', covered: true, createdAt: at(-1).toISOString(), messages: [{ at: at(-1).toISOString(), from: 'customer', by: 'جود حداد', text: 'الجرس عم يرن بس الصورة ما عم تطلع عالموبايل.' }, { at: at(-1, 12).toISOString(), from: 'staff', by: 'ليلى', text: 'وصلنا، يزن رح يمر عليك. الزيارة ضمن الكفالة.' }] })

  const clinic = order('o2', 'c5', -76, [['الاستقبال', B('btv')], ['الاستقبال', B('bmusic')], ['العيادات', B('bclimate'), 4], ['المدخل', B('bguard')], ['غرفة الأجهزة', B('bcore')], ['', P('pro', 12)]], 'installed', 100, 4)
  tasks(clinic, 1, ['tech2'])
  time(clinic, [['tech2', 'install', -58, 8], ['tech2', 'install', -57, 6], ['workshop', 'program', -56, 9], ['workshop', 'design', -70, 2]])
  devices(clinic, -55)
  store.put<Ticket>('tickets', { id: 't2', companyId: cid, number: nextNumber(ctxAt(at(0)), 'S'), orderId: clinic.id, customerId: 'c5', ownerId: 'sales2', deviceId: null, status: 'open', userId: null, visitId: null, covered: true, createdAt: at(0, 8).toISOString(), messages: [{ at: at(0, 8).toISOString(), from: 'customer', by: 'عيادة الياسمين', text: 'بدنا نغيّر برنامج التكييف لأوقات الدوام الجديدة.' }] })

  // The project shown behind the customer link: installation under way, one change waiting for the customer.
  const villa = order('o3', 'c2', -42, [
    ['غرفة السينما', B('bcinema')], ['غرفة السينما', B('blight')], ['الصالون', B('btv')], ['الصالون', B('bmusic')], ['الصالون', B('blight')], ['الصالون', B('bshade')],
    ['المدخل', B('bguard')], ['غرفة الأجهزة', B('bcore')], ['غرفة الأجهزة', I('ap'), 3], ['غرفة النوم', B('bmusic'), 1, 'optional'], ['الحديقة', I('garden'), 4, 'optional'],
  ], 'making', 70, 5, 'demoproject')
  tasks(villa, 0.45, ['workshop', 'tech2'])
  time(villa, [['workshop', 'design', -34, 3, 'مخطط الكبلات'], ['workshop', 'install', -12, 8, 'تمديد كبلات'], ['tech2', 'install', -11, 8], ['workshop', 'install', -4, 6, 'تعليق الشاشة والسماعات'], ['tech2', 'program', -3, 3]])
  devices(villa, -4, 0.5)
  const option = store.get<{ id: string; companyId: string; versions: { lines: Line[] }[] }>('quotes', 'qo3')!.versions[0].lines.find(l => l.status === 'optional')!
  const tv = villa.lines.find(l => (l.input as { bundleId?: string }).bundleId === 'btv')!
  store.put<Change>('changes', {
    id: 'ch1', companyId: cid, orderId: villa.id, ownerId: 'sales1', number: nextNumber(ctxAt(at(-1)), 'C'), name: 'شاشة أكبر بالصالون وصوت بغرفة النوم', note: 'متل ما حكينا بالزيارة: منبدل شاشة الصالون بـ 85 إنش ومنضيف صوت لغرفة النوم.', status: 'sent',
    lines: [...lines([['الصالون', I('tv85')]]), { ...option, status: 'included' }], returns: [{ lineId: tv.id, qty: 1, title: tv.calc.title, room: tv.room }], feePct: 10, createdAt: at(-1).toISOString(), sentAt: at(-1, 12).toISOString(),
  })
  const bought = (o: Order, status: Purchase['status']) => {
    const by = new Map<string, Purchase['items']>()
    for (const l of o.lines) for (const m of l.calc.materials) {
      const list = by.get(m.supplierId) ?? [], same = list.find(x => x.label.en === m.label.en)
      same ? (same.qty += m.qty * l.qty) : list.push({ label: m.label, unit: m.unit, qty: m.qty * l.qty })
      by.set(m.supplierId, list)
    }
    for (const [supplierId, items] of by) store.put<Purchase>('purchases', { id: randomId(), companyId: cid, number: nextNumber(ctxAt(now), 'P'), orderId: o.id, supplierId, status, createdAt: at(-30).toISOString(), items })
  }
  bought(villa, 'received')

  const office = order('o4', 'c7', -24, [['الاجتماعات', B('bmeet')], ['الاجتماعات', B('blight')], ['المكاتب', I('ap'), 4], ['غرفة الأجهزة', B('bcore')], ['غرفة الأجهزة', W('نقل السيرفر القديم', 'install', 3)], ['', P('pro', 12)]], 'ordered', 40, 3)
  tasks(office, 0.1, ['tech2', null])
  time(office, [['tech2', 'design', -15, 2]])
  bought(office, 'ordered')

  quote('c1', -4, [
    ['الصالون', B('blight')], ['الصالون', B('bmusic')], ['الصالون', I('tv65', true)], ['المطبخ', B('bmusic'), 1, 'optional'], ['غرفة النوم', B('bshade')], ['غرفة النوم', B('bclimate')],
    ['المدخل', B('bguard')], ['غرفة الأجهزة', B('bcore')], ['غرفة الأجهزة', I('ap'), 2], ['', P('basic', 12), 1, 'optional'],
  ], 'viewed', 5, 'q1', 'demoquote')
  quote('c4', -9, [['Cinema room', B('bcinema')], ['Cinema room', B('bshade')], ['Living room', B('blight')]], 'sent')
  quote('c8', -48, [['الصالون', B('btv')], ['الصالون', B('blight')]], 'declined')
  // Its network is too small on purpose, so the engineering check has something to say.
  quote('c3', 0, [['المدخل', B('bguard')], ['الحديقة', I('camera'), 5], ['الصالون', B('bmusic')], ['غرفة الأجهزة', I('switch8')]], 'draft', 0, 'q3')
  store.put<Review>('reviews', { id: 'q1', companyId: cid, by: 'سامر', at: at(-4, 11).toISOString(), note: 'المنافذ والكهرباء كافيين، وفي مكان بالخزانة للتوسعة.', print: JSON.stringify(store.get<{ id: string; companyId: string; versions: { lines: Line[] }[] }>('quotes', 'q1')!.versions[0].lines.map(l => [l.room, l.qty, l.status, l.input])) })

  const stock = (itemId: string, place: string, qty: number, min: number) => store.put<Stock>('stock', { id: randomId(), companyId: cid, itemId, place, qty, min })
  stock('ceiling', 'المستودع', 14, 6); stock('dimmer', 'المستودع', 22, 10); stock('ap', 'المستودع', 2, 4); stock('camera', 'المستودع', 6, 3); stock('switch8', 'المستودع', 3, 2); stock('dimmer', 'سيارة يزن', 5, 4); stock('motion', 'سيارة يزن', 1, 3)
  store.put<StockMove>('stockMoves', { id: randomId(), companyId: cid, itemId: 'ap', place: 'المستودع', change: -3, orderId: villa.id, note: '', at: at(-5).toISOString(), by: 'يزن' })
  store.put<StockMove>('stockMoves', { id: randomId(), companyId: cid, itemId: 'dimmer', place: 'المستودع', change: 20, orderId: null, note: 'توريد جديد', at: at(-9).toISOString(), by: 'دانا' })
}
