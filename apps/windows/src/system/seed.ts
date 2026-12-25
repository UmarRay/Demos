import {
  DEFAULT_SETTINGS, addDays, dayOf, draftQuote, nextNumber, pad, randomId, versionTotals,
  type Appointment, type Company, type Ctx, type Customer, type Line, type LineStatus, type Order, type OrderStage, type Stage, type Store, type Supplier, type Text, type User,
} from '@sys/core'
import type { Color, Extra, Glass, HardwareSet, Partner, Profile, ProfileSystem, Progress, Rules, Station, StockItem, StockMove } from './catalog'
import { jobsOf, needs } from './cutting'
import { priceLine, shapeInput } from './engine'
import type { UnitInput } from './input'
import { readCatalog } from './methods'

const T = (ar: string, en: string): Text => ({ ar, en })
/** Every company, person, brand, code and price here is invented. Costs are in cents. */
export function seedDemo(store: Store, now: Date) {
  const cid = 'demo'
  const at = (d: number, h = 10) => { const x = addDays(now, d); x.setHours(h, 15, 0, 0); return x }
  const company: Company = {
    id: cid, companyId: cid, slug: 'demo', name: T('معمل الأفق للشبابيك', 'Ofoq Windows'), active: true, createdAt: at(-240).toISOString(), counters: {},
    settings: {
      ...DEFAULT_SETTINGS, taxPct: 10, phone: '+1 555 0170', email: 'hello@example.com', address: T('المنطقة الصناعية، بناية 8', '8 Workshop Road'),
      intro: T('شبابيك وأبواب PVC وألمنيوم من معملنا لبيتك. ارسم شباكك وشوف سعره وعزله فوراً.', 'PVC and aluminium windows and doors, from our workshop to your home. Draw yours and see its price and insulation right away.'),
      terms: T('الدفعة الأولى قبل بداية التصنيع، والباقي يوم التركيب. المقاسات النهائية من فريقنا.', 'The deposit is due before production, the balance on fitting day. Our team takes the final measurements.'),
      validDays: 21, closeHour: 17, unit: 'cm',
    },
  }
  const other: Company = { ...company, id: 'waha', companyId: 'waha', slug: 'waha', name: T('ألمنيوم الواحة', 'Waha Aluminium'), createdAt: at(-20).toISOString(), counters: {}, settings: { ...DEFAULT_SETTINGS } }
  store.put('companies', company); store.put('companies', other)

  // No passwords in the demo: people enter by picking a role, and an empty hash never matches a login.
  const user = (id: string, name: string, role: User['role'], maxDiscountPct: number, companyId = cid) =>
    store.put<User>('users', { id, companyId, name, email: `${id}@example.com`, hash: '', role, active: true, maxDiscountPct })
  user('owner', 'غسان', 'owner', 100); user('manager', 'هبة', 'manager', 25); user('sales1', 'يزن', 'sales', 8); user('sales2', 'دانا', 'sales', 8)
  user('workshop', 'أبو ماهر', 'workshop', 0); user('platform', 'إدارة المنصة', 'platform', 0, 'platform'); user('waha1', 'وائل', 'owner', 100, 'waha')

  const supplier = (id: string, name: string, contact: string, n: string, leadDays: number) => store.put<Supplier>('suppliers', { id, companyId: cid, name, contact, phone: `+1 555 01${n}`, email: `${id}@example.com`, leadDays })
  supplier('profil', 'Nordline Profile Co', 'Erik', '81', 9); supplier('alu', 'شركة مقاطع الشام', 'مازن', '82', 12); supplier('glas', 'زجاج الصفا', 'رولا', '83', 6); supplier('fitt', 'Kestrel Fittings', 'Ana', '84', 5); supplier('shade', 'أباجورات الريم', 'سليم', '85', 8)

  // ---------- profile systems ----------
  const p = (code: string, ar: string, en: string, face: number, cost: number, kg: number): Profile => ({ code, name: T(ar, en), face, cost, kg })
  const system = (x: Omit<ProfileSystem, 'companyId' | 'active' | 'isPublic'>) => store.put<ProfileSystem>('systems', { companyId: cid, active: true, isPublic: true, ...x })
  system({
    id: 'nord70', name: T('نورد 70', 'Nord 70'), about: T('PVC بخمس حجرات، الخيار العملي لأغلب البيوت', 'Five-chamber PVC, the practical choice for most homes'), material: 'pvc', kind: 'casement', supplierId: 'profil', depth: 70, uf: 1.3, rwMax: 42,
    profiles: {
      frame: p('N70-101', 'حلق 70', 'Frame 70', 68, 520, 1.15), sash: p('N70-201', 'درفة 70', 'Sash 70', 77, 590, 1.3), mullion: p('N70-301', 'قاطع 70', 'Mullion 70', 84, 640, 1.42), bead: p('N70-401', 'بيش زجاج', 'Glazing bead', 20, 95, 0.2),
      doorSash: p('N70-211', 'درفة باب 70', 'Door sash 70', 105, 910, 1.85), meeting: p('N70-311', 'لاقطة درفتين', 'Meeting profile', 64, 430, 0.85), threshold: p('N70-501', 'عتبة ألمنيوم', 'Aluminium threshold', 20, 880, 1.1), steel: p('ST-15', 'حديد تقوية 1.5 مم', 'Steel reinforcement 1.5 mm', 30, 240, 1.35),
    },
    overlap: 8, bite: 14, weld: 3, tenon: 6, bar: 6000, saw: 4, gasket: 35, glassMin: 20, glassMax: 40, minW: 400, maxW: 4500, minH: 400, maxH: 2500, minSashW: 380, maxSashW: 1100, minSashH: 380, maxSashH: 2350,
  })
  system({
    id: 'nord82', name: T('نورد 82 بلس', 'Nord 82 Plus'), about: T('PVC بسبع حجرات وتلات جلود، لأعلى عزل', 'Seven-chamber PVC with three seals, for the best insulation'), material: 'pvc', kind: 'casement', supplierId: 'profil', depth: 82, uf: 0.95, rwMax: 46,
    profiles: {
      frame: p('N82-101', 'حلق 82', 'Frame 82', 73, 760, 1.45), sash: p('N82-201', 'درفة 82', 'Sash 82', 80, 850, 1.62), mullion: p('N82-301', 'قاطع 82', 'Mullion 82', 92, 930, 1.75), bead: p('N82-401', 'بيش زجاج 82', 'Glazing bead 82', 20, 120, 0.22),
      doorSash: p('N82-211', 'درفة باب 82', 'Door sash 82', 110, 1290, 2.2), meeting: p('N82-311', 'لاقطة درفتين 82', 'Meeting profile 82', 64, 590, 1.0), threshold: p('N82-501', 'عتبة معزولة', 'Insulated threshold', 20, 1240, 1.2), steel: p('ST-20', 'حديد تقوية 2 مم', 'Steel reinforcement 2 mm', 30, 310, 1.8),
    },
    overlap: 8, bite: 16, weld: 3, tenon: 6, bar: 6000, saw: 4, gasket: 55, glassMin: 24, glassMax: 52, minW: 450, maxW: 4500, minH: 450, maxH: 2500, minSashW: 420, maxSashW: 1150, minSashH: 420, maxSashH: 2400,
  })
  system({
    id: 'line65', name: T('لاين 65 ألمنيوم', 'Line 65 aluminium'), about: T('ألمنيوم بقطع حراري وخطوط نحيفة', 'Thermally broken aluminium with slim lines'), material: 'alu', kind: 'casement', supplierId: 'alu', depth: 65, uf: 2.1, rwMax: 43,
    profiles: {
      frame: p('L65-10', 'حلق 65', 'Frame 65', 52, 1450, 1.35), sash: p('L65-20', 'درفة 65', 'Sash 65', 58, 1620, 1.5), mullion: p('L65-30', 'قاطع 65', 'Mullion 65', 68, 1580, 1.55), bead: p('L65-40', 'بيش كبس', 'Snap bead', 22, 260, 0.28),
      doorSash: p('L65-21', 'درفة باب 65', 'Door sash 65', 78, 2180, 2.05), meeting: p('L65-31', 'لاقطة 65', 'Meeting profile 65', 58, 1290, 1.2), threshold: p('L65-50', 'عتبة 65', 'Threshold 65', 20, 1180, 1.1),
    },
    overlap: 6, bite: 13, weld: 0, tenon: 5, bar: 6500, saw: 5, gasket: 60, glassMin: 20, glassMax: 44, minW: 400, maxW: 6000, minH: 400, maxH: 2800, minSashW: 400, maxSashW: 1300, minSashH: 400, maxSashH: 2500,
  })
  system({
    id: 'glide', name: T('غلايد 120 سحّاب', 'Glide 120 slider'), about: T('سحّاب ألمنيوم رفع وسحب لفتحات كبيرة', 'Aluminium lift-and-slide for wide openings'), material: 'alu', kind: 'sliding', supplierId: 'alu', depth: 120, uf: 2.3, rwMax: 40,
    profiles: { frame: p('G12-10', 'سكة وحلق 120', 'Track frame 120', 55, 2650, 2.6), sash: p('G12-20', 'درفة سحّاب', 'Slider sash', 88, 2300, 2.2), mullion: p('G12-30', 'قاطع 120', 'Mullion 120', 80, 2450, 2.3), bead: p('G12-40', 'بيش كبس 120', 'Snap bead 120', 22, 270, 0.28) },
    overlap: 12, bite: 15, weld: 0, tenon: 5, bar: 6500, saw: 5, gasket: 75, glassMin: 22, glassMax: 36, minW: 1400, maxW: 6400, minH: 1000, maxH: 2700, minSashW: 700, maxSashW: 1900, minSashH: 900, maxSashH: 2650,
  })
  const casement = ['nord70', 'nord82', 'line65'], all = [...casement, 'glide'], pvc = ['nord70', 'nord82'], alu = ['line65', 'glide']

  // ---------- glass ----------
  const glass = (id: string, code: string, ar: string, en: string, build: string, mm: number, kg: number, ug: number, psi: number, rw: number, cost: number, hex = '#bcdde6', more: Partial<Glass> = {}) =>
    store.put<Glass>('glass', { id, companyId: cid, code, name: T(ar, en), kind: 'glass', build, mm, kg, ug, psi, rw, cost, maxM2: 4, safety: false, hex, supplierId: 'glas', active: true, isPublic: true, ...more })
  glass('dbl', 'GL-24', 'دبل عازل', 'Double low-E', '4-16-4', 24, 20, 1.1, 0.06, 32, 3100)
  glass('dblsafe', 'GL-24S', 'دبل سيكوريت', 'Double toughened', '4T-16-4T', 24, 20, 1.1, 0.06, 32, 4700, '#bcdde6', { safety: true, maxM2: 5 })
  glass('dblsun', 'GL-28R', 'دبل ضد الشمس', 'Double solar control', '6-16-6', 28, 30, 1.0, 0.05, 34, 5400, '#8fb3b8', { maxM2: 5 })
  glass('lam', 'GL-33A', 'مصفّح ضد الكسر والصوت', 'Laminated, quiet', '44.2-16-6', 31, 36, 1.1, 0.05, 40, 7600, '#b5d6d8', { safety: true, maxM2: 5 })
  glass('tri', 'GL-36', 'تريبل عازل', 'Triple low-E', '4-12-4-12-4', 36, 30, 0.7, 0.04, 34, 5900, '#c3dfe0')
  glass('trisafe', 'GL-36S', 'تريبل سيكوريت', 'Triple toughened', '4T-12-4-12-4T', 36, 30, 0.7, 0.04, 34, 7900, '#c3dfe0', { safety: true })
  glass('frost', 'GL-24M', 'دبل محجّر', 'Double frosted', '4-16-4 M', 24, 20, 1.1, 0.06, 32, 3800, '#e8efee')
  glass('panel', 'PN-24', 'بانيل عازل', 'Insulated panel', 'PVC 24', 24, 9, 1.0, 0.02, 30, 4200, '#f1f1ee', { kind: 'panel', safety: true, supplierId: 'profil', maxM2: 3 })

  // ---------- colours, hardware, extras, rules ----------
  const color = (id: string, code: string, ar: string, en: string, hex: string, one: number, both: number, systemIds: string[]) => store.put<Color>('colors', { id, companyId: cid, code, name: T(ar, en), hex, one, both, systemIds, active: true })
  color('white', 'W', 'أبيض', 'White', '#f7f8f6', 0, 0, all); color('anth', 'AN', 'رمادي أنتراسيت', 'Anthracite', '#3a4147', 18, 30, all); color('oak', 'OK', 'بلوط ذهبي', 'Golden oak', '#a8672f', 22, 36, pvc); color('walnut', 'WN', 'جوز', 'Walnut', '#5a3a28', 22, 36, pvc)
  color('cream', 'CR', 'كريمي', 'Cream', '#ece2c8', 20, 32, pvc); color('black', 'BK', 'أسود مطفي', 'Matt black', '#24272a', 15, 25, alu); color('bronze', 'BZ', 'برونزي', 'Bronze', '#6d5338', 16, 26, alu)

  const kits = (pre: string, k: number, heavy = 1): HardwareSet['kits'] => ([['turn', 1500, 80, 1000, 2300], ['tilt', 1700, 60, 1600, 1000], ['tt', 2600, 100, 1100, 2400], ['double', 4300, 100, 1000, 2400], ['door', 8900, 120, 1150, 2400], ['doorDouble', 14200, 120, 1100, 2400]] as const)
    .map(([kit, cost, maxKg, maxW, maxH]) => ({ kit, code: `${pre}-${kit.toUpperCase()}`, cost: Math.round(cost * k), maxKg: Math.round(maxKg * heavy), maxW, maxH }))
  const hardware = (id: string, ar: string, en: string, systemIds: string[], list: HardwareSet['kits']) => store.put<HardwareSet>('hardware', { id, companyId: cid, name: T(ar, en), supplierId: 'fitt', systemIds, active: true, isPublic: true, kits: list })
  hardware('std', 'إكسسوار عادي', 'Standard fittings', casement, kits('KS', 1)); hardware('secure', 'إكسسوار ضد الخلع', 'Burglar-resistant fittings', casement, kits('KR', 1.65, 1.3))
  hardware('hidden', 'مفصلات مخفية', 'Concealed hinges', ['nord82', 'line65'], kits('KH', 1.9).filter(k => ['turn', 'tt', 'double'].includes(k.kit)))
  hardware('roll', 'عجلات سحّاب', 'Slider rollers', ['glide'], [{ kit: 'slide', code: 'KG-STD', cost: 5200, maxKg: 150, maxW: 1900, maxH: 2650 }]); hardware('lift', 'رفع وسحب', 'Lift and slide', ['glide'], [{ kit: 'slide', code: 'KG-LIFT', cost: 11800, maxKg: 300, maxW: 1900, maxH: 2650 }])

  const extra = (x: Omit<Extra, 'companyId'>) => store.put<Extra>('extras', { companyId: cid, ...x })
  const ch = (id: string, c: string, ar: string, en: string, cost: number, per: Extra['choices'][number]['per'] = 'item', min = 0, maxW = 0, box = 0): Extra['choices'][number] => ({ id, code: c, name: T(ar, en), cost, per, min, maxW, box })
  extra({ id: 'fit', name: T('التركيب', 'Fitting'), supplierId: 'fitt', systemIds: all, required: true, choices: [ch('ours', '', 'تركيب من فريقنا', 'Fitted by us', 750, 'mPerim', 3), ch('swap', '', 'فك القديم وتركيب الجديد', 'Remove old, fit new', 1050, 'mPerim', 3), ch('none', '', 'توريد بس', 'Supply only', 0)] })
  extra({ id: 'shutter', name: T('أباجور', 'Roller shutter'), supplierId: 'shade', systemIds: casement, required: false, choices: [ch('belt', 'AB-01', 'شريط يدوي', 'Belt', 6200, 'm2', 1.5, 2600, 170), ch('motor', 'AB-02', 'موتور', 'Motor', 11400, 'm2', 1.5, 3000, 170)] })
  extra({ id: 'net', name: T('منخل', 'Insect screen'), supplierId: 'shade', systemIds: all, required: false, choices: [ch('fixed', 'MN-01', 'ثابت', 'Fixed', 1500, 'm2', 1), ch('pleat', 'MN-02', 'بليسيه', 'Pleated', 5200, 'm2', 1.5, 2400)] })
  extra({ id: 'sill', name: T('حافة خارجية', 'Outside sill'), supplierId: 'alu', systemIds: casement, required: false, choices: [ch('alu', 'SL-20', 'ألمنيوم 20 سم', 'Aluminium, 20 cm', 1250, 'mWidth', 1)] })
  store.put<Rules>('rules', { id: 'rules', companyId: cid, markup: { profiles: 65, glass: 55, hardware: 50, extras: 40, labour: 60 }, waste: 8, labourUnit: 1800, labourSash: 1400, labourM2: 900, minGlass: 0.3, safetyInDoors: true })

  // ---------- customers, visits, quotes and orders ----------
  const cat = readCatalog(store, cid)
  const people: [string, string, string, Stage, string | null, number][] = [
    ['c1', 'سوسن الحلبي', 'website', 'quoted', 'sales1', -5], ['c2', 'مدرسة الياسمين', 'referral', 'won', 'sales1', -40], ['c3', 'عمار درويش', 'showroom', 'measured', 'sales1', -3], ['c4', 'Oliver Grant', 'website', 'quoted', 'sales2', -9],
    ['c5', 'فندق البحيرة', 'referral', 'won', 'sales2', -75], ['c6', 'لمى قاسم', 'instagram', 'won', 'sales1', -110], ['c7', 'مجمّع النخيل', 'referral', 'won', 'sales2', -140], ['c8', 'طارق سعد', 'phone', 'lost', 'sales2', -48],
    ['c9', 'رهف عبود', 'website', 'lead', null, -1], ['c10', 'Elena Rossi', 'showroom', 'contacted', 'sales1', -2], ['c11', 'شبابيك المدينة', 'partner', 'won', 'manager', -60],
  ]
  people.forEach(([id, name, source, stage, ownerId, d], n) => store.put<Customer>('customers', {
    id, companyId: cid, name, source, stage, ownerId, createdAt: at(d).toISOString(), phone: `+1 555 03${pad(n + 10)}`, email: `${id}@example.com`, address: `حي ${n + 2}، بناية ${n * 3 + 1}`,
    notes: n === 0 ? [{ at: at(-4).toISOString(), by: 'يزن', text: 'بيت على شارع رئيسي، أهم شي عندها عزل الصوت.' }] : [],
  }))
  store.put<Partner>('partners', { id: 'partner1', companyId: cid, name: 'شبابيك المدينة', contact: 'نادر', phone: '+1 555 0320', token: 'demopartner', discountPct: 18, customerId: 'c11', active: true, createdAt: at(-60).toISOString() })
  const openDay = (d: number) => { while (company.settings.daysOff.includes(addDays(now, d).getDay())) d++; return dayOf(addDays(now, d)) }
  const visit = (id: string, customerId: string, userId: string | null, kind: Appointment['kind'], d: number, time: string, status: Appointment['status'], note = '') =>
    store.put<Appointment>('appointments', { id, companyId: cid, customerId, userId, kind, start: `${openDay(d)}T${time}`, mins: 60, status, note })
  visit('v1', 'c3', 'sales1', 'measure', 0, '11:00', 'confirmed', '5 شبابيك وباب بلكون'); visit('v2', 'c10', 'sales1', 'visit', 0, '14:00', 'confirmed'); visit('v3', 'c9', null, 'measure', 1, '10:00', 'requested', 'طلب من الموقع')
  visit('v4', 'c2', 'workshop', 'install', 2, '09:00', 'confirmed', 'الصفوف بالطابق الأول'); visit('v5', 'c4', 'sales2', 'visit', 3, '13:00', 'confirmed')

  const ctxAt = (d: Date): Ctx => ({ store, now: d, demo: true, company: store.get<Company>('companies', cid), log() {} })
  type W = [room: string, system: string, shape: string, w: number, h: number, qty: number, patch?: Partial<UnitInput> & { glass?: string }, status?: LineStatus]
  const lines = (ws: W[]): Line[] => ws.map(([room, sys, shape, width, height, qty, { glass: g, ...patch } = {}, status = 'included'], n) => {
    const first = shapeInput(cat, sys, shape, { width, height })
    const input: UnitInput = shapeInput(cat, sys, shape, { width, height }, { ...first, ...patch, options: { ...first.options, ...patch.options } })
    const paint = (x: UnitInput['root']): UnitInput['root'] => x.k === 'leaf' ? { ...x, glassId: g! } : { ...x, kids: x.kids.map(paint) }
    if (g) input.root = paint(input.root)
    return { id: `l${n + 1}${randomId(8)}`, room, qty, status, note: '', input, calc: priceLine(cat, input) }
  })
  const quote = (customerId: string, d: number, ws: W[], state: 'draft' | 'sent' | 'viewed' | 'declined' | 'approved', discount = 0, id = randomId(), token?: string) => {
    const q = draftQuote(ctxAt(at(d)), customerId, store.get<Customer>('customers', customerId)!.ownerId!, lines(ws))
    q.id = id
    if (token) q.token = token
    const v = q.versions[0]
    v.discount = { kind: 'pct', value: discount }
    if (state !== 'draft') Object.assign(v, { status: state === 'viewed' ? 'sent' : state, sentAt: at(d, 12).toISOString(), validUntil: dayOf(addDays(at(d), 21)) })
    if (state !== 'draft' && state !== 'sent') Object.assign(v, { viewedAt: at(d, 17).toISOString(), views: 3 })
    if (state === 'declined') Object.assign(v, { decidedAt: at(d + 3).toISOString(), reason: 'أجّلنا التجديد للسنة الجاية' })
    if (state === 'approved') Object.assign(v, { decidedAt: at(d + 2).toISOString(), signedBy: store.get<Customer>('customers', customerId)!.name, picked: v.lines.filter(l => l.status === 'optional').map(l => l.id) })
    return store.put('quotes', q)
  }
  const order = (customerId: string, d: number, ws: W[], stage: OrderStage, paid: number, discount = 0, id = randomId(), done?: (unit: number) => Station[]) => {
    const q = quote(customerId, d, ws, 'approved', discount), v = q.versions[0], totals = versionTotals(v), when = at(d + 2)
    store.put<Order>('orders', {
      id, companyId: cid, number: nextNumber(ctxAt(when), 'O'), quoteId: q.id, versionN: 1, customerId, ownerId: q.ownerId, createdAt: when.toISOString(), stage, history: [{ at: when.toISOString(), by: v.signedBy!, stage: 'confirmed' }],
      lines: v.lines, totals, currency: 'USD', due: dayOf(addDays(when, 21)), workNote: '', payments: paid ? [{ id: randomId(), at: when.toISOString(), amount: Math.round((totals.total * paid) / 100), method: 'transfer', by: 'هبة' }] : [],
    })
    let n = 0
    if (done) store.put<Progress>('progress', { id, companyId: cid, issued: true, done: Object.fromEntries(v.lines.flatMap(l => Array.from({ length: l.qty }, (_, k) => [`${l.id}.${k + 1}`, done(n++)]))) })
  }
  const everything = (): Station[] => ['cut', 'joined', 'glazed', 'checked']
  order('c7', -132, [['الشقق', 'nord70', 'two', 1500, 1300, 14], ['البلاكين', 'nord70', 'door', 900, 2150, 6]], 'installed', 100, 8)
  order('c6', -102, [['الصالون', 'glide', 'slide2', 2600, 2200, 1, { hardwareId: 'lift', colorOut: 'anth', colorIn: 'anth' }], ['المطبخ', 'line65', 'one', 800, 1100, 2, { colorOut: 'anth', colorIn: 'anth' }]], 'installed', 100)
  order('c5', -66, [['غرف الواجهة', 'nord82', 'pair', 1500, 1500, 10, { glass: 'lam', colorOut: 'anth' }]], 'installed', 100, 5)
  order('c11', -26, [['مشروع شارع الورد', 'nord70', 'two', 1400, 1200, 6]], 'ready', 50, 18, 'o3', everything)
  order('c2', -16, [['الصفوف', 'nord70', 'light', 1700, 1900, 5, { glass: 'dblsafe', hardwareId: 'secure' }], ['المدخل', 'line65', 'doorside', 1800, 2200, 1, { glass: 'lam', colorOut: 'anth', colorIn: 'anth' }]], 'making', 50, 5, 'o1', u => (u < 2 ? ['cut', 'joined', 'glazed'] : u < 4 ? ['cut', 'joined'] : u < 5 ? ['cut'] : []))
  order('c6', -4, [['غرفة النوم', 'nord82', 'two', 1600, 1400, 1, { colorOut: 'oak' }], ['الحمام', 'nord70', 'one', 600, 800, 1, { glass: 'frost' }]], 'ordered', 50, 0, 'o2')
  quote('c1', -2, [
    ['الصالون', 'nord82', 'three', 2600, 1500, 1, { glass: 'lam', colorOut: 'anth' }], ['غرفة النوم', 'nord82', 'pair', 1400, 1400, 2, { glass: 'lam', colorOut: 'anth', options: { shutter: 'belt' } }],
    ['البلكون', 'nord82', 'doorside', 1800, 2150, 1, { glass: 'lam', colorOut: 'anth' }], ['الحمام', 'nord70', 'one', 600, 700, 1, { glass: 'frost', colorOut: 'anth' }], ['المطبخ', 'nord82', 'one', 900, 1100, 1, { glass: 'lam', colorOut: 'anth', options: { net: 'pleat' } }, 'optional'],
  ], 'viewed', 4, 'q1', 'demoquote')
  quote('c4', -7, [['Living room', 'glide', 'slide3', 3600, 2200, 1, { hardwareId: 'lift', colorOut: 'black', colorIn: 'black' }], ['Study', 'line65', 'two', 1500, 1300, 1, { colorOut: 'black', colorIn: 'black' }]], 'sent')
  quote('c8', -42, [['البيت كله', 'nord70', 'two', 1500, 1400, 7, { colorOut: 'walnut', colorIn: 'walnut' }]], 'declined')
  quote('c3', 0, [['الصالون', 'nord70', 'three', 2400, 1400, 1], ['غرف النوم', 'nord70', 'two', 1500, 1300, 3, { options: { shutter: 'motor' } }]], 'draft', 0, 'q3')
  const wait = quote('c11', -1, [['فيلا التلة', 'line65', 'pair', 1600, 1500, 4, { colorOut: 'anth', colorIn: 'anth' }]], 'draft', 18)
  wait.versions[0].note = 'مشروع فيلا التلة'; store.put('quotes', wait)

  // ---------- store ----------
  const stock = (code: string, color: string, name: Text, unit: StockItem['unit'], qty: number, min: number) => {
    const item = store.put<StockItem>('stock', { id: randomId(), companyId: cid, code, color, name, unit, qty, min })
    if (qty) store.put<StockMove>('stockMoves', { id: randomId(), companyId: cid, itemId: item.id, delta: qty, reason: 'count', at: at(-20).toISOString(), by: 'أبو ماهر' })
  }
  const have = new Map<string, true>()
  // Enough for most of the waiting order, so its screen shows both cases.
  needs(jobsOf(store.get<Order>('orders', 'o2')!.lines)).forEach((n, k) => { have.set(`${n.code}|${n.color}`, true); stock(n.code, n.color, n.name, n.unit, k === 2 ? 0 : n.need + 3 + (k % 5), 4) })
  for (const x of Object.values(store.get<ProfileSystem>('systems', 'nord70')!.profiles)) if (!have.has(`${x.code}|W`) && !have.has(`${x.code}|`)) stock(x.code, x.code.startsWith('ST') ? '' : 'W', x.code.startsWith('ST') ? x.name : T(`${x.name.ar}، أبيض`, `${x.name.en}, White`), 'bar', 14, 6)
}
