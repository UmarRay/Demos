import {
  DEFAULT_SETTINGS, addDays, computeTotals, dayOf, draftQuote, nextNumber, pad, randomId,
  type Appointment, type Company, type Ctx, type Customer, type Line, type LineStatus, type Order, type OrderStage, type Stage, type Store, type Supplier, type Text, type User,
} from '@sys/core'
import type { Fabric, Grid, OptionGroup, Product } from './catalog'
import { defaultInput, priceLine } from './engine'
import type { LineInput } from './input'
import { readCatalog } from './methods'

const T = (ar: string, en: string): Text => ({ ar, en })
const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

/** Invented prices: a start fee plus a rate per square metre, rounded to whole dollars. */
const table = (group: string, start: number, rate: number, maxW: number, maxH: number): Grid => {
  const widths = range(600, maxW, 300), heights = range(900, maxH, 300)
  return { group, widths, heights, prices: heights.map(h => widths.map(w => Math.round(start + (rate * w * h) / 1e6) * 100)) }
}

export function seedDemo(store: Store, now: Date) {
  const cid = 'demo'
  const at = (d: number, h = 10) => { const x = addDays(now, d); x.setHours(h, 15, 0, 0); return x }
  const company: Company = {
    id: cid, companyId: cid, slug: 'demo', name: T('بيت البرادي', 'Baradi House'), active: true, createdAt: at(-200).toISOString(), counters: {},
    settings: {
      ...DEFAULT_SETTINGS, country: '', taxPct: 10, phone: '+1 555 0100', email: 'hello@example.com', address: T('شارع المعرض 12', '12 Showroom Street'),
      intro: T('برادي ورولات على مقاس شباكك، من القياس للتركيب.', 'Curtains and blinds made to your window, from measuring to fitting.'),
      terms: T('الدفعة الأولى قبل بداية التفصيل، والباقي يوم التركيب. القياس النهائي على مسؤوليتنا.', 'The deposit is due before we start making, the balance on fitting day. We are responsible for the final measurements.'),
      closeHour: 19,
    },
  }
  const noor: Company = { ...company, id: 'noor', companyId: 'noor', slug: 'noor', name: T('ستائر النور', 'Noor Curtains'), createdAt: at(-30).toISOString(), counters: {}, settings: { ...DEFAULT_SETTINGS } }
  store.put('companies', company)
  store.put('companies', noor)

  // No passwords in the demo: people enter by picking a role, and an empty hash never matches a login.
  const user = (id: string, name: string, role: User['role'], maxDiscountPct: number, companyId = cid) =>
    store.put<User>('users', { id, companyId, name, email: `${id}@example.com`, hash: '', role, active: true, maxDiscountPct })
  user('owner', 'رنا', 'owner', 100)
  user('manager', 'سامر', 'manager', 25)
  user('sales1', 'ليلى', 'sales', 10)
  user('sales2', 'كريم', 'sales', 10)
  user('workshop', 'أبو يوسف', 'workshop', 0)
  user('platform', 'إدارة المنصة', 'platform', 0, 'platform')
  user('noor1', 'نور', 'owner', 100, 'noor')

  const supplier = (id: string, name: string, contact: string, n: string, leadDays: number) =>
    store.put<Supplier>('suppliers', { id, companyId: cid, name, contact, phone: `+1 555 01${n}`, email: `${id}@example.com`, leadDays })
  supplier('blinds', 'North Blind Works', 'Dana', '41', 10)
  supplier('textile', 'مصنع النسيج الأول', 'ماهر', '42', 7)
  supplier('hardware', 'Rail & Track Co', 'Sam', '43', 4)

  const product = (p: Record<string, unknown> & { id: string }) => store.put('products', { companyId: cid, active: true, isPublic: true, minW: 400, minH: 500, ...p } as unknown as Product)
  product({
    id: 'curtain', kind: 'sewn', look: 'curtain', supplierId: 'hardware', name: T('برداية قماش تفصيل', 'Made-to-measure curtain'), about: T('قماش وكشكشة وبطانة على ذوقك', 'Your fabric, heading and lining'),
    maxW: 8000, maxH: 4000, hems: 250, sides: 200, trackPerM: 1400, trackCostPerM: 700,
    headings: [
      { id: 'wave', name: T('ويفي', 'Wave'), fullness: 2, making: 2200, makingCost: 1200 },
      { id: 'pinch', name: T('كسرة أمريكية', 'Pinch pleat'), fullness: 2.3, making: 2600, makingCost: 1500 },
      { id: 'eyelet', name: T('حلقات', 'Eyelet'), fullness: 1.8, making: 1800, makingCost: 1000 },
    ],
    linings: [
      { id: 'none', name: T('بدون بطانة', 'No lining'), perM: 0, costPerM: 0 },
      { id: 'standard', name: T('بطانة عادية', 'Standard lining'), perM: 700, costPerM: 350 },
      { id: 'blackout', name: T('بطانة تعتيم', 'Blackout lining'), perM: 1200, costPerM: 650 },
    ],
  })
  product({
    id: 'sheer', kind: 'sewn', look: 'sheer', supplierId: 'hardware', name: T('شيفون', 'Sheer curtain'), about: T('ضو ناعم وخصوصية بالنهار', 'Soft light and daytime privacy'),
    maxW: 8000, maxH: 4000, hems: 200, sides: 160, trackPerM: 1400, trackCostPerM: 700,
    headings: [{ id: 'wave', name: T('ويفي', 'Wave'), fullness: 2, making: 1800, makingCost: 950 }, { id: 'pinch', name: T('كسرة أمريكية', 'Pinch pleat'), fullness: 2.5, making: 2200, makingCost: 1300 }],
    linings: [],
  })
  product({ id: 'roller', kind: 'grid', look: 'roller', supplierId: 'blinds', name: T('رول', 'Roller blind'), about: T('بسيط ومرتب، شفاف أو تعتيم', 'Clean and simple, screen or blackout'), maxW: 3000, maxH: 3000, costPct: 55, grids: [table('A', 38, 24, 3000, 3000), table('B', 46, 33, 3000, 3000)] })
  product({ id: 'zebra', kind: 'grid', look: 'zebra', supplierId: 'blinds', name: T('زيبرا', 'Zebra blind'), about: T('تحكم بالضو بين السادة والشفاف', 'Slide between solid and sheer bands'), maxW: 2700, maxH: 2700, costPct: 55, grids: [table('A', 52, 36, 2700, 2700), table('B', 60, 45, 2700, 2700)] })
  product({ id: 'roman', kind: 'grid', look: 'roman', supplierId: 'blinds', name: T('رومان', 'Roman shade'), about: T('طيات قماش أنيقة', 'Soft fabric folds'), maxW: 2400, maxH: 2700, costPct: 58, grids: [table('A', 74, 48, 2400, 2700), table('B', 86, 60, 2400, 2700)] })
  product({ id: 'wood', kind: 'area', look: 'venetian', supplierId: 'blinds', name: T('شرائح خشب', 'Wooden venetian'), about: T('شرائح 50 مم بتتحرك بالضو', '50 mm tilting slats'), maxW: 2400, maxH: 2600, perM2: 9200, minM2: 1, costPct: 60 })

  const c = (id: string, ar: string, en: string, hex: string) => ({ id, name: T(ar, en), hex })
  const fabric = (f: Partial<Fabric> & { id: string }) => store.put<Fabric>('fabrics', { companyId: cid, active: true, group: 'A', supplierId: 'textile', productIds: [], colors: [], perM: 0, costPerM: 0, width: 1400, repeat: 0, railroad: false, name: T('', ''), ...f })
  fabric({ id: 'velvet', name: T('مخمل', 'Velvet'), productIds: ['curtain'], perM: 3200, costPerM: 1700, width: 1400, colors: [c('wine', 'نبيتي', 'Wine', '#7a1f3d'), c('petrol', 'بترولي', 'Petrol', '#175a63'), c('mustard', 'خردلي', 'Mustard', '#c9912b')] })
  fabric({ id: 'linen', name: T('كتان عريض', 'Wide linen'), productIds: ['curtain'], perM: 3900, costPerM: 2100, width: 3000, railroad: true, colors: [c('sand', 'رملي', 'Sand', '#cbb595'), c('stone', 'حجري', 'Stone', '#9a958c'), c('white', 'أبيض', 'White', '#efece6')] })
  fabric({ id: 'damask', name: T('دمشقي منقوش', 'Damask pattern'), productIds: ['curtain'], perM: 4600, costPerM: 2500, width: 1400, repeat: 640, colors: [c('gold', 'ذهبي', 'Gold', '#b08a3e'), c('rose', 'وردي', 'Rose', '#b86f78')] })
  fabric({ id: 'voile', name: T('فوال', 'Voile'), productIds: ['sheer'], perM: 1900, costPerM: 950, width: 3000, railroad: true, colors: [c('white', 'أبيض', 'White', '#f4f2ee'), c('cream', 'كريمي', 'Cream', '#e8dcc3')] })
  fabric({ id: 'screen', name: T('سكرين 5%', 'Screen 5%'), supplierId: 'blinds', productIds: ['roller'], group: 'A', width: 3000, colors: [c('white', 'أبيض', 'White', '#e9e7e2'), c('grey', 'رمادي', 'Grey', '#8b8d90'), c('black', 'أسود', 'Black', '#2c2c2e')] })
  fabric({ id: 'blackout', name: T('تعتيم كامل', 'Blackout'), supplierId: 'blinds', productIds: ['roller'], group: 'B', width: 3000, colors: [c('ivory', 'عاجي', 'Ivory', '#e6dcc8'), c('navy', 'كحلي', 'Navy', '#25344f'), c('terra', 'قرميدي', 'Terracotta', '#a9573c')] })
  fabric({ id: 'zebraday', name: T('زيبرا نهاري', 'Zebra day'), supplierId: 'blinds', productIds: ['zebra'], group: 'A', width: 2800, colors: [c('white', 'أبيض', 'White', '#e8e5de'), c('taupe', 'بيج غامق', 'Taupe', '#93826f')] })
  fabric({ id: 'zebradim', name: T('زيبرا معتم', 'Zebra dim-out'), supplierId: 'blinds', productIds: ['zebra'], group: 'B', width: 2800, colors: [c('graphite', 'غرافيت', 'Graphite', '#4b4d52')] })
  fabric({ id: 'cotton', name: T('قطن', 'Cotton'), supplierId: 'blinds', productIds: ['roman'], group: 'A', width: 1400, colors: [c('olive', 'زيتي', 'Olive', '#7c7a4a'), c('cream', 'كريمي', 'Cream', '#e5d8bd')] })
  fabric({ id: 'jacquard', name: T('جاكار', 'Jacquard'), supplierId: 'blinds', productIds: ['roman'], group: 'B', width: 1400, colors: [c('plum', 'خوخي', 'Plum', '#6d3a54')] })
  fabric({ id: 'basswood', name: T('خشب زيزفون', 'Basswood'), supplierId: 'blinds', productIds: ['wood'], width: 2400, colors: [c('oak', 'بلوط', 'Oak', '#b98d58'), c('walnut', 'جوز', 'Walnut', '#6b4a33'), c('white', 'أبيض', 'White', '#ece9e3')] })

  const blinds = ['roller', 'zebra', 'roman']
  const option = (o: Omit<OptionGroup, 'companyId'>) => store.put<OptionGroup>('options', { companyId: cid, ...o })
  const ch = (id: string, ar: string, en: string, price: number, cost: number, per: OptionGroup['choices'][number]['per'] = 'item', maxW = 0) => ({ id, name: T(ar, en), price, cost, per, maxW })
  option({ id: 'control', name: T('التحكم', 'Control'), productIds: blinds, required: true, choices: [ch('chain', 'سلسلة', 'Chain', 0, 0), ch('spring', 'نابض', 'Spring', 1800, 900, 'item', 2100), ch('motor', 'موتور بريموت', 'Remote motor', 14500, 8200)] })
  option({ id: 'cassette', name: T('علبة علوية', 'Cassette'), productIds: ['roller', 'zebra'], required: false, choices: [ch('square', 'مربعة', 'Square', 1600, 800, 'mWidth'), ch('fabric', 'ملبسة قماش', 'Fabric wrapped', 2300, 1200, 'mWidth')] })
  option({ id: 'ctrack', name: T('تشغيل السكة', 'Track operation'), productIds: ['curtain', 'sheer'], required: true, choices: [ch('hand', 'يدوي', 'By hand', 0, 0), ch('motor', 'موتور سكة', 'Motorised track', 21000, 12500, 'item', 6000)] })
  option({ id: 'tieback', name: T('ربطات', 'Tiebacks'), productIds: ['curtain'], required: false, choices: [ch('fabric', 'من نفس القماش', 'Matching fabric', 2400, 900), ch('tassel', 'شراشيب', 'Tassel', 3600, 1700)] })
  option({ id: 'tape', name: T('شريط الشرائح', 'Slat tape'), productIds: ['wood'], required: false, choices: [ch('wide', 'شريط قماش عريض', 'Wide fabric tape', 12, 10, 'pct')] })
  option({ id: 'fit', name: T('التركيب', 'Fitting'), productIds: ['curtain', 'sheer', 'wood', ...blinds], required: true, choices: [ch('ours', 'تركيب من فريقنا', 'Fitted by us', 2500, 1200), ch('self', 'بدون تركيب', 'Supply only', 0, 0)] })

  // ---------- customers, visits, quotes and orders ----------
  const cat = readCatalog(store, cid)
  const people: [string, string, string, Stage, string | null, number][] = [
    ['c1', 'هالة منصور', 'website', 'quoted', 'sales1', -6], ['c2', 'فندق المرفأ', 'referral', 'won', 'sales1', -38], ['c3', 'عمر الخطيب', 'showroom', 'measured', 'sales1', -4],
    ['c4', 'Maya Collins', 'website', 'quoted', 'sales2', -12], ['c5', 'عيادة الياسمين', 'referral', 'won', 'sales2', -70], ['c6', 'جود حداد', 'instagram', 'won', 'sales1', -100],
    ['c7', 'مكتب سند للمحاماة', 'referral', 'won', 'sales2', -128], ['c8', 'ريم شاهين', 'instagram', 'lost', 'sales2', -50], ['c9', 'بشار عيد', 'website', 'lead', null, -1], ['c10', 'Nora Beck', 'showroom', 'contacted', 'sales1', -2],
  ]
  people.forEach(([id, name, source, stage, ownerId, d], n) => store.put<Customer>('customers', {
    id, companyId: cid, name, source, stage, ownerId, createdAt: at(d).toISOString(), phone: `+1 555 02${pad(n + 10)}`, email: `${id}@example.com`,
    address: `شارع ${n + 3}، بناية ${n * 2 + 1}`, notes: n === 0 ? [{ at: at(-5).toISOString(), by: 'ليلى', text: 'بدها البرادي قبل العيد، وبتفضل ألوان دافية.' }] : [],
  }))
  // A visit never lands on the shop's day off.
  const openDay = (d: number) => { while (company.settings.daysOff.includes(addDays(now, d).getDay())) d++; return dayOf(addDays(now, d)) }
  const visit = (id: string, customerId: string, userId: string | null, kind: Appointment['kind'], d: number, time: string, status: Appointment['status'], note = '') =>
    store.put<Appointment>('appointments', { id, companyId: cid, customerId, userId, kind, start: `${openDay(d)}T${time}`, mins: 60, status, note })
  visit('v1', 'c3', 'sales1', 'measure', 0, '11:00', 'confirmed', '3 شبابيك بالصالون')
  visit('v2', 'c10', 'sales1', 'visit', 0, '15:00', 'confirmed')
  visit('v3', 'c9', null, 'measure', 1, '10:00', 'requested', 'طلب من الموقع')
  visit('v4', 'c2', 'workshop', 'install', 2, '09:00', 'confirmed', 'الطابق الثالث')
  visit('v5', 'c4', 'sales2', 'visit', 3, '13:00', 'confirmed')

  const ctxAt = (d: Date): Ctx => ({ store, now: d, demo: true, company: store.get<Company>('companies', cid), log() {} })
  type W = [room: string, product: string, w: number, h: number, qty: number, patch?: Record<string, unknown>, status?: LineStatus]
  const lines = (ws: W[]): Line[] => ws.map(([room, pid, w, h, qty, patch, status = 'included']) => {
    const input = { ...defaultInput(cat, pid, w, h), ...patch } as LineInput
    return { id: randomId(), room, qty, status, note: '', input, calc: priceLine(cat, input) }
  })
  const quote = (customerId: string, d: number, ws: W[], state: 'draft' | 'sent' | 'viewed' | 'declined' | 'approved', discount = 0, id = randomId(), token?: string) => {
    const ctx = ctxAt(at(d))
    const owner = store.get<Customer>('customers', customerId)!.ownerId!
    const q = draftQuote(ctx, customerId, owner, lines(ws))
    q.id = id
    if (token) q.token = token
    const v = q.versions[0]
    v.discount = { kind: 'pct', value: discount }
    if (state !== 'draft') Object.assign(v, { status: state === 'viewed' ? 'sent' : state, sentAt: at(d, 12).toISOString(), validUntil: dayOf(addDays(at(d), 14)) })
    if (state !== 'draft' && state !== 'sent') Object.assign(v, { viewedAt: at(d, 17).toISOString(), views: 2 })
    if (state === 'declined') Object.assign(v, { decidedAt: at(d + 3).toISOString(), reason: 'السعر أعلى من الميزانية' })
    if (state === 'approved') Object.assign(v, { decidedAt: at(d + 2).toISOString(), signedBy: store.get<Customer>('customers', customerId)!.name, picked: v.lines.filter(l => l.status === 'optional').map(l => l.id) })
    return store.put('quotes', q)
  }
  const order = (customerId: string, d: number, ws: W[], stage: OrderStage, paid: number, discount = 0) => {
    const q = quote(customerId, d, ws, 'approved', discount)
    const v = q.versions[0]
    const totals = computeTotals(v.lines.map(l => ({ ...l, unitPrice: l.calc.unitPrice, unitCost: l.calc.unitCost })), v.discount, v.rules, v.picked)
    const when = at(d + 2)
    store.put<Order>('orders', {
      id: randomId(), companyId: cid, number: nextNumber(ctxAt(when), 'O'), quoteId: q.id, versionN: 1, customerId, ownerId: q.ownerId, createdAt: when.toISOString(),
      stage, history: [{ at: when.toISOString(), by: v.signedBy!, stage: 'confirmed' }], lines: v.lines, totals, currency: 'USD', due: dayOf(addDays(when, 21)), workNote: '',
      payments: paid ? [{ id: randomId(), at: when.toISOString(), amount: Math.round((totals.total * paid) / 100), method: 'transfer', by: 'سامر' }] : [],
    })
  }
  order('c7', -122, [['المكاتب', 'roller', 1500, 1800, 8], ['الاجتماعات', 'wood', 2200, 1900, 2]], 'installed', 100, 5)
  order('c6', -94, [['الصالون', 'curtain', 3200, 2700, 1, { headingId: 'pinch', liningId: 'blackout' }], ['الصالون', 'sheer', 3200, 2700, 1]], 'installed', 100)
  order('c5', -63, [['الاستقبال', 'zebra', 2100, 1800, 3], ['العيادات', 'roller', 1200, 1500, 5, { fabricId: 'blackout', colorId: 'ivory' }]], 'installed', 100, 3)
  order('c2', -30, [['غرف الطابق 3', 'curtain', 2800, 2600, 6, { fabricId: 'linen', colorId: 'sand', liningId: 'blackout' }], ['غرف الطابق 3', 'sheer', 2800, 2600, 6]], 'ready', 50, 8)
  order('c6', -11, [['غرفة النوم', 'roman', 1400, 1700, 2, { fabricId: 'cotton', colorId: 'olive' }]], 'making', 50)
  order('c5', -5, [['المختبر', 'roller', 1800, 1600, 2]], 'confirmed', 0)
  quote('c1', -3, [
    ['الصالون', 'curtain', 3400, 2750, 1, { headingId: 'wave', liningId: 'standard' }],
    ['الصالون', 'sheer', 3400, 2750, 1, {}, 'optional'],
    ['غرفة النوم', 'roller', 1600, 1500, 2, { fabricId: 'blackout', colorId: 'terra' }],
    ['المطبخ', 'zebra', 1100, 1200, 1],
  ], 'viewed', 5, 'q1', 'demoquote')
  quote('c4', -9, [['Living room', 'wood', 1800, 2100, 2], ['Study', 'roman', 1200, 1500, 1]], 'sent')
  quote('c8', -44, [['الصالون', 'curtain', 4200, 2800, 1, { fabricId: 'damask', colorId: 'gold', headingId: 'pinch' }]], 'declined')
  quote('c3', 0, [['الصالون', 'curtain', 2600, 2700, 3, { fabricId: 'velvet', colorId: 'petrol' }]], 'draft', 0, 'q3')
}
