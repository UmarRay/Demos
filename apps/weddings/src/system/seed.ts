import {
  DEFAULT_SETTINGS, addDays, computeTotals, dayOf, draftQuote, nextNumber, pad, randomId,
  type Appointment, type Company, type Ctx, type Customer, type Line, type LineStatus, type Order, type OrderStage, type Stage, type Store, type Supplier, type Text, type User,
} from '@sys/core'
import { bySupplier, needs } from './buying'
import { defaultRules, type Buy, type Design, type Ingredient, type Package, type RecipeItem, type Rental, type WeddingEvent } from './catalog'
import { designInput, priceLine } from './engine'
import { newEvent } from './events'
import type { LineInput } from './input'
import { readCatalog } from './methods'

const T = (ar: string, en: string): Text => ({ ar, en })

export function seedDemo(store: Store, now: Date) {
  const cid = 'demo'
  const at = (d: number, h = 10) => { const x = addDays(now, d); x.setHours(h, 15, 0, 0); return x }
  const company: Company = {
    id: cid, companyId: cid, slug: 'demo', name: T('بيت الياسمين', 'Yasmine House'), active: true, createdAt: at(-240).toISOString(), counters: {},
    settings: {
      ...DEFAULT_SETTINGS, taxPct: 10, depositPct: 30, phone: '+1 555 0140', email: 'hello@example.com', address: T('شارع الورد 7', '7 Flower Street'), closeHour: 19,
      intro: T('منصمم ورد عرسكم من باقة العروس لحد آخر طاولة، ومنركّبه ومنفكّه بإيدنا.', 'We design your wedding flowers from the bouquet to the last table, and set everything up and down ourselves.'),
      terms: T(
        'الحجز بيتثبت بالتوقيع والدفعة الأولى. الورد مادة طبيعية، وإذا نوع ما توفر منبدّله بنوع بنفس اللون والقيمة بعد ما نخبركم. تعديل عدد الطاولات مسموح لحد 21 يوم قبل الحفل. القطع المؤجرة بترجع لعنا بعد الحفل، والمكسور أو الناقص بينحسب بسعره.',
        'Your date is held by your signature and the deposit. Flowers are natural: if a variety is unavailable we replace it with one of the same colour and value, and tell you first. Table numbers can change until 21 days before the event. Rented pieces come back to us afterwards; broken or missing ones are charged.'),
    },
  }
  store.put('companies', company)
  store.put<Company>('companies', { ...company, id: 'noor', companyId: 'noor', slug: 'noor', name: T('ورد النور', 'Noor Flowers'), createdAt: at(-30).toISOString(), counters: {}, settings: { ...DEFAULT_SETTINGS } })
  store.put('rules', defaultRules('noor'))
  const rules = store.put('rules', { ...defaultRules(cid), blocked: [dayOf(at(33))] })

  // No passwords in the demo: people enter by picking a role, and an empty hash never matches a login.
  const user = (id: string, name: string, role: User['role'], maxDiscountPct: number, companyId = cid) =>
    store.put<User>('users', { id, companyId, name, email: `${id}@example.com`, hash: '', role, active: true, maxDiscountPct })
  user('owner', 'سلمى', 'owner', 100)
  user('manager', 'رامي', 'manager', 25)
  user('sales1', 'لينا', 'sales', 10)
  user('sales2', 'جاد', 'sales', 10)
  user('workshop', 'أم كرم', 'workshop', 0)
  user('platform', 'إدارة المنصة', 'platform', 0, 'platform')
  user('noor1', 'نور', 'owner', 100, 'noor')

  const supplier = (id: string, name: string, contact: string, n: string, leadDays: number) =>
    store.put<Supplier>('suppliers', { id, companyId: cid, name, contact, phone: `+1 555 01${n}`, email: `${id}@example.com`, leadDays })
  supplier('market', 'سوق الزهور الجديد', 'وسيم', '51', 3)
  supplier('import', 'Highland Stems', 'Ines', '52', 9)
  supplier('goods', 'مستودع الديكور', 'هدى', '53', 5)

  const ing = (id: string, ar: string, en: string, kind: Ingredient['kind'], look: Ingredient['look'], hex: string, supplierId: string, cost: number, pack: number, waste: number, unit: Ingredient['unit'] = 'stem', months: number[] = []) =>
    store.put<Ingredient>('ingredients', { id, companyId: cid, name: T(ar, en), kind, look, hex, supplierId, cost, pack, waste, unit, months, active: true })
  ing('ivory', 'جوري عاجي', 'Ivory rose', 'flower', 'rose', '#fbf1dc', 'market', 90, 25, 10)
  ing('blush', 'جوري وردي فاتح', 'Blush rose', 'flower', 'rose', '#f3bfb8', 'market', 95, 25, 10)
  ing('coral', 'جوري مرجاني', 'Coral rose', 'flower', 'rose', '#ee7f63', 'market', 95, 25, 10)
  ing('burgundy', 'جوري خمري', 'Burgundy rose', 'flower', 'rose', '#8a1f38', 'market', 110, 25, 10)
  ing('peony', 'فاوانيا', 'Peony', 'flower', 'peony', '#f29fb4', 'import', 380, 10, 8, 'stem', [4, 5, 6])
  ing('hydrangea', 'هورتنسيا بيضا', 'White hydrangea', 'flower', 'peony', '#eef2e2', 'import', 320, 10, 12)
  ing('tulip', 'توليب', 'Tulip', 'flower', 'tulip', '#f6c453', 'import', 85, 10, 10, 'stem', [12, 1, 2, 3, 4])
  ing('chamomile', 'بابونج', 'Chamomile', 'flower', 'daisy', '#ffffff', 'market', 40, 10, 15)
  ing('orchid', 'أوركيد', 'Orchid', 'flower', 'orchid', '#fdf6fb', 'import', 520, 6, 5)
  ing('gyp', 'جيبسوفيلا', 'Baby’s breath', 'flower', 'spray', '#ffffff', 'market', 75, 10, 5)
  ing('eucalyptus', 'أوكالبتوس', 'Eucalyptus', 'green', 'round', '#7fa08d', 'market', 65, 10, 5)
  ing('olive', 'غصن زيتون', 'Olive branch', 'green', 'frond', '#6d8052', 'market', 55, 10, 5)
  ing('vase', 'مزهرية زجاج واطية', 'Low glass bowl', 'supply', 'vase', '#cfe0dc', 'goods', 420, 12, 3, 'pc')
  ing('candle', 'شمعة', 'Pillar candle', 'supply', 'candle', '#fff3d6', 'goods', 110, 24, 2, 'pc')
  ing('foam', 'إسفنج ورد', 'Floral foam', 'supply', 'foam', '#5f8a68', 'goods', 130, 20, 5, 'pc')
  ing('ribbon', 'شريط حرير', 'Silk ribbon', 'supply', 'ribbon', '#e9c9bf', 'goods', 90, 25, 5, 'm')

  const design = (id: string, name: Text, about: Text, section: Design['section'], look: Design['look'], mins: number, r: [string, number][], more: Partial<Design> = {}) =>
    store.put<Design>('designs', { id, companyId: cid, name, about, section, look, mins, photo: '', recipe: r.map(([id, qty]): RecipeItem => ({ id, qty })), times: 0, fixed: 0, active: true, isPublic: true, shop: false, ...more })
  design('bridal', T('باقة العروس', 'Bridal bouquet'), T('جوري وهورتنسيا وأوكالبتوس بربطة حرير', 'Roses, hydrangea and eucalyptus tied in silk'), 'personal', 'bouquet', 50, [['ivory', 12], ['blush', 10], ['hydrangea', 2], ['eucalyptus', 6], ['gyp', 3], ['ribbon', 1.5]])
  design('maid', T('باقة وصيفة', 'Bridesmaid bouquet'), T('نسخة أصغر من باقة العروس', 'A smaller sister of the bridal bouquet'), 'personal', 'bouquet', 25, [['blush', 8], ['gyp', 3], ['eucalyptus', 4], ['ribbon', 1]])
  design('bout', T('وردة صدر', 'Boutonnière'), T('للعريس والأهل', 'For the groom and family'), 'personal', 'boutonniere', 10, [['ivory', 1], ['gyp', 1], ['olive', 1], ['ribbon', 0.3]])
  design('arch', T('قوس المراسم', 'Ceremony arch'), T('قوس ورد كامل للصور والكتاب', 'A full flower arch for the vows and photos'), 'ceremony', 'arch', 300, [['ivory', 70], ['blush', 60], ['hydrangea', 18], ['eucalyptus', 50], ['olive', 40], ['foam', 16]])
  design('aisle', T('ورد ممر', 'Aisle flowers'), T('تجميعة على طرف كل صف', 'A cluster at the end of each row'), 'ceremony', 'aisle', 15, [['blush', 5], ['gyp', 3], ['olive', 3], ['ribbon', 1]])
  design('low', T('سنتربيس واطي', 'Low centrepiece'), T('مزهرية زجاج وورد مدوّر، والضيوف بيشوفوا بعض', 'A rounded glass bowl that guests can see over'), 'reception', 'low', 30, [['ivory', 7], ['blush', 6], ['hydrangea', 1], ['eucalyptus', 4], ['vase', 1]])
  design('tall', T('سنتربيس عالي', 'Tall centrepiece'), T('كرة ورد فوق ستاند، والشموع تحتها', 'A flower ball on a stand with candles below'), 'reception', 'tall', 55, [['ivory', 16], ['blush', 10], ['hydrangea', 3], ['olive', 8], ['foam', 1], ['candle', 3]])
  design('garland', T('جدلة خضرا للطاولة', 'Table garland'), T('زيتون وأوكالبتوس وورد على طول الطاولة', 'Olive, eucalyptus and roses along the table'), 'reception', 'garland', 35, [['olive', 14], ['eucalyptus', 10], ['coral', 6]])
  design('cake', T('ورد الكيك', 'Cake flowers'), T('تنسيق للكيك وطاولته', 'Flowers for the cake and its table'), 'reception', 'cake', 25, [['blush', 6], ['ivory', 4], ['eucalyptus', 3]])
  design('stage', T('كوشة العرسان', 'Couple’s stage'), T('خلفية ورد وزوايا حول الكنبة', 'A flower wall with corners around the sofa'), 'reception', 'stage', 420, [['ivory', 110], ['blush', 90], ['hydrangea', 30], ['orchid', 12], ['eucalyptus', 60], ['olive', 40], ['foam', 24]])
  design('daybox', T('باقة اليوم', 'Bouquet of the day'), T('باقة مشكّلة من ورد السوق اليوم', 'A mixed bouquet from this morning’s market'), 'personal', 'bouquet', 15, [['coral', 9], ['chamomile', 6], ['eucalyptus', 4], ['ribbon', 1]], { shop: true, fixed: 6500 })
  design('redbox', T('باقة جوري خمري', 'Burgundy rose bouquet'), T('عشرين وردة خمرية', 'Twenty deep red roses'), 'personal', 'bouquet', 15, [['burgundy', 20], ['olive', 4], ['ribbon', 1]], { shop: true })
  design('bowlbox', T('مزهرية بابونج', 'Chamomile bowl'), T('خفيفة للطاولة أو هدية', 'A light table piece or gift'), 'personal', 'low', 15, [['chamomile', 18], ['tulip', 6], ['eucalyptus', 3], ['vase', 1]], { shop: true })

  const rental = (id: string, name: Text, about: Text, look: Rental['look'], stock: number, price: number, cost: number) =>
    store.put<Rental>('rentals', { id, companyId: cid, name, about, look, stock, price, cost, photo: '', active: true, isPublic: true })
  rental('chair', T('كرسي ذهبي', 'Gold chair'), T('مع مخدة عاجية', 'With an ivory cushion'), 'chair', 260, 600, 120)
  rental('frame', T('هيكل قوس', 'Arch frame'), T('حديد أبيض 2.4 متر', 'White steel, 2.4 m'), 'frame', 2, 12000, 2500)
  rental('stand', T('ستاند سنتربيس', 'Centrepiece stand'), T('ذهبي 80 سم', 'Gold, 80 cm'), 'stand', 24, 1400, 300)
  rental('lantern', T('فانوس', 'Lantern'), T('للممر والدرج', 'For aisles and stairs'), 'lantern', 40, 900, 180)
  rental('caketable', T('طاولة كيك', 'Cake table'), T('مدورة بيضا', 'Round, white'), 'table', 3, 4500, 900)
  rental('wall', T('خلفية كوشة', 'Stage backdrop'), T('ثلاث أقواس مخمل', 'Three velvet arches'), 'backdrop', 2, 28000, 6500)

  const pack = (id: string, name: Text, about: Text, items: Package['items']) => store.put<Package>('packages', { id, companyId: cid, name, about, items, active: true, isPublic: true })
  const d = (itemId: string, qty: number, per: Package['items'][number]['per'] = 'event') => ({ kind: 'design' as const, itemId, qty, per })
  const r = (itemId: string, qty: number, per: Package['items'][number]['per'] = 'event') => ({ kind: 'rental' as const, itemId, qty, per })
  pack('garden', T('حفلة حديقة', 'Garden party'), T('خفيفة وطبيعية، زيتون وأوكالبتوس', 'Light and natural, olive and eucalyptus'), [d('bridal', 1), d('bout', 2), d('garland', 1, 'table'), d('cake', 1), r('lantern', 12)])
  pack('classic', T('عرس كلاسيكي', 'Classic wedding'), T('المراسم والطاولات والكيك', 'Ceremony, tables and cake'), [d('bridal', 1), d('maid', 3), d('bout', 4), d('arch', 1), d('aisle', 10), d('low', 1, 'table'), d('cake', 1), r('frame', 1), r('caketable', 1)])
  pack('grand', T('ليلة كبيرة', 'Grand night'), T('كوشة كاملة وطاولات عالية', 'A full stage and tall tables'), [d('bridal', 1), d('maid', 5), d('bout', 6), d('arch', 1), d('aisle', 14), d('tall', 1, 'table'), d('stage', 1), d('cake', 1), r('frame', 1), r('wall', 1), r('stand', 1, 'table'), r('caketable', 1), r('chair', 1, 'guest')])

  // ---------- customers, visits, quotes and orders ----------
  const people: [string, string, string, Stage, string | null, number][] = [
    ['c1', 'ديما وكنان', 'website', 'quoted', 'sales1', -9], ['c2', 'رشا وفراس', 'referral', 'won', 'sales1', -70], ['c3', 'تالا وأنس', 'instagram', 'measured', 'sales1', -5],
    ['c4', 'Emma & Lucas', 'website', 'quoted', 'sales2', -14], ['c5', 'فندق البيلسان', 'referral', 'won', 'sales2', -95], ['c6', 'ميس وباسل', 'instagram', 'won', 'sales1', -160],
    ['c7', 'نادين وعمر', 'referral', 'won', 'sales2', -120], ['c8', 'هبة وزيد', 'instagram', 'lost', 'sales2', -60], ['c9', 'سارة وجواد', 'website', 'lead', null, -1], ['c10', 'Clara Novak', 'showroom', 'contacted', 'sales1', -2],
  ]
  people.forEach(([id, name, source, stage, ownerId, when], n) => store.put<Customer>('customers', {
    id, companyId: cid, name, source, stage, ownerId, createdAt: at(when).toISOString(), phone: `+1 555 02${pad(n + 40)}`, email: `${id}@example.com`, address: '',
    notes: n === 0 ? [{ at: at(-8).toISOString(), by: 'لينا', text: 'بدهم ألوان دافية وما بدهم ليليوم لأن ريحته قوية.' }] : [],
  }))
  // A visit never lands on the shop's day off.
  const openDay = (n: number) => { while (company.settings.daysOff.includes(addDays(now, n).getDay())) n++; return dayOf(addDays(now, n)) }
  const visit = (id: string, customerId: string, userId: string | null, kind: Appointment['kind'], n: number, time: string, status: Appointment['status'], note = '') =>
    store.put<Appointment>('appointments', { id, companyId: cid, customerId, userId, kind, start: `${openDay(n)}T${time}`, mins: 60, status, note })
  visit('v1', 'c3', 'sales1', 'measure', 0, '11:00', 'confirmed', 'بدهم يشوفوا عينة سنتربيس')
  visit('v2', 'c10', 'sales1', 'measure', 1, '15:00', 'confirmed')
  visit('v3', 'c9', null, 'measure', 2, '10:00', 'requested', 'طلب من الموقع')
  visit('v4', 'c2', 'sales1', 'visit', 3, '13:00', 'confirmed', 'معاينة القاعة ومدخل السيارة')

  const cat = readCatalog(store, cid)
  const ctxAt = (when: Date): Ctx => ({ store, now: when, demo: true, company: store.get<Company>('companies', cid), log() {} })
  const ROOM = { personal: 'باقات شخصية', ceremony: 'المراسم', reception: 'الاستقبال', rent: 'التأجير', crew: 'الخدمة' }
  type W = [what: string | Extract<LineInput, { type: 'delivery' | 'crew' }>, qty?: number, patch?: Record<string, unknown>, status?: LineStatus]
  const lines = (ws: W[]): Line[] => ws.map(([what, qty = 1, patch, status = 'included']) => {
    const found = typeof what === 'string' ? cat.designs.find(x => x.id === what) : undefined
    const input = (typeof what !== 'string' ? what : found ? { ...designInput(what), ...patch } : { type: 'rental', rentalId: what, adjust: 0 }) as LineInput
    return { id: randomId(), room: found ? ROOM[found.section] : typeof what === 'string' ? ROOM.rent : ROOM.crew, qty, status, note: '', input, calc: priceLine(cat, input) }
  })
  const quote = (customerId: string, n: number, ws: W[], state: 'draft' | 'sent' | 'viewed' | 'declined' | 'approved', event: Partial<WeddingEvent>, discount = 0, id = randomId(), token?: string) => {
    const q = draftQuote(ctxAt(at(n)), customerId, store.get<Customer>('customers', customerId)!.ownerId!, lines(ws))
    q.id = id
    if (token) q.token = token
    const v = q.versions[0]
    v.discount = { kind: 'pct', value: discount }
    if (state !== 'draft') Object.assign(v, { status: state === 'viewed' ? 'sent' : state, sentAt: at(n, 12).toISOString(), validUntil: dayOf(addDays(at(n), 14)) })
    if (state !== 'draft' && state !== 'sent') Object.assign(v, { viewedAt: at(n, 17).toISOString(), views: 3 })
    if (state === 'declined') Object.assign(v, { decidedAt: at(n + 4).toISOString(), reason: 'أجّلنا العرس للسنة الجاية' })
    if (state === 'approved') Object.assign(v, { decidedAt: at(n + 2).toISOString(), signedBy: store.get<Customer>('customers', customerId)!.name, picked: v.lines.filter(l => l.status === 'optional').map(l => l.id) })
    store.put('events', newEvent(q, rules, event))
    return store.put('quotes', q)
  }
  const order = (customerId: string, n: number, ws: W[], stage: OrderStage, paid: number, event: Partial<WeddingEvent>, discount = 0) => {
    const q = quote(customerId, n, ws, 'approved', event, discount)
    const v = q.versions[0]
    const totals = computeTotals(v.lines.map(l => ({ ...l, unitPrice: l.calc.unitPrice, unitCost: l.calc.unitCost })), v.discount, v.rules, v.picked)
    const when = at(n + 2)
    const e = store.get<WeddingEvent>('events', q.id)!
    if (stage === 'installed') store.put('events', { ...e, tasks: e.tasks.map(t => ({ ...t, done: true })), returned: { at: dayOf(addDays(new Date(`${e.date}T12:00`), 1)), by: 'أم كرم', broken: [] } })
    return store.put<Order>('orders', {
      id: randomId(), companyId: cid, number: nextNumber(ctxAt(when), 'O'), quoteId: q.id, versionN: 1, customerId, ownerId: q.ownerId, createdAt: when.toISOString(),
      stage, history: [{ at: when.toISOString(), by: v.signedBy!, stage: 'confirmed' }], lines: v.lines, totals, currency: 'USD', due: e.date, workNote: '',
      payments: paid ? [{ id: randomId(), at: when.toISOString(), amount: Math.round((totals.total * paid) / 100), method: 'transfer', by: 'رامي' }] : [],
    })
  }
  const on = (n: number) => dayOf(at(n))
  const step = (time: string, what: string, who: string, shared = false) => ({ id: randomId(), time, what, who, shared })
  const warm = ['#fbf1dc', '#f3bfb8', '#ee7f63', '#7fa08d'], deep = ['#8a1f38', '#f3bfb8', '#fbf1dc', '#6d8052'], white = ['#ffffff', '#fbf1dc', '#7fa08d']
  const van = (km: number, trips = 2): W => [{ type: 'delivery', km, trips }]
  const crew = (n: number, hours: number): W => [{ type: 'crew', people: n, hours, task: 'تركيب وفك' }]

  // Past events, with the flowers already bought and paid for.
  const past = [
    order('c6', -150, [['bridal'], ['maid', 3], ['bout', 5], ['arch'], ['frame'], ['low', 14], ['cake'], van(18), crew(4, 6)], 'installed', 100, { date: on(-88), venue: 'مزرعة السنديان', guests: 140, palette: warm }, 3),
    order('c7', -112, [['bridal', 1, { size: 'lush' }], ['bout', 4], ['tall', 16], ['stand', 16], ['stage'], ['wall'], van(9), crew(6, 7)], 'installed', 100, { date: on(-51), venue: 'صالة اللؤلؤ', guests: 160, palette: white }),
    order('c5', -80, [['low', 20, { size: 'small' }], ['garland', 4], van(6, 1)], 'installed', 100, { kind: 'corporate', date: on(-24), venue: 'فندق البيلسان', guests: 200, palette: white }, 5),
  ]
  const buy = (o: Order, factor: number) => {
    const e = store.get<WeddingEvent>('events', o.quoteId)!
    store.put('orders', { ...o, stage: 'ordered' })
    for (const g of bySupplier(ctxAt(now), cid, needs(ctxAt(now), cid, e.date, e.date))) store.put<Buy>('buys', {
      id: randomId(), companyId: cid, number: nextNumber({ store, company }, 'B'), supplierId: g.supplierId, status: 'received', createdAt: `${g.orderBy}T09:00:00.000Z`, needBy: g.needBy,
      items: g.items.map(({ ref, label, unit, pack, packs, est, by }) => ({ ref, label, unit, pack, packs, est, by, paid: Math.round(est * factor) })),
    })
    store.put('orders', o)
  }
  buy(past[0], 1.06); buy(past[1], 0.97); buy(past[2], 1.12)

  // Coming events: two in the same fortnight, so the shopping list has something to add up.
  order('c2', -60, [['bridal'], ['maid', 4], ['bout', 6], ['arch'], ['frame'], ['aisle', 12], ['lantern', 20], ['tall', 18], ['stand', 18], ['cake'], ['caketable'], ['chair', 180], van(22), crew(6, 8)], 'check', 60, {
    date: on(12), time: '18:30', venue: 'قصر الرمان، القاعة الكبيرة', guests: 180, palette: deep, style: 'كلاسيكي دافي، شموع كتير وضو خافت.',
    timeline: [step('10:00', 'وصول السيارة الأولى وتركيب القوس', 'أم كرم'), step('14:00', 'توزيع السنتربيس والشموع', 'فريق الطاولات'), step('16:30', 'تسليم باقة العروس وورد الصدر', 'لينا', true), step('18:30', 'بداية المراسم', '', true), step('01:00', 'فك القطع المؤجرة', 'أم كرم')],
  }, 5)
  order('c5', -20, [['low', 16], ['garland', 6], van(6, 1), crew(2, 4)], 'confirmed', 30, { kind: 'corporate', date: on(10), time: '20:00', venue: 'فندق البيلسان', guests: 160, palette: white, style: 'عشاء رسمي، أبيض وأخضر بس.' })
  order('c6', -6, [['redbox', 2]], 'confirmed', 100, { kind: 'shop', date: on(4), time: '12:00', venue: 'شارع النخيل 4', later: [], tasks: [] })

  // The quote behind the demo link.
  quote('c1', -4, [
    ['bridal'], ['maid', 4], ['bout', 5], ['arch'], ['frame'], ['aisle', 10], ['low', 15], ['tall', 3, {}, 'optional'], ['cake'], ['lantern', 16], ['stage', 1, {}, 'optional'], van(14), crew(5, 6),
  ], 'viewed', {
    date: on(76), time: '19:00', venue: 'حديقة التوت', guests: 150, palette: warm, style: 'حديقة مسائية، ألوان غروب، وكل شي طبيعي وفالت شوي.',
    timeline: [step('15:00', 'بداية التركيب', 'الفريق', true), step('17:30', 'تسليم الباقات للعروس', 'لينا', true), step('19:00', 'المراسم', '', true)],
  }, 4, 'q1', 'demoquote')
  // Same day as c2's wedding, and together they need more stands than the shop owns.
  quote('c4', -10, [['bridal', 1, { size: 'lush' }], ['bout', 4], ['stage'], ['wall'], ['tall', 10], ['stand', 10], van(30), crew(5, 7)], 'sent', { date: on(12), venue: 'Lakeside Pavilion', guests: 100, palette: white, style: 'All white, modern.' })
  quote('c8', -46, [['bridal'], ['arch'], ['frame'], ['low', 12]], 'declined', { date: on(40), venue: 'صالة اللؤلؤ', guests: 120 })
  quote('c3', 0, [['bridal'], ['bout', 2], ['garland', 8], ['cake']], 'draft', { kind: 'engagement', date: on(48), venue: 'بيت أهل العروس', guests: 80, palette: warm }, 0, 'q3')
}
