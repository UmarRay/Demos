import {
  DEFAULT_SETTINGS, addDays, computeTotals, dayOf, draftQuote, nextNumber, pad, randomId,
  type Appointment, type Company, type Ctx, type Customer, type Line, type LineStatus, type Order, type OrderStage, type Stage, type Store, type Supplier, type Text, type User,
} from '@sys/core'
import type { Color, EdgeProfile, Extra, Fixture, Look, Material, PriceList, Template } from './catalog'
import { defaultInput, priceLine, switchStone } from './engine'
import { lineInput, type CounterInput, type Piece } from './input'
import { readCatalog, setup } from './methods'
import { newPiece } from './shape'

const T = (ar: string, en: string): Text => ({ ar, en })

export function seedDemo(store: Store, now: Date) {
  const cid = 'demo'
  const at = (d: number, h = 10) => { const x = addDays(now, d); x.setHours(h, 15, 0, 0); return x }
  const company: Company = {
    id: cid, companyId: cid, slug: 'demo', name: T('معمل الحجر', 'Stone Yard'), active: true, createdAt: at(-200).toISOString(), counters: {},
    settings: {
      ...DEFAULT_SETTINGS, taxPct: 10, phone: '+1 555 0110', email: 'hello@example.com', address: T('المنطقة الصناعية، هنغار 7', 'Industrial Zone, Unit 7'),
      intro: T('رخام وغرانيت وكوارتز على مقاس مطبخك، من القياس للتركيب.', 'Marble, granite and quartz cut to your kitchen, from measuring to fitting.'),
      terms: T('الدفعة الأولى قبل القص، والباقي يوم التركيب. القياس النهائي من فريقنا بعد تركيب الخزائن. الحجر الطبيعي بيختلف لونه وعروقه من لوح للتاني.', 'The deposit is due before cutting, the balance on fitting day. We take the final measurements once the cabinets are in. Natural stone varies in colour and veining from slab to slab.'),
      visitMins: 90, closeHour: 18,
    },
  }
  const second: Company = { ...company, id: 'granada', companyId: 'granada', slug: 'granada', name: T('رخام غرناطة', 'Granada Marble'), createdAt: at(-20).toISOString(), counters: {}, settings: { ...DEFAULT_SETTINGS } }
  store.put('companies', company)
  store.put('companies', second)
  setup(store, second)

  // No passwords in the demo: people enter by picking a role, and an empty hash never matches a login.
  const user = (id: string, name: string, role: User['role'], maxDiscountPct: number, companyId = cid) =>
    store.put<User>('users', { id, companyId, name, email: `${id}@example.com`, hash: '', role, active: true, maxDiscountPct })
  user('owner', 'هادي', 'owner', 100)
  user('manager', 'سلمى', 'manager', 20)
  user('sales1', 'يزن', 'sales', 8)
  user('sales2', 'تالا', 'sales', 8)
  user('workshop', 'أبو كرم', 'workshop', 0)
  user('platform', 'إدارة المنصة', 'platform', 0, 'platform')
  user('granada1', 'وليد', 'owner', 100, 'granada')

  const supplier = (id: string, name: string, contact: string, n: string, leadDays: number) => store.put<Supplier>('suppliers', { id, companyId: cid, name, contact, phone: `+1 555 01${n}`, email: `${id}@example.com`, leadDays })
  supplier('slabs', 'مستودع الألواح', 'نزار', '51', 6)
  supplier('surfaces', 'Eastgate Surfaces', 'Lena', '52', 9)
  supplier('sinks', 'Basin & Tap Supply', 'Omar', '53', 4)

  // ---------- catalog: every name and price is invented ----------
  const c = (id: string, groupId: string, ar: string, en: string, look: Look, base: string, vein: string): Color => ({ id, groupId, name: T(ar, en), look, base, vein, photo: false, active: true })
  const g = (id: string, ar: string, en: string, perM2: number, costPerM2: number) => ({ id, name: T(ar, en), perM2, costPerM2 })
  const stone = (m: Omit<Material, 'companyId' | 'active' | 'isPublic'>) => store.put<Material>('materials', { companyId: cid, active: true, isPublic: true, ...m })
  stone({
    id: 'quartz', name: T('كوارتز', 'Quartz'), about: T('قاسي وما بيشرب، وسهل التنظيف', 'Hard, sealed and easy to clean'), supplierId: 'surfaces', slabW: 3200, slabH: 1600, rotate: true, billing: 'area', wastePct: 10,
    thicknesses: [{ mm: 20, pct: 0 }, { mm: 30, pct: 35 }], fabPerM2: 4500, fabCostPerM2: 2400,
    groups: [g('qa', 'فئة أولى', 'Group 1', 14500, 7800), g('qb', 'فئة تانية', 'Group 2', 19500, 10800), g('qc', 'فئة تالتة', 'Group 3', 26500, 15200)],
    colors: [
      c('cloud', 'qb', 'غيمة', 'Cloud', 'veined', '#eeece7', '#b3aea6'), c('salt', 'qa', 'ملح', 'Salt', 'plain', '#f1efe9', '#dcd8cf'), c('harbor', 'qa', 'مينا', 'Harbour', 'speckled', '#a9adad', '#6d7375'),
      c('ember', 'qc', 'جمر', 'Ember', 'veined', '#2c2b2d', '#c08a52'), c('dune', 'qb', 'كثبان', 'Dune', 'cloudy', '#d5c6b0', '#b7a183'),
    ],
  })
  stone({
    id: 'granite', name: T('غرانيت', 'Granite'), about: T('حجر طبيعي بيتحمل الحرارة والخدش', 'Natural stone that shrugs off heat and scratches'), supplierId: 'slabs', slabW: 2900, slabH: 1750, rotate: true, billing: 'area', wastePct: 12,
    thicknesses: [{ mm: 20, pct: 0 }, { mm: 30, pct: 30 }], fabPerM2: 5200, fabCostPerM2: 2900,
    groups: [g('ga', 'فئة أولى', 'Group 1', 9800, 4900), g('gb', 'فئة تانية', 'Group 2', 15500, 8300)],
    colors: [c('pepper', 'ga', 'فلفل', 'Pepper', 'speckled', '#8f8d8a', '#2f2e2e'), c('rosewood', 'ga', 'وردي ترابي', 'Dusty rose', 'speckled', '#b98f80', '#4c3a37'), c('midnight', 'gb', 'نص الليل', 'Midnight', 'speckled', '#26282b', '#8b9298'), c('olive', 'gb', 'زيتوني', 'Olive', 'speckled', '#5d6350', '#c0b98f')],
  })
  stone({
    id: 'marble', name: T('رخام', 'Marble'), about: T('عروق طبيعية، كل لوح لحاله', 'Natural veins, every slab its own'), supplierId: 'slabs', slabW: 2800, slabH: 1700, rotate: false, billing: 'slab', wastePct: 0,
    thicknesses: [{ mm: 20, pct: 0 }, { mm: 30, pct: 40 }], fabPerM2: 6400, fabCostPerM2: 3600,
    groups: [g('ma', 'فئة أولى', 'Group 1', 15000, 8200), g('mb', 'فئة خاصة', 'Reserve', 28000, 16500)],
    colors: [c('snowdrift', 'ma', 'ثلج', 'Snowdrift', 'veined', '#f2f1ee', '#8e949a'), c('forest', 'mb', 'أخضر غابة', 'Forest', 'veined', '#24463d', '#a9c6b4'), c('honey', 'ma', 'عسلي', 'Honey', 'veined', '#e3cda6', '#a8793d'), c('blush', 'mb', 'خجل', 'Blush', 'veined', '#e8c8bd', '#a8574a')],
  })
  stone({
    id: 'porcelain', name: T('بورسلان', 'Porcelain slab'), about: T('رقيق وخفيف وبيتحمل كل شي', 'Thin, light and takes anything'), supplierId: 'surfaces', slabW: 3240, slabH: 1620, rotate: true, billing: 'area', wastePct: 15,
    thicknesses: [{ mm: 12, pct: 0 }, { mm: 20, pct: 25 }], fabPerM2: 7800, fabCostPerM2: 4600,
    groups: [g('pa', 'فئة وحدة', 'One group', 17500, 9900)],
    colors: [c('concrete', 'pa', 'إسمنتي', 'Concrete', 'cloudy', '#b5b2ac', '#8d8a85'), c('linen', 'pa', 'كتاني', 'Linen', 'cloudy', '#ddd5c7', '#c2b6a2')],
  })
  const edge = (id: string, look: EdgeProfile['look'], ar: string, en: string, perM: number, costPerM: number) => store.put<EdgeProfile>('edges', { id, companyId: cid, look, name: T(ar, en), perM, costPerM, active: true, isPublic: true })
  edge('eased', 'eased', 'مستقيمة ناعمة', 'Eased', 1800, 900)
  edge('bevel', 'bevel', 'مشطوفة', 'Bevelled', 2600, 1300)
  edge('bullnose', 'bullnose', 'نص دائرة', 'Bullnose', 3400, 1800)
  edge('ogee', 'ogee', 'كلاسيك موجة', 'Ogee', 4800, 2600)
  edge('mitre', 'mitre', 'سميكة ملصوقة', 'Built-up mitre', 8500, 4700)
  const item = (id: string, kind: Fixture['kind'], ar: string, en: string, w: number, h: number, cut: number, cutCost: number, price = 0, cost = 0) =>
    store.put<Fixture>('fixtures', { id, companyId: cid, kind, name: T(ar, en), w, h, cut, cutCost, price, cost, active: true, isPublic: true, supplierId: 'sinks' })
  item('sinkone', 'sink', 'مغسلة ستانلس حوض واحد', 'Single steel sink', 540, 440, 12000, 5500, 21000, 12500)
  item('sinktwo', 'sink', 'مغسلة ستانلس حوضين', 'Double steel sink', 820, 460, 14500, 6500, 31000, 19000)
  item('basin', 'sink', 'حوض حمام تحت الرخام', 'Undermount basin', 480, 360, 11000, 5000, 9500, 5200)
  item('hob', 'hob', 'فتحة طبّاخ', 'Hob opening', 560, 490, 8500, 3800)
  item('tap', 'tap', 'فتحة حنفية', 'Tap hole', 35, 35, 1500, 500)
  item('socket', 'socket', 'فتحة بريز', 'Socket opening', 120, 70, 2500, 900)
  const extra = (id: string, ar: string, en: string, per: Extra['per'], price: number, cost: number, auto = false) => store.put<Extra>('extras', { id, companyId: cid, name: T(ar, en), per, price, cost, auto, active: true, isPublic: true })
  extra('template', 'قياس ليزر بعد الخزائن', 'Laser template after cabinets', 'job', 9000, 4000, true)
  extra('remove', 'فك وترحيل السطح القديم', 'Remove the old top', 'job', 16000, 8000)
  extra('seal', 'طبقة حماية للحجر', 'Stone sealing', 'm2', 1200, 400)
  extra('plumb', 'وصل المغسلة والحنفية', 'Connect sink and tap', 'job', 11000, 6500)
  store.put('rates', {
    id: cid, companyId: cid, minM2: 1, stepM2: 0.1, gap: 5, trim: 20,
    items: { install: { price: 3800, cost: 2100 }, splash: { price: 1600, cost: 800 }, fall: { price: 14000, cost: 7800 }, seam: { price: 6000, cost: 2800 }, round: { price: 2200, cost: 900 }, clip: { price: 1600, cost: 700 }, bump: { price: 6500, cost: 3000 }, curve: { price: 12000, cost: 6000 } },
  })
  const list = (id: string, ar: string, en: string, l: Partial<PriceList>) => store.put<PriceList>('priceLists', { id, companyId: cid, name: T(ar, en), active: true, stonePct: 0, workPct: 0, itemsPct: 0, groupPrices: {}, customerIds: [], ...l })
  list('builders', 'مقاولين', 'Builders', { stonePct: -10, workPct: -5, itemsPct: -5, customerIds: ['c2', 'c7'] })
  list('dealers', 'معارض مطابخ', 'Kitchen dealers', { stonePct: -18, workPct: -10, itemsPct: -12, groupPrices: { qa: 11000 }, customerIds: ['c5'] })

  const cut = (id: string, fixtureId: string, x: number, y: number, own = false) => ({ id, fixtureId, x, y, own })
  const ends = (p: Piece, kinds: Partial<Record<number, Piece['edges'][number]['kind']>>, h = 900): Piece => ({ ...p, edges: p.edges.map((e, i) => ({ ...e, kind: kinds[i] ?? e.kind, h: kinds[i] === 'fall' ? h : e.h })) })
  const corner = (p: Piece, ids: number[], r = 60): Piece => ({ ...p, corners: p.corners.map((q, i) => (ids.includes(i) ? { kind: 'round', r } : q)) })
  const straight = ends(newPiece('p1', 'rect', { a: 2600, cuts: [cut('k1', 'sinkone', 1300, 320), cut('k2', 'tap', 1300, 60)] }), { 1: 'raw', 3: 'raw' })
  const ell = newPiece('p1', 'L', { a: 3200, b: 2300, cuts: [cut('k1', 'sinkone', 1900, 320), cut('k2', 'tap', 1900, 60), cut('k3', 'hob', 310, 1500)] })
  const island = corner(newPiece('p2', 'rect', { x: 1300, y: 1350, a: 1900, d: 900, name: 'Island' }), [])
  const plainIsland: Piece = { ...island, edges: island.edges.map(e => ({ ...e, kind: 'edge' })) }
  const you = newPiece('p1', 'U', { a: 3400, b: 2400, c: 2100, cuts: [cut('k1', 'sinktwo', 1700, 320), cut('k2', 'tap', 1700, 55), cut('k3', 'hob', 3090, 1350)] })
  const vanity = ends(corner(newPiece('p1', 'rect', { a: 1200, d: 550, cuts: [cut('k1', 'basin', 600, 290), cut('k2', 'tap', 600, 60)] }), [2, 3], 40), { 3: 'raw' })
  const tpl = (id: string, ar: string, en: string, pieces: Piece[]) => store.put<Template>('templates', { id, companyId: cid, name: T(ar, en), pieces, isPublic: true })
  tpl('straight', 'سطح مستقيم', 'Straight run', [straight])
  tpl('ell', 'شكل L', 'L shape', [ell])
  tpl('ellisland', 'L مع جزيرة', 'L with island', [ell, plainIsland])
  tpl('you', 'شكل U', 'U shape', [you])
  tpl('vanity', 'مغسلة حمام', 'Bathroom vanity', [vanity])

  // ---------- customers, visits, quotes and orders ----------
  const cat = readCatalog(store, cid)
  const people: [string, string, string, Stage, string | null, number][] = [
    ['c1', 'سارة الحلبي', 'website', 'quoted', 'sales1', -6], ['c2', 'شركة أساس للبناء', 'referral', 'won', 'sales1', -40], ['c3', 'فادي منير', 'showroom', 'measured', 'sales1', -4],
    ['c4', 'Ellen Marsh', 'website', 'quoted', 'sales2', -12], ['c5', 'معرض دار المطبخ', 'referral', 'won', 'sales2', -72], ['c6', 'رنيم قاسم', 'instagram', 'won', 'sales1', -98],
    ['c7', 'مقاولات الشرق', 'referral', 'won', 'sales2', -126], ['c8', 'زياد نصّور', 'instagram', 'lost', 'sales2', -48], ['c9', 'لمى درويش', 'website', 'lead', null, -1], ['c10', 'Jonas Reed', 'showroom', 'contacted', 'sales1', -2],
  ]
  people.forEach(([id, name, source, stage, ownerId, d], n) => store.put<Customer>('customers', {
    id, companyId: cid, name, source, stage, ownerId, createdAt: at(d).toISOString(), phone: `+1 555 03${pad(n + 10)}`, email: `${id}@example.com`,
    address: `شارع ${n + 5}، بناية ${n * 2 + 3}`, notes: n === 0 ? [{ at: at(-5).toISOString(), by: 'يزن', text: 'الخزائن بتركب آخر الشهر. محتارة بين الكوارتز والرخام.' }] : [],
  }))
  // A visit never lands on the shop's day off.
  const openDay = (d: number) => { while (company.settings.daysOff.includes(addDays(now, d).getDay())) d++; return dayOf(addDays(now, d)) }
  const visit = (id: string, customerId: string, userId: string | null, kind: Appointment['kind'], d: number, time: string, status: Appointment['status'], note = '') =>
    store.put<Appointment>('appointments', { id, companyId: cid, customerId, userId, kind, start: `${openDay(d)}T${time}`, mins: 90, status, note })
  visit('v1', 'c3', 'sales1', 'measure', 0, '11:00', 'confirmed', 'مطبخ L، الخزائن راكبة')
  visit('v2', 'c10', 'sales1', 'visit', 0, '15:00', 'confirmed', 'بده يشوف الألواح')
  visit('v3', 'c9', null, 'measure', 1, '10:30', 'requested', 'طلب من الموقع')
  visit('v4', 'c2', 'workshop', 'install', 2, '09:00', 'confirmed', 'شقتين بنفس الطابق')
  visit('v5', 'c4', 'sales2', 'visit', 3, '13:30', 'confirmed')

  const ctxAt = (d: Date): Ctx => ({ store, now: d, demo: true, company: store.get<Company>('companies', cid), log() {} })
  type W = [room: string, pieces: Piece[], material: string, color: string, qty?: number, patch?: Partial<CounterInput>, status?: LineStatus]
  const lines = (ws: W[]): Line[] => ws.map(([room, pieces, material, color, qty = 1, patch, status = 'included']) => {
    // Read like a real save, so the first save of this quote finds the line unchanged.
    const input = lineInput.parse({ ...switchStone(cat, defaultInput(cat, pieces)!, material, color), ...patch })
    return { id: randomId(), room, qty, status, note: '', input, calc: priceLine(cat, input, 'USD') }
  })
  const quote = (customerId: string, d: number, ws: W[], state: 'draft' | 'sent' | 'viewed' | 'declined' | 'approved', discount = 0, id = randomId(), token?: string) => {
    const q = draftQuote(ctxAt(at(d)), customerId, store.get<Customer>('customers', customerId)!.ownerId!, lines(ws))
    q.id = id
    if (token) q.token = token
    const v = q.versions[0]
    v.discount = { kind: 'pct', value: discount }
    if (state !== 'draft') Object.assign(v, { status: state === 'viewed' ? 'sent' : state, sentAt: at(d, 12).toISOString(), validUntil: dayOf(addDays(at(d), 14)) })
    if (state !== 'draft' && state !== 'sent') Object.assign(v, { viewedAt: at(d, 17).toISOString(), views: 2 })
    if (state === 'declined') Object.assign(v, { decidedAt: at(d + 3).toISOString(), reason: 'لقينا سعر أقل بمعمل تاني' })
    if (state === 'approved') Object.assign(v, { decidedAt: at(d + 2).toISOString(), signedBy: store.get<Customer>('customers', customerId)!.name, picked: v.lines.filter(l => l.status === 'optional').map(l => l.id) })
    return store.put('quotes', q)
  }
  const order = (customerId: string, d: number, ws: W[], stage: OrderStage, paid: number, discount = 0, id = randomId()) => {
    const q = quote(customerId, d, ws, 'approved', discount), v = q.versions[0], when = at(d + 2)
    const totals = computeTotals(v.lines.map(l => ({ ...l, unitPrice: l.calc.unitPrice, unitCost: l.calc.unitCost })), v.discount, v.rules, v.picked)
    store.put<Order>('orders', {
      id, companyId: cid, number: nextNumber(ctxAt(when), 'O'), quoteId: q.id, versionN: 1, customerId, ownerId: q.ownerId, createdAt: when.toISOString(),
      stage, history: [{ at: when.toISOString(), by: v.signedBy!, stage: 'confirmed' }], lines: v.lines, totals, currency: 'USD', due: dayOf(addDays(when, 21)), workNote: '',
      payments: paid ? [{ id: randomId(), at: when.toISOString(), amount: Math.round((totals.total * paid) / 100), method: 'transfer', by: 'سلمى' }] : [],
    })
  }
  const bar = ends(plainIsland, { 1: 'fall', 3: 'fall' })
  const wavy: Piece = { ...corner(plainIsland, [2, 3], 80), bumps: [{ id: 'b1', edge: 2, at: 500, w: 900, d: 180, curve: true }] }
  order('c7', -122, [['شقة 1', [ell], 'granite', 'pepper', 3, { listId: 'builders' }]], 'installed', 100, 3)
  order('c6', -94, [['المطبخ', [straight], 'quartz', 'cloud'], ['الحمام', [vanity], 'marble', 'blush', 1, { profile: 'bullnose' }]], 'installed', 100)
  order('c5', -64, [['صالة العرض', [you], 'quartz', 'harbor', 1, { listId: 'dealers' }]], 'installed', 100)
  order('c2', -30, [['شقة 301', [ell], 'quartz', 'salt', 2, { listId: 'builders' }], ['حمامات', [vanity], 'quartz', 'salt', 4, { listId: 'builders', extras: [] }]], 'ready', 50, 4)
  order('c6', -11, [['الجزيرة', [bar], 'marble', 'forest', 1, { profile: 'mitre' }]], 'making', 50, 0, 'o5')
  order('c5', -5, [['مطبخ الزبون', [ell, wavy], 'quartz', 'dune', 1, { listId: 'dealers', profile: 'bevel' }]], 'confirmed', 0, 0, 'o6')
  quote('c1', -3, [
    ['المطبخ', [ell, bar], 'quartz', 'cloud', 1, { alts: [{ materialId: 'marble', colorId: 'snowdrift' }, { materialId: 'porcelain', colorId: 'linen' }] }],
    ['حمام الضيوف', [vanity], 'marble', 'honey', 1, { profile: 'bullnose', extras: [] }, 'optional'],
  ], 'viewed', 5, 'q1', 'demoquote')
  quote('c4', -9, [['Kitchen', [you], 'granite', 'midnight', 1, { extras: ['template', 'remove', 'seal'] }]], 'sent')
  quote('c8', -44, [['المطبخ', [ell], 'marble', 'forest']], 'declined')
  quote('c3', 0, [['المطبخ', [ell, wavy], 'quartz', 'ember', 1, { profile: 'bevel' }]], 'draft', 0, 'q3')
}
