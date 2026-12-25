import {
  DEFAULT_SETTINGS, addDays, computeTotals, dayOf, draftQuote, nextNumber, pad, randomId,
  type Appointment, type Company, type Ctx, type Customer, type Line, type LineStatus, type Order, type OrderStage, type Stage, type Store, type Supplier, type Text, type User,
} from '@sys/core'
import { defaultPricing, type Dealer, type Finish, type Item, type Model, type Opening, type OptionGroup, type Region, type Rule, type SizeTable, type Wall } from './catalog'
import { defaultDesign, priceLine } from './engine'
import { resize } from './geometry'
import type { Design, LineInput } from './input'
import { readCatalog, type Plan, type SavedDesign } from './methods'

const T = (ar: string, en: string): Text => ({ ar, en })
const usd = (n: number) => Math.round(n * 100)
/** Invented prices: a start fee plus a rate per square metre, rounded to ten dollars. */
const table = (lengths: number[], widths: number[], start: number, rate: number): SizeTable => ({
  lengths, widths, prices: widths.map(w => lengths.map(l => (l < w ? null : usd(Math.round((start + (rate * w * l) / 1e6) / 10) * 10)))),
})

export function seedDemo(store: Store, now: Date) {
  const cid = 'demo'
  const at = (d: number, h = 10) => { const x = addDays(now, d); x.setHours(h, 15, 0, 0); return x }
  const company: Company = {
    id: cid, companyId: cid, slug: 'demo', name: T('بيوت السهل', 'Sahel Homes'), active: true, createdAt: at(-220).toISOString(), counters: {},
    settings: {
      ...DEFAULT_SETTINGS, taxPct: 10, unit: 'm', phone: '+1 555 0130', email: 'hello@example.com', address: T('المنطقة الصناعية، ساحة 7', 'Industrial Zone, Yard 7'), depositPct: 40, validDays: 21, closeHour: 17, visitMins: 90,
      intro: T('صمّم بيتك أو كرفانك، وشوف سعره وهو عم يتغيّر قدامك.', 'Design your house or caravan and watch the price follow every change.'),
      terms: T('الدفعة الأولى قبل بداية التصنيع، والباقي قبل التسليم. تجهيز الأرض ووصلات الكهربا والمي لحد البيت على الزبون.', 'The deposit is due before we start building, the balance before delivery. Preparing the ground and bringing power and water to the building are up to the customer.'),
    },
  }
  const other: Company = { ...company, id: 'rif', companyId: 'rif', slug: 'rif', name: T('أكواخ الريف', 'Rif Cabins'), createdAt: at(-25).toISOString(), counters: {}, settings: { ...DEFAULT_SETTINGS, unit: 'm' } }
  store.put('companies', company)
  store.put('companies', other)
  store.put('pricing', defaultPricing('rif'))
  store.put('pricing', { ...defaultPricing(cid), rent: { on: true, months: [24, 36, 60], yearlyPct: 12 } })

  // No passwords in the demo: people enter by picking a role, and an empty hash never matches a login.
  const user = (id: string, name: string, role: User['role'], maxDiscountPct: number, companyId = cid) => store.put<User>('users', { id, companyId, name, email: `${id}@example.com`, hash: '', role, active: true, maxDiscountPct })
  user('owner', 'هبة', 'owner', 100)
  user('manager', 'وائل', 'manager', 20)
  user('sales1', 'دانا', 'sales', 7)
  user('dealer1', 'فراس (وكيل المينا)', 'sales', 5)
  user('dealer2', 'جمانة (وكيلة الجبل)', 'sales', 5)
  user('workshop', 'أبو رامي', 'workshop', 0)
  user('platform', 'إدارة المنصة', 'platform', 0, 'platform')
  user('rif1', 'زياد', 'owner', 100, 'rif')

  const supplier = (id: string, name: string, contact: string, n: string, leadDays: number) => store.put<Supplier>('suppliers', { id, companyId: cid, name, contact, phone: `+1 555 01${n}`, email: `${id}@example.com`, leadDays })
  supplier('steel', 'هياكل الشرق', 'نبيل', '51', 12)
  supplier('panels', 'Panel & Clad Co', 'Iris', '52', 9)
  supplier('joinery', 'North Joinery', 'Owen', '53', 14)
  supplier('systems', 'كهربا ومي سيستمز', 'لؤي', '54', 6)

  const row = { companyId: cid, active: true }
  const houses = ['cabin', 'family'], caravans = ['caravan', 'work'], sites = ['office', 'kiosk'], all = [...houses, ...sites, ...caravans, 'garage']
  const model = (m: Omit<Model, 'companyId' | 'active' | 'isPublic' | 'costPct' | 'supplierId' | 'wheels' | 'innerWall'> & Partial<Model>) => store.put<Model>('models', { ...row, isPublic: true, costPct: 62, supplierId: 'steel', wheels: false, innerWall: { perM: usd(110), costPerM: usd(62), door: usd(190), doorCost: usd(105) }, ...m })
  model({ id: 'cabin', kind: 'house', name: T('كوخ الوادي', 'Valley cabin'), about: T('غرفة وحمّام ومطبخ صغير، للأرض أو الضيوف', 'One room with bath and small kitchen, for land or guests'), table: table([5000, 6000, 7000, 8000, 9000, 10000], [3000, 4000, 5000], 3200, 245), heights: [{ mm: 2500, perM: 0, costPerM: 0 }, { mm: 2800, perM: usd(24), costPerM: usd(13) }], roofs: [{ shape: 'gable', perM2: 0, costPerM2: 0 }, { shape: 'mono', perM2: usd(6), costPerM2: usd(3) }, { shape: 'flat', perM2: usd(9), costPerM2: usd(5) }], included: [{ openingId: 'glass', qty: 1 }, { openingId: 'win', qty: 2 }] })
  model({ id: 'family', kind: 'house', name: T('بيت العيلة', 'Family house'), about: T('غرفتين لأربع غرف، بيتركّب بأيام', 'Two to four bedrooms, up in days'), table: table([8000, 9000, 10000, 12000, 14000, 16000], [6000, 7000, 8000, 10000], 5400, 268), heights: [{ mm: 2700, perM: 0, costPerM: 0 }, { mm: 3000, perM: usd(28), costPerM: usd(15) }], roofs: [{ shape: 'gable', perM2: 0, costPerM2: 0 }, { shape: 'hip', perM2: usd(14), costPerM2: usd(8) }, { shape: 'flat', perM2: usd(11), costPerM2: usd(6) }], included: [{ openingId: 'steel', qty: 1 }, { openingId: 'win', qty: 4 }] })
  model({ id: 'office', kind: 'office', name: T('مكتب موقع', 'Site office'), about: T('للورشات والمدارس والعيادات المؤقتة', 'For building sites, classrooms and temporary clinics'), table: table([3000, 4000, 6000, 8000, 9000, 12000], [2400, 3000, 4000], 1500, 205), heights: [{ mm: 2500, perM: 0, costPerM: 0 }, { mm: 2700, perM: usd(18), costPerM: usd(10) }], roofs: [{ shape: 'flat', perM2: 0, costPerM2: 0 }, { shape: 'mono', perM2: usd(7), costPerM2: usd(4) }], included: [{ openingId: 'steel', qty: 1 }, { openingId: 'win', qty: 2 }] })
  model({ id: 'kiosk', kind: 'office', name: T('كشك حراسة', 'Guard kiosk'), about: T('كشك صغير جاهز للاستعمال', 'A small booth, ready to use'), table: table([1500, 2000, 2500, 3000], [1500, 2000], 900, 260), heights: [{ mm: 2400, perM: 0, costPerM: 0 }], roofs: [{ shape: 'flat', perM2: 0, costPerM2: 0 }, { shape: 'mono', perM2: usd(7), costPerM2: usd(4) }], included: [{ openingId: 'slim', qty: 1 }, { openingId: 'small', qty: 1 }] })
  model({ id: 'caravan', kind: 'caravan', name: T('كرفان رحّال', 'Rahhal caravan'), about: T('نوم ومطبخ وحمّام على دواليب', 'Bed, kitchen and bath on wheels'), wheels: true, costPct: 64, table: table([4000, 5000, 6000, 7000, 8000], [2200, 2400], 6800, 590), heights: [{ mm: 2200, perM: 0, costPerM: 0 }, { mm: 2400, perM: usd(30), costPerM: usd(17) }], roofs: [{ shape: 'round', perM2: 0, costPerM2: 0 }, { shape: 'flat', perM2: 0, costPerM2: 0 }], included: [{ openingId: 'slim', qty: 1 }, { openingId: 'cwin', qty: 3 }], innerWall: { perM: usd(130), costPerM: usd(75), door: usd(220), doorCost: usd(125) } })
  model({ id: 'work', kind: 'caravan', name: T('كرفان خدمة', 'Service caravan'), about: T('أكل سريع، عيادة متنقلة، ورشة', 'Street food, mobile clinic or workshop'), wheels: true, costPct: 64, table: table([3000, 4000, 5000, 6000], [2200, 2400], 4900, 470), heights: [{ mm: 2300, perM: 0, costPerM: 0 }], roofs: [{ shape: 'flat', perM2: 0, costPerM2: 0 }, { shape: 'round', perM2: usd(12), costPerM2: usd(7) }], included: [{ openingId: 'slim', qty: 1 }, { openingId: 'hatch', qty: 1 }] })
  model({ id: 'garage', kind: 'store', name: T('كراج ومستودع', 'Garage and store'), about: T('سيارة، عدة، أو تخزين', 'A car, tools or storage'), costPct: 60, table: table([4000, 5000, 6000, 7000, 9000], [3000, 4000, 6000], 1300, 128), heights: [{ mm: 2500, perM: 0, costPerM: 0 }, { mm: 3000, perM: usd(20), costPerM: usd(11) }], roofs: [{ shape: 'gable', perM2: 0, costPerM2: 0 }, { shape: 'mono', perM2: 0, costPerM2: 0 }], included: [{ openingId: 'shutter', qty: 1 }, { openingId: 'steel', qty: 1 }] })

  const c = (id: string, ar: string, en: string, hex: string) => ({ id, name: T(ar, en), hex })
  const finish = (id: string, part: Finish['part'], pattern: Finish['pattern'], ar: string, en: string, modelIds: string[], rate: number, cost: number, colors: Finish['colors']) => store.put<Finish>('finishes', { ...row, id, part, pattern, name: T(ar, en), modelIds, supplierId: 'panels', rate: usd(rate), cost: usd(cost), colors })
  finish('ribbed', 'wall', 'ribs', 'صاج مضلّع', 'Ribbed steel', all, 0, 0, [c('white', 'أبيض', 'White', '#eef0ee'), c('stone', 'حجري', 'Stone', '#b9b3a4'), c('blue', 'أزرق غامق', 'Deep blue', '#2f4f6d'), c('green', 'زيتوني', 'Olive', '#6b7350')])
  finish('timber', 'wall', 'boards', 'خشب معالج', 'Treated timber', ['cabin', 'family', 'office', 'garage'], 21, 12, [c('honey', 'عسلي', 'Honey', '#c18a4e'), c('walnut', 'جوزي', 'Walnut', '#7a5238'), c('char', 'فحمي', 'Charred', '#3a3634')])
  finish('cement', 'wall', 'smooth', 'ألواح إسمنتية', 'Fibre cement', ['family', 'cabin', 'office'], 26, 15, [c('chalk', 'طبشوري', 'Chalk', '#e3e0d8'), c('ash', 'رمادي', 'Ash', '#8f9492'), c('rust', 'صدئي', 'Rust', '#a4553a')])
  finish('sleek', 'wall', 'smooth', 'فايبر أملس', 'Smooth fibreglass', caravans, 18, 10, [c('white', 'أبيض', 'White', '#f4f5f3'), c('mint', 'نعنعي', 'Mint', '#a9d3c0'), c('sun', 'أصفر', 'Sunny', '#f0c545'), c('coral', 'مرجاني', 'Coral', '#e2725b')])
  finish('sheet', 'roof', 'ribs', 'صاج سقف معزول', 'Insulated roof sheet', all, 0, 0, [c('grey', 'رمادي', 'Grey', '#7d858a'), c('white', 'أبيض', 'White', '#e8eae8'), c('red', 'قرميدي', 'Brick red', '#96402f'), c('dark', 'غرافيت', 'Graphite', '#3d4347')])
  finish('shingle', 'roof', 'tiles', 'شينغل', 'Shingles', ['cabin', 'family', 'garage'], 17, 9, [c('dark', 'غرافيت', 'Graphite', '#474b4e'), c('brown', 'بني', 'Brown', '#6d4c3b'), c('green', 'أخضر', 'Green', '#48604f')])
  finish('vinyl', 'floor', 'planks', 'فينيل شكل خشب', 'Wood-look vinyl', all, 0, 0, [c('oak', 'بلوط', 'Oak', '#c9a677'), c('grey', 'رمادي', 'Grey', '#a5a19a')])
  finish('ceramic', 'floor', 'tiles', 'سيراميك', 'Ceramic tiles', ['cabin', 'family', 'office'], 24, 13, [c('sand', 'رملي', 'Sand', '#d8cbb2'), c('slate', 'أردوازي', 'Slate', '#6e7678')])
  finish('checker', 'floor', 'smooth', 'صاج مبرغل', 'Checker plate', ['garage', 'work', 'kiosk'], 15, 8, [c('steel', 'ستيل', 'Steel', '#9aa1a5')])
  finish('metal', 'trim', 'smooth', 'زوايا معدن', 'Metal trim', all, 0, 0, [c('white', 'أبيض', 'White', '#f7f8f6'), c('dark', 'غرافيت', 'Graphite', '#33383b'), c('brown', 'بني', 'Brown', '#5b3f30')])

  const opening = (id: string, look: Opening['look'], ar: string, en: string, w: number, h: number, sill: number, modelIds: string[], price: number, cost: number) => store.put<Opening>('openings', { ...row, id, look, name: T(ar, en), w, h, sill, modelIds, supplierId: 'joinery', price: usd(price), cost: usd(cost) })
  const built = ['cabin', 'family', 'office', 'garage']
  opening('steel', 'door', 'باب حديد', 'Steel door', 900, 2050, 0, built, 380, 215)
  opening('glass', 'glassdoor', 'باب زجاج', 'Glazed door', 900, 2050, 0, ['cabin', 'family', 'office'], 460, 265)
  opening('double', 'double', 'باب دفتين', 'Double door', 1500, 2050, 0, built, 690, 400)
  opening('patio', 'slider', 'باب سحّاب للحديقة', 'Sliding patio door', 2400, 2100, 0, ['cabin', 'family'], 1240, 730)
  opening('shutter', 'shutter', 'باب رول كراج', 'Roller garage door', 2400, 2200, 0, ['garage'], 880, 510)
  opening('slim', 'door', 'باب ضيّق', 'Slim door', 650, 1850, 0, ['caravan', 'work', 'kiosk'], 290, 165)
  opening('win', 'window', 'شباك دوبل', 'Double-glazed window', 1000, 1000, 1000, built, 210, 118)
  opening('wide', 'window', 'شباك عريض', 'Wide window', 1600, 1100, 900, ['cabin', 'family', 'office'], 330, 190)
  opening('view', 'window', 'شباك بانوراما', 'Picture window', 2200, 1500, 500, ['cabin', 'family'], 690, 405)
  opening('small', 'window', 'شباك حمّام', 'Small high window', 500, 500, 1500, [...built, 'kiosk'], 120, 66)
  opening('cwin', 'window', 'شباك كرفان', 'Caravan window', 900, 550, 1000, caravans, 185, 104)
  opening('port', 'round', 'شباك مدوّر', 'Porthole', 450, 450, 1150, ['caravan', 'cabin'], 160, 90)
  opening('hatch', 'window', 'شباك بيع', 'Serving hatch', 1800, 900, 1000, ['work'], 520, 300)

  const item = (id: string, look: Item['look'], ar: string, en: string, w: number, d: number, h: number, modelIds: string[], price: number, cost: number) => store.put<Item>('items', { ...row, id, look, name: T(ar, en), w, d, h, modelIds, supplierId: 'joinery', price: usd(price), cost: usd(cost) })
  item('kitchen', 'kitchen', 'مطبخ 2.4 م', 'Kitchen, 2.4 m', 2400, 600, 2100, ['cabin', 'family', 'office'], 1650, 980)
  item('minikitchen', 'kitchen', 'مطبخ صغير', 'Small kitchen', 1200, 600, 1800, ['cabin', 'office', ...caravans], 820, 480)
  item('bath', 'bath', 'حمّام كامل', 'Full bathroom', 1600, 1100, 2000, ['cabin', 'family', 'office'], 1900, 1150)
  item('minibath', 'bath', 'حمّام كرفان', 'Compact bathroom', 900, 900, 1900, ['caravan'], 1150, 690)
  item('bed', 'bed', 'تخت مزدوج', 'Double bed', 1600, 2000, 500, houses, 540, 310)
  item('campbed', 'bed', 'تخت كرفان', 'Caravan bed', 1400, 1900, 500, ['caravan'], 480, 280)
  item('bunk', 'bunk', 'تخت طابقين', 'Bunk bed', 900, 2000, 1650, [...houses, 'caravan', 'office'], 460, 265)
  item('sofa', 'sofa', 'كنباية', 'Sofa', 1800, 800, 800, houses, 420, 240)
  item('dinette', 'table', 'طاولة وكراسي', 'Table and seats', 1200, 1000, 750, ['cabin', 'family', 'caravan', 'office'], 310, 175)
  item('desk', 'desk', 'طاولة مكتب', 'Desk', 1400, 700, 750, ['office', 'kiosk', 'work', 'family'], 230, 130)
  item('closet', 'closet', 'خزانة', 'Wardrobe', 1200, 600, 2000, [...houses, 'office'], 390, 225)

  const ch = (id: string, ar: string, en: string, price = 0, cost = 0, per: OptionGroup['choices'][number]['per'] = 'item', shows: OptionGroup['choices'][number]['shows'] = '') => ({ id, name: T(ar, en), price: per === 'pct' ? price : usd(price), cost: per === 'pct' ? cost : usd(cost), per, shows })
  const option = (id: string, ar: string, en: string, modelIds: string[], required: boolean, supplierId: string, choices: OptionGroup['choices']) => store.put<OptionGroup>('options', { companyId: cid, id, name: T(ar, en), modelIds, required, supplierId, choices })
  option('insulation', 'العزل', 'Insulation', all, true, 'panels', [ch('standard', 'عادي 50 مم', 'Standard, 50 mm'), ch('plus', 'زيادة 75 مم', 'Extra, 75 mm', 14, 8, 'm2'), ch('snow', 'جبلي 100 مم', 'Mountain, 100 mm', 26, 15, 'm2')])
  option('power', 'الكهربا', 'Electrics', all, true, 'systems', [ch('none', 'بلا تمديدات', 'No wiring'), ch('basic', 'إنارة ومآخذ', 'Lights and sockets', 19, 11, 'm2'), ch('full', 'كاملة مع لوحة', 'Full, with a panel', 34, 20, 'm2')])
  option('water', 'المي والصرف', 'Water and drains', ['cabin', 'family', 'office', ...caravans], true, 'systems', [ch('none', 'بلا', 'None'), ch('mains', 'تمديد للشبكة', 'Connected to mains', 640, 370), ch('tank', 'خزان ومضخة', 'Tank and pump', 890, 520)])
  option('ground', 'القاعدة', 'Base', [...houses, ...sites, 'garage'], true, 'steel', [ch('blocks', 'قواعد نقطية', 'Pad supports', 9, 5, 'm2'), ch('slab', 'صبّة إسمنت', 'Concrete slab', 38, 24, 'm2', 'slab'), ch('ready', 'الأرض جاهزة عندي', 'My ground is ready')])
  option('axle', 'المحور', 'Axle', caravans, true, 'steel', [ch('single', 'محور واحد', 'Single axle'), ch('twin', 'محورين مع فرام', 'Twin axle with brakes', 950, 570)])
  option('porch', 'قدّام البيت', 'In front', ['cabin', 'family'], false, 'steel', [ch('steps', 'درج', 'Steps', 180, 100, 'item', 'steps'), ch('porch', 'تراس مسقوف', 'Covered porch', 260, 150, 'mLength', 'porch')])
  option('shade', 'مظلة', 'Awning', caravans, false, 'panels', [ch('awning', 'مظلة قماش بتنفتح', 'Fold-out awning', 520, 300, 'item', 'awning')])
  option('sun', 'طاقة شمسية', 'Solar power', ['cabin', 'family', 'office', ...caravans], false, 'systems', [ch('kit', 'ألواح مع بطارية', 'Panels with a battery', 2350, 1480, 'item', 'solar')])
  option('air', 'تكييف', 'Air conditioning', all.filter(x => x !== 'garage'), false, 'systems', [ch('split', 'وحدة حار وبارد', 'Heating and cooling unit', 720, 430, 'item', 'ac')])
  option('warranty', 'تمديد الكفالة', 'Longer warranty', all, false, 'steel', [ch('five', 'خمس سنين', 'Five years', 4, 1, 'pct')])

  const rule = (id: string, modelIds: string[], when: Rule['when'], effect: Rule['effect'], then: Rule['then'], ar: string, en: string) => store.put<Rule>('rules', { ...row, id, modelIds, when, effect, then, message: T(ar, en) })
  rule('twin', caravans, { on: 'length', min: 6000 }, 'need', { on: 'choice', group: 'axle', id: 'twin' }, 'كرفان 6 م وطالع بدو محورين', 'A caravan of 6 m or more needs a twin axle')
  rule('sunpower', all, { on: 'choice', group: 'sun', id: 'kit' }, 'ban', { on: 'choice', group: 'power', id: 'none' }, 'الطاقة الشمسية بدها تمديدات كهربا', 'Solar power needs wiring in the building')
  rule('airpower', all, { on: 'choice', group: 'air', id: 'split' }, 'ban', { on: 'choice', group: 'power', id: 'none' }, 'التكييف بدو تمديدات كهربا', 'Air conditioning needs wiring in the building')
  for (const id of ['kitchen', 'minikitchen', 'bath', 'minibath']) rule(`w${id}`, all, { on: 'item', id }, 'ban', { on: 'choice', group: 'water', id: 'none' }, 'المطبخ والحمّام بدهم مي وصرف', 'A kitchen or bathroom needs water and drains')
  rule('flatwide', ['family'], { on: 'roof', id: 'flat' }, 'ban', { on: 'width', min: 8000 }, 'السقف المستوي لعرض أقل من 8 م', 'A flat roof is for widths under 8 m')

  const region = (id: string, ar: string, en: string, codes: string[], markupPct: number, delivery: number, cost: number) => store.put<Region>('regions', { ...row, id, name: T(ar, en), codes, markupPct, delivery: usd(delivery), deliveryCost: usd(cost) })
  region('city', 'المدينة وحواليها', 'City and suburbs', ['10', '11'], 0, 350, 240)
  region('coast', 'الساحل', 'Coast', ['20', '21', '22'], 0, 620, 430)
  region('hills', 'الجبل', 'Mountains', ['30', '31'], 6, 980, 720)
  region('east', 'السهل الشرقي', 'Eastern plain', ['40'], 3, 760, 540)

  const dealer = (id: string, ar: string, en: string, code: string, userId: string, regionIds: string[], n: string, commissionPct: number) => store.put<Dealer>('dealers', { ...row, id, name: T(ar, en), code, userId, regionIds, phone: `+1 555 01${n}`, address: T('', ''), commissionPct })
  dealer('mina', 'معرض المينا', 'Mina Showroom', 'mina', 'dealer1', ['coast'], '61', 6)
  dealer('jabal', 'بيوت الجبل', 'Jabal Homes', 'jabal', 'dealer2', ['hills', 'east'], '62', 7)

  // ---------- ready plans ----------
  const cat = readCatalog(store, cid)
  type O = [openingId: string, wall: Wall, at: number]
  type W = [dir: 'across' | 'along', at: number, from: number, to: number, door?: boolean]
  type I = [itemId: string, x: number, z: number, turn?: 0 | 90 | 180 | 270]
  const design = (modelId: string, length: number, width: number, openings: O[], walls: W[], items: I[], options: Record<string, string>, more: Partial<Design> = {}): Design => {
    const d = defaultDesign(cat, modelId)
    return {
      ...d, length, width, options: { ...d.options, ...options }, ...more, finishes: { ...d.finishes, ...more.finishes },
      openings: openings.map(([openingId, wall, a], n) => ({ id: `o${n}`, openingId, wall, at: a })), walls: walls.map(([dir, a, from, to, door = false], n) => ({ id: `w${n}`, dir, at: a, from, to, door })),
      items: items.map(([itemId, x, z, turn = 0], n) => ({ id: `i${n}`, itemId, x, z, turn })),
    }
  }
  const D = design(defaultDesign(cat, 'cabin').modelId, 8000, 4000, [], [], [], {}).finishes
  const f = (wall: string, wc: string, roof: string, rc: string, trim = 'white'): Design['finishes'] => ({ ...D, wall: { id: wall, color: wc }, roof: { id: roof, color: rc }, trim: { id: 'metal', color: trim } })
  const cabin = design('cabin', 8000, 4000, [['glass', 'front', 2600], ['wide', 'front', 4700], ['small', 'back', 800], ['win', 'back', 3100], ['win', 'right', 1500]], [['along', 1900, 100, 2150], ['across', 2100, 100, 1900, true]],
    [['bath', 100, 100], ['kitchen', 2400, 100], ['bed', 5900, 100, 90], ['sofa', 4800, 3100, 180]], { power: 'basic', water: 'mains', porch: 'porch' }, { finishes: f('timber', 'honey', 'shingle', 'dark', 'dark') })
  const family = design('family', 12000, 8000, [['steel', 'front', 3500], ['wide', 'front', 5200], ['win', 'front', 9300], ['small', 'back', 900], ['win', 'back', 3200], ['win', 'back', 9300], ['win', 'left', 5000]],
    [['across', 2300, 100, 2500, true], ['along', 2500, 100, 2350], ['across', 7500, 100, 4000, true], ['across', 7500, 4000, 7900, true], ['along', 4000, 7450, 11900]],
    [['bath', 100, 100], ['kitchen', 2600, 100], ['sofa', 100, 4600, 270], ['dinette', 4800, 3800], ['bed', 9000, 100], ['closet', 7600, 100], ['bed', 9000, 5900, 180], ['closet', 7600, 7300, 180]], { power: 'full', water: 'mains', insulation: 'plus' }, { finishes: f('cement', 'chalk', 'sheet', 'red', 'dark') })
  const office = design('office', 6000, 3000, [['steel', 'front', 700], ['win', 'front', 2000], ['win', 'front', 4300], ['win', 'back', 4500]], [['across', 3500, 100, 2900, true]], [['desk', 1700, 100], ['desk', 4400, 100], ['closet', 200, 100]], { power: 'basic', air: 'split' }, { finishes: f('ribbed', 'blue', 'sheet', 'white') })
  const caravan = design('caravan', 6000, 2400, [['slim', 'front', 2700], ['cwin', 'front', 1100], ['cwin', 'front', 4300], ['cwin', 'back', 1500], ['port', 'back', 3300]], [], [['campbed', 4000, 100, 90], ['minibath', 3000, 100], ['minikitchen', 1700, 100], ['dinette', 100, 500, 270]], { power: 'basic', water: 'tank', axle: 'twin', shade: 'awning' }, { finishes: { ...f('sleek', 'mint', 'sheet', 'white'), floor: { id: 'vinyl', color: 'oak' } } })
  const work = design('work', 4000, 2200, [['hatch', 'front', 700], ['slim', 'right', 700]], [], [['minikitchen', 400, 100], ['desk', 1700, 100]], { power: 'full', water: 'tank', shade: 'awning' }, { finishes: f('sleek', 'coral', 'sheet', 'white') })
  const garage = design('garage', 6000, 4000, [['shutter', 'left', 800], ['steel', 'front', 4400], ['win', 'front', 1800]], [], [], { power: 'basic' }, { finishes: f('ribbed', 'green', 'sheet', 'dark', 'dark') })
  const plan = (id: string, ar: string, en: string, aAr: string, aEn: string, input: Design) => store.put<Plan>('plans', { id, companyId: cid, name: T(ar, en), about: T(aAr, aEn), input, isPublic: true })
  plan('p1', 'كوخ نهاية الأسبوع', 'Weekend cabin', 'غرفة وحمّام ومطبخ وتراس', 'One room, bath, kitchen and porch', cabin)
  plan('p2', 'بيت غرفتين', 'Two-bedroom house', 'صالون مفتوح وغرفتين نوم', 'Open living room and two bedrooms', family)
  plan('p3', 'كرفان العيلة', 'Family caravan', 'تخت وطاولة وحمّام ومظلة', 'Bed, table, bath and awning', caravan)
  plan('p4', 'مكتب غرفتين', 'Two-room office', 'استقبال ومكتب مدير', 'Reception and a private office', office)
  plan('p5', 'كرفان أكل', 'Food caravan', 'شباك بيع وخط تحضير', 'Serving hatch and prep line', work)
  plan('p6', 'كراج سيارة', 'One-car garage', 'باب رول وباب جانبي', 'Roller door and side door', garage)

  // ---------- customers, visits, quotes and orders ----------
  const people: [string, string, string, Stage, string | null, number][] = [
    ['c1', 'مازن العلي', 'website', 'quoted', 'sales1', -7], ['c2', 'مدرسة الأمل', 'referral', 'won', 'sales1', -52], ['c3', 'لمى درويش', 'website', 'measured', 'sales1', -5],
    ['c4', 'Theo Marsh', 'dealer', 'quoted', 'dealer1', -13], ['c5', 'شركة رُكن للمقاولات', 'referral', 'won', 'sales1', -90], ['c6', 'سلمى نجار', 'dealer', 'won', 'dealer1', -75],
    ['c7', 'مزرعة الزيتون', 'showroom', 'won', 'dealer2', -130], ['c8', 'حسام بيطار', 'instagram', 'lost', 'sales1', -48], ['c9', 'رولا سمعان', 'website', 'lead', null, -1], ['c10', 'Iva Lind', 'dealer', 'contacted', 'dealer1', -3], ['c11', 'أنس طه', 'phone', 'contacted', 'sales1', -2],
  ]
  people.forEach(([id, name, source, stage, ownerId, d], n) => store.put<Customer>('customers', {
    id, companyId: cid, name, source, stage, ownerId, createdAt: at(d).toISOString(), phone: `+1 555 03${pad(n + 10)}`, email: `${id}@example.com`, address: `عقار ${n + 14}، طريق ${n * 3 + 2}`,
    notes: n === 0 ? [{ at: at(-6).toISOString(), by: 'دانا', text: 'بدو البيت قبل الصيف، والأرض فيها ميلان خفيف.' }] : [],
  }))
  const openDay = (d: number) => { while (company.settings.daysOff.includes(addDays(now, d).getDay())) d++; return dayOf(addDays(now, d)) }
  const visit = (id: string, customerId: string, userId: string | null, kind: Appointment['kind'], d: number, time: string, status: Appointment['status'], note = '') => store.put<Appointment>('appointments', { id, companyId: cid, customerId, userId, kind, start: `${openDay(d)}T${time}`, mins: 90, status, note })
  visit('v1', 'c11', 'sales1', 'measure', 0, '10:30', 'confirmed', 'فحص مدخل الشاحنة')
  visit('v2', 'c10', 'dealer1', 'visit', 1, '13:00', 'confirmed')
  visit('v3', 'c9', null, 'measure', 2, '12:00', 'requested', 'طلب من الموقع')
  visit('v4', 'c2', 'workshop', 'install', 3, '09:00', 'confirmed', 'رافعة من جهة الملعب')

  const ctxAt = (d: Date): Ctx => ({ store, now: d, demo: true, company: store.get<Company>('companies', cid), log() {} })
  type L = [name: string, input: LineInput, qty?: number, status?: LineStatus]
  const lines = (ls: L[]): Line[] => ls.map(([room, input, qty = 1, status = 'included']) => ({ id: randomId(), room, qty, status, note: '', input, calc: priceLine(cat, input) }))
  const quote = (customerId: string, d: number, ls: L[], state: 'draft' | 'sent' | 'viewed' | 'declined' | 'approved', discount = 0, id = randomId(), token?: string) => {
    const q = draftQuote(ctxAt(at(d)), customerId, store.get<Customer>('customers', customerId)!.ownerId!, lines(ls))
    q.id = id
    if (token) q.token = token
    const v = q.versions[0]
    v.discount = { kind: 'pct', value: discount }
    if (state !== 'draft') Object.assign(v, { status: state === 'viewed' ? 'sent' : state, sentAt: at(d, 12).toISOString(), validUntil: dayOf(addDays(at(d), 21)) })
    if (state !== 'draft' && state !== 'sent') Object.assign(v, { viewedAt: at(d, 17).toISOString(), views: 3 })
    if (state === 'declined') Object.assign(v, { decidedAt: at(d + 4).toISOString(), reason: 'أجّل المشروع للسنة الجاية' })
    if (state === 'approved') Object.assign(v, { decidedAt: at(d + 3).toISOString(), signedBy: store.get<Customer>('customers', customerId)!.name, picked: v.lines.filter(l => l.status === 'optional').map(l => l.id) })
    return store.put('quotes', q)
  }
  const order = (customerId: string, d: number, ls: L[], stage: OrderStage, paid: number, discount = 0) => {
    const q = quote(customerId, d, ls, 'approved', discount), v = q.versions[0], when = at(d + 3)
    const totals = computeTotals(v.lines.map(l => ({ ...l, unitPrice: l.calc.unitPrice, unitCost: l.calc.unitCost })), v.discount, v.rules, v.picked)
    store.put<Order>('orders', {
      id: randomId(), companyId: cid, number: nextNumber(ctxAt(when), 'O'), quoteId: q.id, versionN: 1, customerId, ownerId: q.ownerId, createdAt: when.toISOString(), stage, history: [{ at: when.toISOString(), by: v.signedBy!, stage: 'confirmed' }],
      lines: v.lines, totals, currency: 'USD', due: dayOf(addDays(when, 45)), workNote: '', payments: paid ? [{ id: randomId(), at: when.toISOString(), amount: Math.round((totals.total * paid) / 100), method: 'transfer', by: 'وائل' }] : [],
    })
  }
  const to = (d: Design, regionId: string, more: Partial<Design> = {}): Design => ({ ...d, regionId, ...more, options: { ...d.options, ...more.options } })
  const crane: LineInput = { type: 'custom', title: 'رافعة وتنزيل', price: usd(420), cost: usd(300) }
  const guard = { ...defaultDesign(cat, 'kiosk'), regionId: 'city' }
  order('c7', -124, [['بيت العمال', to(resize(family, { length: 14000 }, cat), 'east')]], 'installed', 100, 4)
  order('c5', -86, [['مكاتب الورشة', to(office, 'city'), 3], ['حراسة', guard, 2]], 'installed', 100, 5)
  order('c6', -69, [['الشاليه', to(cabin, 'coast')], ['تنزيل', crane]], 'installed', 100)
  order('c2', -46, [['صفوف مؤقتة', to(resize(office, { length: 9000 }, cat), 'city'), 4]], 'ready', 40, 6)
  order('c6', -20, [['الكرفان', to(caravan, 'coast')]], 'making', 40)
  order('c5', -7, [['مستودع عدة', to(garage, 'city')]], 'confirmed', 0)
  quote('c1', -4, [['البيت', to(family, 'hills', { options: { insulation: 'snow' } })], ['تنزيل', crane], ['بيت الضيوف', to(cabin, 'hills'), 1, 'optional']], 'viewed', 3, 'q1', 'demoquote')
  quote('c4', -10, [['Beach trip', to(caravan, 'coast')]], 'sent')
  quote('c8', -44, [['الكشك', to(work, 'city')]], 'declined')
  quote('c3', 0, [['الكوخ', to(cabin, 'coast')]], 'draft', 0, 'q3')

  const saved = (id: string, name: string, d: number, inputs: Design[], more: Partial<SavedDesign> = {}) => store.put<SavedDesign>('designs', { id, companyId: cid, key: randomId(24), name, dealerId: '', ownerId: null, customerId: null, quoteId: null, versions: inputs.map((input, n) => ({ n: n + 1, at: at(d + n).toISOString(), by: '', input })), ...more })
  saved('demodesign000001', 'بيت الأرض', -9, [resize(family, { length: 10000 }, cat), family], { ownerId: 'sales1', customerId: 'c1', quoteId: 'q1' })
  saved('demodesign000002', 'كرفان الصيف', -2, [caravan], { dealerId: 'mina', ownerId: 'dealer1' })
  saved('demodesign000003', '', -1, [garage])
}
