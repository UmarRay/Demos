import {
  DEFAULT_SETTINGS, addDays, computeTotals, dayOf, draftQuote, nextNumber, pad, randomId,
  type Appointment, type Company, type Ctx, type Customer, type Line, type LineStatus, type Order, type OrderStage, type Stage, type Store, type Supplier, type Text, type User,
} from '@sys/core'
import type { Build, Choice, Item, OptionGroup } from './catalog'
import { priceLine } from './engine'
import { conceive, emptyBrief, refine } from './generate'
import type { Brief, Design, LineInput } from './input'
import { newProject, readCatalog } from './methods'
import type { Concept, CreditMove, Origin, Project, Studio } from './project'

const T = (ar: string, en: string): Text => ({ ar, en })

export function seedDemo(store: Store, now: Date) {
  const cid = 'demo'
  const at = (d: number, h = 10) => { const x = addDays(now, d); x.setHours(h, 15, 0, 0); return x }
  const day = (d: number) => dayOf(addDays(now, d))
  const company: Company = {
    id: cid, companyId: cid, slug: 'demo', name: T('أجنحة المدى', 'Mada Stands'), active: true, createdAt: at(-200).toISOString(), counters: {},
    settings: {
      ...DEFAULT_SETTINGS, unit: 'm', taxPct: 10, phone: '+1 555 0100', email: 'hello@example.com', address: T('المنطقة الصناعية، مبنى 7', 'Industrial Area, Building 7'),
      intro: T('احكيلنا عن معرضك، وشوف ستاندك قبل ما ينبنى.', 'Tell us about your show and see your stand before it is built.'),
      terms: T('الدفعة الأولى قبل بداية التصنيع، والباقي قبل يوم التسليم بالمعرض. رسوم المعرض والكهربا من المنظّم مو ضمن السعر.', 'The deposit is due before we start building, the balance before handover at the show. The organiser’s fees and power are not included.'),
      closeHour: 18, visitMins: 45, validDays: 21,
    },
  }
  store.put('companies', company)
  store.put<Company>('companies', { ...company, id: 'rukn', companyId: 'rukn', slug: 'rukn', name: T('ركن للمعارض', 'Rukn Exhibits'), createdAt: at(-30).toISOString(), counters: {}, settings: { ...DEFAULT_SETTINGS } })
  store.put<Studio>('studios', { id: cid, companyId: cid, plan: 'team', watermark: 'أجنحة المدى', caps: { sales2: 40 } })

  // No passwords in the demo: people enter by picking a role, and an empty hash never matches a login.
  const user = (id: string, name: string, role: User['role'], maxDiscountPct: number, companyId = cid) =>
    store.put<User>('users', { id, companyId, name, email: `${id}@example.com`, hash: '', role, active: true, maxDiscountPct })
  user('owner', 'لمى', 'owner', 100)
  user('manager', 'وائل', 'manager', 25)
  user('sales1', 'دانا', 'sales', 10)
  user('sales2', 'يزن', 'sales', 10)
  user('workshop', 'أبو رامي', 'workshop', 0)
  user('platform', 'إدارة المنصة', 'platform', 0, 'platform')
  user('rukn1', 'هادي', 'owner', 100, 'rukn')

  const supplier = (id: string, name: string, contact: string, n: string, leadDays: number) =>
    store.put<Supplier>('suppliers', { id, companyId: cid, name, contact, phone: `+1 555 01${n}`, email: `${id}@example.com`, leadDays })
  supplier('joinery', 'منجرة الشرق', 'نبيل', '51', 12)
  supplier('systems', 'Frame Systems Co', 'Alex', '52', 6)
  supplier('rental', 'Expo Rental House', 'Mina', '53', 3)
  supplier('print', 'مطبعة الألوان', 'رغد', '54', 5)
  supplier('logistics', 'Fairway Logistics', 'Omar', '55', 2)

  const build = (b: Omit<Build, 'companyId' | 'active' | 'isPublic'> & Partial<Build>) => store.put<Build>('builds', { companyId: cid, active: true, isPublic: true, ...b })
  build({ id: 'custom', name: T('بناء خاص', 'Custom build'), about: T('نجارة ودهان على تصميمك، لأقوى حضور', 'Joinery and paint made for you, for the strongest presence'), supplierId: 'joinery', perM2: 38000, costPerM2: 23500, minM2: 12, stdH: 3000, maxH: 6000, stepPct: 6 })
  build({ id: 'modular', name: T('نظام موديولار', 'Modular system'), about: T('إطارات ألمنيوم بتنفك وبتنركب بمعرض تاني', 'Aluminium frames that move on to your next show'), supplierId: 'systems', perM2: 24500, costPerM2: 14200, minM2: 9, stdH: 3000, maxH: 4000, stepPct: 5 })
  build({ id: 'shell', name: T('شل سكيم مطوّر', 'Shell scheme upgrade'), about: T('منلبّس الكشك الجاهز من المنظّم، بأقل كلفة', 'We dress the organiser’s booth, at the lowest cost'), supplierId: 'systems', perM2: 13500, costPerM2: 7800, minM2: 6, stdH: 2500, maxH: 2500, stepPct: 0 })

  const item = (id: string, shape: Item['shape'], ar: string, en: string, w: number, d: number, h: number, price: number, cost: number, watts = 0, supplierId = 'rental') =>
    store.put<Item>('items', { id, companyId: cid, active: true, isPublic: true, shape, name: T(ar, en), w, d, h, price, cost, watts, supplierId })
  item('desk', 'reception', 'كاونتر استقبال مضوّي', 'Lit reception counter', 1800, 600, 1100, 78000, 43000, 120, 'joinery')
  item('desksmall', 'reception', 'كاونتر صغير', 'Small counter', 1000, 500, 1050, 32000, 17000, 0, 'systems')
  item('room', 'meeting', 'غرفة اجتماع زجاج', 'Glass meeting room', 3000, 2500, 2500, 265000, 158000, 300, 'joinery')
  item('store', 'storage', 'مخزن بباب', 'Storage room', 1500, 1200, 2500, 62000, 35000, 40, 'systems')
  item('tv55', 'screen', 'شاشة 55 إنش', '55-inch screen', 1300, 200, 2000, 24000, 13000, 180)
  item('ledwall', 'screen', 'جدار LED ثلاثة أمتار', 'LED wall, 3 m', 3000, 300, 2500, 195000, 126000, 1800)
  item('plinth', 'podium', 'منصة منتج', 'Product podium', 600, 600, 1000, 14500, 7200, 0, 'joinery')
  item('glass', 'vitrine', 'فيترين زجاج مضوّي', 'Lit glass showcase', 1000, 500, 1800, 28500, 15500, 60)
  item('shelves', 'shelf', 'وحدة رفوف', 'Shelf unit', 1200, 400, 2200, 26000, 13500, 40, 'joinery')
  item('poster', 'lightbox', 'لوحة قماش مضوّية', 'Backlit fabric panel', 2000, 150, 2400, 47000, 25000, 150, 'print')
  item('barset', 'bar', 'بار ضيافة مع ماكينة قهوة', 'Hospitality bar with coffee machine', 2400, 700, 1100, 98000, 56000, 2400)
  item('tableset', 'table', 'طاولة مع أربع كراسي', 'Table with four chairs', 1600, 1600, 750, 18500, 9200)
  item('hightable', 'table', 'طاولة عالية مع كراسي', 'High table with stools', 1100, 1100, 1100, 13500, 6800)
  item('sofaset', 'lounge', 'جلسة كنب', 'Sofa set', 2200, 1600, 800, 36000, 19000)
  item('plant', 'plant', 'نبتة كبيرة', 'Large plant', 500, 500, 1600, 6500, 2800)

  const ch = (id: string, ar: string, en: string, price: number, cost: number, per: Choice['per'], tag = ''): Choice => ({ id, name: T(ar, en), price, cost, per, tag })
  const option = (o: Omit<OptionGroup, 'companyId'>) => store.put<OptionGroup>('options', { companyId: cid, ...o })
  option({ id: 'floor', name: T('الأرضية', 'Floor'), role: 'floor', supplierId: 'rental', required: true, choices: [ch('carpet', 'موكيت', 'Carpet', 1400, 700, 'm2', 'carpet'), ch('wood', 'باركيه مرفوع', 'Raised wood floor', 5200, 2900, 'm2', 'wood'), ch('gloss', 'أرضية لماعة', 'Gloss floor', 6400, 3700, 'm2', 'gloss')] })
  option({ id: 'finish', name: T('تشطيب الجدران', 'Wall finish'), role: 'finish', supplierId: 'print', required: true, choices: [ch('paint', 'دهان', 'Paint', 2200, 1100, 'wallM2', 'paint'), ch('timber', 'خشب', 'Timber', 6800, 3900, 'wallM2', 'timber'), ch('fabric', 'قماش مطبوع', 'Printed fabric', 4200, 2100, 'wallM2', 'fabric'), ch('metal', 'ألواح معدن', 'Metal panels', 7900, 4700, 'wallM2', 'metal')] })
  option({ id: 'light', name: T('الإضاءة', 'Lighting'), role: 'light', supplierId: 'rental', required: true, choices: [ch('soft', 'دافية', 'Warm', 1900, 900, 'm2', 'soft'), ch('bright', 'قوية وواضحة', 'Bright', 2600, 1300, 'm2', 'bright'), ch('drama', 'مسرحية', 'Dramatic', 3900, 2100, 'm2', 'drama')] })
  option({ id: 'transport', name: T('النقل', 'Transport'), role: 'service', supplierId: 'logistics', required: true, choices: [ch('city', 'نفس المدينة', 'Same city', 45000, 28000, 'stand'), ch('region', 'مدينة تانية', 'Another city', 120000, 81000, 'stand'), ch('abroad', 'برا البلد', 'Abroad', 390000, 285000, 'stand')] })
  option({ id: 'crew', name: T('التركيب والفك', 'Installation and dismantling'), role: 'service', supplierId: '', required: true, choices: [ch('full', 'فريقنا بيركب وبيفك', 'Our crew, both ways', 5800, 3300, 'm2'), ch('night', 'تركيب ليلي مستعجل', 'Overnight crew', 8600, 5200, 'm2')] })
  option({ id: 'after', name: T('بعد المعرض', 'After the show'), role: 'service', supplierId: '', required: false, choices: [ch('keep', 'تخزين لسنة', 'Storage for a year', 64000, 30000, 'stand')] })

  // ---------- customers and meetings ----------
  const people: [string, string, string, Stage, string | null, number][] = [
    ['c1', 'شركة نبض الطبية', 'website', 'measured', 'sales1', -9], ['c2', 'مصنع زيتون الجبل', 'referral', 'won', 'sales1', -40], ['c3', 'Orbit Robotics', 'website', 'quoted', 'sales1', -5],
    ['c4', 'مجموعة العمار العقارية', 'showroom', 'quoted', 'sales2', -14], ['c5', 'Lumen Lighting', 'referral', 'won', 'sales2', -72], ['c6', 'محامص الصباح', 'instagram', 'won', 'sales1', -102],
    ['c7', 'أكاديمية المستقبل', 'referral', 'won', 'sales2', -130], ['c8', 'Vento Bikes', 'instagram', 'lost', 'sales2', -50], ['c9', 'عيادات ابتسامة', 'website', 'lead', null, -1], ['c10', 'تطبيق وصّل', 'phone', 'contacted', 'sales1', -2],
  ]
  people.forEach(([id, name, source, stage, ownerId, d], n) => store.put<Customer>('customers', {
    id, companyId: cid, name, source, stage, ownerId, createdAt: at(d).toISOString(), phone: `+1 555 02${pad(n + 10)}`, email: `${id}@example.com`,
    address: `شارع ${n + 3}، مبنى ${n * 2 + 1}`, notes: n === 0 ? [{ at: at(-8).toISOString(), by: 'دانا', text: 'أول معرض إلهم برا البلد، وبيهمهم مكان هادي للاجتماعات.' }] : [],
  }))
  // A meeting never lands on a day off.
  const openDay = (d: number) => { while (company.settings.daysOff.includes(addDays(now, d).getDay())) d++; return day(d) }
  const visit = (id: string, customerId: string, userId: string | null, kind: Appointment['kind'], d: number, time: string, status: Appointment['status'], note = '') =>
    store.put<Appointment>('appointments', { id, companyId: cid, customerId, userId, kind, start: `${openDay(d)}T${time}`, mins: 45, status, note })
  visit('v1', 'c3', 'sales1', 'measure', 0, '11:00', 'confirmed', 'عرض الأفكار الأولى')
  visit('v2', 'c10', 'sales1', 'measure', 0, '14:00', 'confirmed', 'اجتماع بريف')
  visit('v3', 'c9', null, 'measure', 1, '10:30', 'requested', 'طلب من الموقع')
  visit('v4', 'c2', 'workshop', 'install', 2, '09:00', 'confirmed', 'القاعة 4، بوابة التحميل الشمالية')
  visit('v5', 'c4', 'sales2', 'visit', 3, '13:00', 'confirmed')

  // ---------- projects and ideas ----------
  const cat = readCatalog(store, cid)
  const ctxAt = (d: Date): Ctx => ({ store, now: d, demo: true, company: store.get<Company>('companies', cid), log() {} })
  const brief = (b: Partial<Brief>): Brief => ({ ...emptyBrief(), ...b })
  const concept = (p: Project, d: number, n: number, design: Design, origin: Origin = 'generated', more: Partial<Concept> = {}) => store.put<Concept>('concepts', {
    id: `${p.id}n${n}`, companyId: cid, projectId: p.id, parentId: null, name: String(n), design, origin, prompt: '', changes: [], shared: false,
    createdAt: new Date(at(d, 12).getTime() + n * 1000).toISOString(), by: 'دانا', ...more,
  })
  const project = (id: string, customerId: string, d: number, name: string, b: Brief, more: Partial<Project> = {}) => store.put<Project>('projects', { ...newProject(ctxAt(at(d)), customerId, name, b), id, ...more })

  const pulse = brief({ event: 'معرض الصحة الإقليمي', venue: 'مركز المعارض، القاعة 2', from: day(48), to: day(51), handover: day(47), due: day(4), width: 9000, depth: 6000, height: 4000, sides: 'peninsula', buildId: 'custom', brand: 'نبض', main: '#0f6f78', accent: '#ff8a5c', goals: ['meetings', 'launch'], needs: ['reception', 'meeting', 'screens', 'products', 'hospitality', 'storage'], audience: 'مدراء مشافي وموزعين', staff: 6, budget: 4200000, notes: 'بدنا الجهاز الجديد يكون أول شي بيشوفه الزائر.' })
  const p1 = project('p1', 'c1', -8, 'جناح نبض بمعرض الصحة', pulse, { token: 'demoshow', made: 6, viewedAt: at(-3).toISOString(), messages: [{ at: at(-3, 13).toISOString(), from: 'customer', by: 'شركة نبض الطبية', text: 'الفكرة التالتة حلوة، فينا نشوفها بإضاءة أهدى؟' }] })
  conceive(cat, pulse, 5).forEach((x, i) => concept(p1, -7, i + 1, x, 'generated', { shared: i === 0 || i === 2 }))
  const soft = refine(cat, store.get<Concept>('concepts', 'p1n3')!.design, 'إضاءة دافية، ضيف نبتتين')
  concept(p1, -2, 6, soft.design, 'refined', { parentId: 'p1n3', prompt: 'إضاءة دافية، ضيف نبتتين', changes: soft.changes, shared: true })

  const orbit = brief({ event: 'Future Industry Expo', venue: 'Hall 5', from: day(70), to: day(73), handover: day(69), due: day(9), width: 8000, depth: 5000, height: 3500, sides: 'corner', buildId: 'modular', brand: 'ORBIT', main: '#22262e', accent: '#f26a1b', goals: ['launch', 'leads'], needs: ['reception', 'screens', 'products', 'storage', 'lounge'], audience: 'Factory managers', staff: 4, budget: 2600000 })
  const p2 = project('p2', 'c3', -4, 'Orbit at Future Industry', orbit, { made: 3, chosenId: 'p2n2', chosenAt: at(-2).toISOString(), viewedAt: at(-2).toISOString(), quoteIds: ['q1'] })
  conceive(cat, orbit, 3, 1).forEach((x, i) => concept(p2, -3, i + 1, x, 'generated', { shared: true }))
  project('p3', 'c10', -1, 'وصّل بمعرض التقنية', brief({ event: 'معرض التقنية', due: day(12), width: 6000, depth: 3000, sides: 'row', brand: 'وصّل', main: '#5a2ca0', accent: '#ffd23f', height: 3000 }))
  const smile = brief({ event: 'ملتقى طب الأسنان', width: 6000, depth: 4000, height: 3000, brand: 'ابتسامة', main: '#2f8f9d', accent: '#f4f1e8', sides: 'corner', goals: ['awareness'], needs: ['reception', 'lounge', 'products'], notes: 'بدنا شي بسيط ونظيف.' })
  const p4 = project('p4', 'c9', -1, 'ملتقى طب الأسنان', smile, { made: 1 })
  concept(p4, -1, 1, conceive(cat, smile, 1, 3)[0], 'visitor', { by: 'عيادات ابتسامة' })

  const use = (d: number, userId: string, by: string, action: CreditMove['action'], amount: number, projectId: string) => {
    const when = at(d)
    store.put<CreditMove>('credits', { id: randomId(), companyId: cid, at: when.toISOString(), month: `${when.getFullYear()}-${pad(when.getMonth() + 1)}`, userId, by, kind: action === 'pack' ? 'buy' : 'use', action, projectId, fromMonthly: action === 'pack' ? 0 : amount, fromBought: action === 'pack' ? amount : 0 })
  }
  use(-20, 'owner', 'لمى', 'pack', 50, '')
  use(-7, 'sales1', 'دانا', 'ideas', 5, 'p1')
  use(-3, 'sales1', 'دانا', 'ideas', 3, 'p2')
  use(-2, 'sales1', 'دانا', 'refine', 1, 'p1')

  // ---------- quotes and orders ----------
  type W = [Design, LineStatus?] | [title: string, price: number, cost: number, status: LineStatus]
  const lines = (ws: W[], event: string, handover: string): Line[] => ws.map(w => {
    const input: LineInput = typeof w[0] === 'string' ? { type: 'custom', title: w[0], price: w[1] as number, cost: w[2] as number } : { type: 'stand', design: w[0], event, handover }
    return { id: randomId(), room: event, qty: 1, status: ((typeof w[0] === 'string' ? w[3] : w[1]) ?? 'included') as LineStatus, note: '', input, calc: priceLine(cat, input) }
  })
  const quote = (customerId: string, d: number, ls: Line[], state: 'draft' | 'sent' | 'viewed' | 'declined' | 'approved', discount = 0, id = randomId(), token?: string) => {
    const customer = store.get<Customer>('customers', customerId)!
    const q = draftQuote(ctxAt(at(d)), customerId, customer.ownerId!, ls)
    q.id = id
    if (token) q.token = token
    const v = q.versions[0]
    v.discount = { kind: 'pct', value: discount }
    if (state !== 'draft') Object.assign(v, { status: state === 'viewed' ? 'sent' : state, sentAt: at(d, 12).toISOString(), validUntil: dayOf(addDays(at(d), 21)) })
    if (state !== 'draft' && state !== 'sent') Object.assign(v, { viewedAt: at(d, 17).toISOString(), views: 2 })
    if (state === 'declined') Object.assign(v, { decidedAt: at(d + 3).toISOString(), reason: 'قررنا ما نشارك هالسنة' })
    if (state === 'approved') Object.assign(v, { decidedAt: at(d + 2).toISOString(), signedBy: customer.name, picked: v.lines.filter(l => l.status === 'optional').map(l => l.id) })
    return store.put('quotes', q)
  }
  const design = (b: Partial<Brief>, n: number) => conceive(cat, brief(b), 1, n)[0]
  const order = (customerId: string, d: number, b: Partial<Brief>, n: number, stage: OrderStage, paid: number, handover: number, discount = 0) => {
    const q = quote(customerId, d, lines([[design(b, n)]], b.event ?? '', day(handover)), 'approved', discount)
    const v = q.versions[0]
    const totals = computeTotals(v.lines.map(l => ({ ...l, unitPrice: l.calc.unitPrice, unitCost: l.calc.unitCost })), v.discount, v.rules, v.picked)
    const when = at(d + 2)
    store.put<Order>('orders', {
      id: randomId(), companyId: cid, number: nextNumber(ctxAt(when), 'O'), quoteId: q.id, versionN: 1, customerId, ownerId: q.ownerId, createdAt: when.toISOString(),
      stage, history: [{ at: when.toISOString(), by: v.signedBy!, stage: 'confirmed' }], lines: v.lines, totals, currency: 'USD', due: day(handover), workNote: '',
      payments: paid ? [{ id: randomId(), at: when.toISOString(), amount: Math.round((totals.total * paid) / 100), method: 'transfer', by: 'وائل' }] : [],
    })
  }
  order('c7', -124, { event: 'ملتقى التعليم', brand: 'المستقبل', main: '#274b9f', accent: '#f0b429', width: 6000, depth: 3000, sides: 'row', buildId: 'modular' }, 1, 'installed', 100, -80, 5)
  order('c6', -96, { event: 'مهرجان القهوة', brand: 'محامص الصباح', main: '#5b3420', accent: '#e6b566', width: 6000, depth: 6000, sides: 'island', buildId: 'custom', needs: ['hospitality', 'products', 'storage'], height: 3500 }, 2, 'installed', 100, -60)
  order('c5', -64, { event: 'Light + Design Week', brand: 'LUMEN', main: '#17181c', accent: '#ffe27a', width: 10_000, depth: 5000, sides: 'peninsula', buildId: 'custom', height: 4000, needs: ['reception', 'meeting', 'products', 'screens', 'storage'] }, 4, 'installed', 100, -20, 3)
  order('c2', -32, { event: 'معرض الأغذية', brand: 'زيتون الجبل', main: '#4d6b2f', accent: '#e9d8a6', width: 8000, depth: 6000, sides: 'corner', buildId: 'custom', needs: ['reception', 'products', 'hospitality', 'meeting', 'storage'], height: 3500 }, 2, 'ready', 50, 3, 6)
  order('c6', -12, { event: 'معرض الضيافة', brand: 'محامص الصباح', main: '#5b3420', accent: '#e6b566', width: 6000, depth: 4000, sides: 'corner', buildId: 'modular', needs: ['hospitality', 'products'] }, 0, 'making', 50, 16)
  order('c5', -5, { event: 'Hotel Tech', brand: 'LUMEN', main: '#17181c', accent: '#ffe27a', width: 5000, depth: 4000, sides: 'row', buildId: 'modular', needs: ['reception', 'products', 'screens'] }, 3, 'confirmed', 0, 31)

  const chosen = store.get<Concept>('concepts', 'p2n2')!.design
  const q1 = quote('c3', -1, lines([[chosen], ['فيديو جولة داخل الستاند قبل المعرض', 90000, 40000, 'optional'], ['موظفة استقبال بلغتين، 4 أيام', 120000, 80000, 'optional']], orbit.event, orbit.handover), 'viewed', 4, 'q1', 'demoquote')
  q1.versions[0].note = 'السعر على الفكرة 2 متل ما اخترتوا.'
  store.put('quotes', q1)
  quote('c4', -10, lines([[design({ event: 'معرض العقار', brand: 'العمار', main: '#7b5c3a', accent: '#d9e3e8', width: 10_000, depth: 8000, sides: 'island', buildId: 'custom', height: 5000, needs: ['reception', 'meeting', 'lounge', 'screens', 'hospitality', 'storage'] }, 1)]], 'معرض العقار', day(55)), 'sent')
  quote('c8', -44, lines([[design({ event: 'Bike Fair', brand: 'VENTO', main: '#c62f2f', accent: '#f3f3f0', sides: 'corner', buildId: 'modular' }, 2)]], 'Bike Fair', day(20)), 'declined')
  quote('c2', 0, lines([[design({ event: 'معرض الأغذية، فرع الجنوب', brand: 'زيتون الجبل', main: '#4d6b2f', accent: '#e9d8a6', width: 6000, depth: 3000, sides: 'row', buildId: 'modular', needs: ['reception', 'products', 'storage'] }, 0)]], 'معرض الأغذية، فرع الجنوب', day(62)), 'draft', 0, 'q3')
}
