import { DEFAULT_SETTINGS, addDays, dayOf, nextNumber, pad, type Appointment, type Company, type Ctx, type Customer, type Stage, type Store, type Text, type User } from '@sys/core'
import { baseline, defaultLending, newChoice, newFacts } from './engine'
import { latest, newPlan, newVersion, readCatalog, scenario } from './methods'
import { FILE_STAGES, type Choice, type Facts, type FeeItem, type FeeTemplate, type FileStage, type Goal, type Lending, type LoanFile, type LoanProduct, type RateStep } from './model'

const T = (ar: string, en: string): Text => ({ ar, en })
const usd = (n: number) => n * 100

/** Every rate, fee and limit below is invented. None of them comes from a lender or a market. */
export function seedDemo(store: Store, now: Date) {
  const cid = 'demo'
  const at = (d: number, h = 10) => { const x = addDays(now, d); x.setHours(h, 15, 0, 0); return x }
  const company: Company = {
    id: cid, companyId: cid, slug: 'demo', name: T('سقف للتمويل السكني', 'Saqf Home Loans'), active: true, createdAt: at(-900).toISOString(), counters: {},
    settings: {
      ...DEFAULT_SETTINGS, phone: '+1 555 0300', email: 'hello@example.com', address: T('ساحة البرج 7، الطابق الثاني', '7 Tower Square, second floor'),
      intro: T('احسب قسطك، قارن أكتر من قرض، واحكي مع مستشار قبل ما توقّع على شي.', 'Work out your payment, compare loans and talk to an adviser before you sign anything.'), closeHour: 17, validDays: 10,
    },
  }
  const amal: Company = { ...company, id: 'amal', companyId: 'amal', slug: 'amal', name: T('أمل للقروض السكنية', 'Amal Mortgages'), createdAt: at(-40).toISOString(), counters: {}, settings: { ...DEFAULT_SETTINGS } }
  store.put('companies', company)
  store.put('companies', amal)

  // No passwords in the demo: people enter by picking a role, and an empty hash never matches a login.
  const user = (id: string, name: string, role: User['role'], maxDiscountPct: number, companyId = cid) => store.put<User>('users', { id, companyId, name, email: `${id}@example.com`, hash: '', role, active: true, maxDiscountPct })
  user('owner', 'هدى', 'owner', 100)
  user('manager', 'نبيل', 'manager', 50)
  user('sales1', 'سارة', 'sales', 20)
  user('sales2', 'يزن', 'sales', 20)
  user('workshop', 'مها', 'workshop', 0)
  user('platform', 'إدارة المنصة', 'platform', 0, 'platform')
  user('amal1', 'أمل', 'owner', 100, 'amal')

  const ladder = (base: number): RateStep[] => [-1, 0, 1, 2].map(points => ({ points, ratePct: Math.round((base - points * 0.25) * 1000) / 1000 }))
  const loan = (p: Partial<LoanProduct> & { id: string; name: Text; about: Text }) => store.put<LoanProduct>('loanProducts', {
    companyId: cid, active: true, isPublic: true, use: 'first', months: 360, interestOnly: 0, fixedMonths: 0, laterRatePct: 0, rates: ladder(6), minLoan: usd(40_000), maxLoan: usd(1_500_000), maxLtvPct: 95, insurancePct: 0.6, marginPct: 1.1, ...p,
  })
  loan({ id: 'fixed30', name: T('ثابت 30 سنة', '30-year fixed'), about: T('أقل قسط، ونفس القسط لآخر يوم', 'The lowest payment, and it never changes'), rates: ladder(6.25) })
  loan({ id: 'fixed20', name: T('ثابت 20 سنة', '20-year fixed'), about: T('قسط أعلى شوي وفوائد أقل بكتير', 'A little more each month, much less interest'), months: 240, rates: ladder(5.95) })
  loan({ id: 'fixed15', name: T('ثابت 15 سنة', '15-year fixed'), about: T('بتخلص بنص المدة وبتدفع أقل فوائد', 'Done in half the time with the least interest'), months: 180, rates: ladder(5.5), marginPct: 0.9 })
  loan({ id: 'step7', name: T('ثابت 7 سنين وبعدها متغيّر', 'Fixed 7 years, then variable'), about: T('قسط أخف بالبداية، ومناسب إذا ناوي تبيع قبل 7 سنين', 'Lighter at first. Suits a sale within 7 years'), fixedMonths: 84, laterRatePct: 7.75, rates: ladder(5.6), maxLtvPct: 90 })
  loan({ id: 'equity', name: T('قرض ثاني بضمان البيت', 'Home-equity line'), about: T('بيضل قرضك الأول متل ما هو، أول 10 سنين فوائد بس', 'Your first loan stays. Interest only for 10 years'), use: 'second', isPublic: false, interestOnly: 120, months: 300, rates: [{ points: 0, ratePct: 8.25 }], minLoan: usd(10_000), maxLoan: usd(300_000), maxLtvPct: 85, insurancePct: 0, marginPct: 1.5 })

  const fee = (id: string, ar: string, en: string, group: FeeItem['group'], kind: FeeItem['kind'], value: number): FeeItem => ({ id, name: T(ar, en), group, kind, value })
  const common = [fee('file', 'فتح ودراسة الملف', 'File review', 'lender', 'amount', usd(950)), fee('valuation', 'تقييم العقار', 'Property valuation', 'services', 'amount', usd(550)), fee('check', 'تقرير الائتمان', 'Credit report', 'services', 'amount', usd(60))]
  store.put<FeeTemplate>('feeTemplates', { id: 'buy', companyId: cid, name: T('رسوم الشراء', 'Purchase fees'), goal: 'purchase', active: true, items: [
    ...common, fee('lawyer', 'أتعاب قانونية ونقل ملكية', 'Legal and title work', 'services', 'amount', usd(1400)), fee('register', 'تسجيل عقاري', 'Property registration', 'government', 'pctPrice', 0.4),
    fee('tax', 'ضريبة عقار مقدّمة', 'Property tax in advance', 'prepaid', 'monthsTax', 3), fee('cover', 'تأمين بيت مقدّم', 'Home insurance in advance', 'prepaid', 'monthsInsurance', 12)] })
  store.put<FeeTemplate>('feeTemplates', { id: 'refi', companyId: cid, name: T('رسوم إعادة التمويل', 'Refinance fees'), goal: 'refinance', active: true, items: [
    ...common, fee('lawyer', 'أتعاب قانونية', 'Legal work', 'services', 'amount', usd(800)), fee('register', 'تسجيل الرهن', 'Mortgage registration', 'government', 'pctLoan', 0.15)] })
  store.put<FeeTemplate>('feeTemplates', { id: 'light', companyId: cid, name: T('رسوم مخففة للقرض الثاني', 'Light fees for a second loan'), goal: 'refinance', active: true, items: [fee('file', 'فتح ملف', 'File opening', 'lender', 'amount', usd(350)), fee('register', 'تسجيل الرهن', 'Mortgage registration', 'government', 'pctLoan', 0.15)] })
  store.put<Lending>('lending', defaultLending(cid))

  // ---------- customers ----------
  const people: [string, string, string, Stage, string | null, number, string][] = [
    ['c1', 'لينا الأحمد', 'website', 'quoted', 'sales1', -9, 'بدها تسكن قبل بداية المدارس، والقسط أهم شي عندها.'], ['c2', 'طارق سلوم', 'referral', 'quoted', 'sales1', -14, 'عنده قرض سيارة وبطاقة ائتمان بدّه يخلص منهم.'], ['c3', 'Emma Hart', 'website', 'measured', 'sales1', -3, ''],
    ['c4', 'عائلة درويش', 'showroom', 'won', 'sales1', -48, ''], ['c5', 'وسيم قاسم', 'referral', 'won', 'sales2', -75, ''], ['c6', 'Daniel Reed', 'phone', 'won', 'sales1', -110, ''],
    ['c7', 'رولا حمدان', 'referral', 'won', 'sales1', -800, ''], ['c8', 'فادي نجار', 'website', 'won', 'sales2', -760, ''], ['c9', 'نجوى صالح', 'instagram', 'quoted', 'sales2', -30, ''],
    ['c10', 'مازن زيدان', 'website', 'lost', 'sales2', -52, ''], ['c11', 'جمانة عثمان', 'website', 'lead', null, -1, ''], ['c12', 'Omar Fields', 'phone', 'contacted', 'sales1', -2, ''],
  ]
  people.forEach(([id, name, source, stage, ownerId, d, note], n) => store.put<Customer>('customers', {
    id, companyId: cid, name, source, stage, ownerId, createdAt: at(d).toISOString(), phone: `+1 555 04${pad(n + 10)}`, email: `${id}@example.com`, address: '',
    notes: note ? [{ at: at(d + 1).toISOString(), by: ownerId === 'sales2' ? 'يزن' : 'سارة', text: note }] : [],
  }))
  // A meeting never lands on a day off.
  const openDay = (d: number) => { while (company.settings.daysOff.includes(addDays(now, d).getDay())) d++; return dayOf(addDays(now, d)) }
  const visit = (id: string, customerId: string, userId: string | null, kind: Appointment['kind'], d: number, time: string, status: Appointment['status'], note = '') =>
    store.put<Appointment>('appointments', { id, companyId: cid, customerId, userId, kind, start: `${openDay(d)}T${time}`, mins: 60, status, note })
  visit('v1', 'c12', 'sales1', 'measure', 0, '12:00', 'confirmed', 'أول بيت، بدّه يفهم الفرق بين المدد')
  visit('v2', 'c11', null, 'measure', 1, '10:00', 'requested', 'طلب من الموقع')
  visit('v3', 'c4', 'sales1', 'install', 3, '11:00', 'confirmed', 'توقيع العقد')
  visit('v4', 'c9', 'sales2', 'visit', 2, '13:00', 'confirmed')
  visit('v5', 'c3', 'sales1', 'measure', -2, '15:00', 'done')

  // ---------- plans and loan files ----------
  const cat = readCatalog(store, cid)
  const ctxAt = (when: Date): Ctx => ({ store, now: when, demo: true, company, log: () => {} })
  const buy = (price: number, income: number, more: Partial<Facts> = {}): Facts => ({ ...newFacts('purchase', usd(price), cat.lending.rules), income: usd(income), ...more })
  const refi = (price: number, income: number, balance: number, ratePct: number, payment: number, more: Partial<Facts> = {}): Facts =>
    ({ ...newFacts('refinance', usd(price), cat.lending.rules), income: usd(income), current: { balance: usd(balance), ratePct, payment: usd(payment) }, ...more })
  type Opt = Partial<Choice> & { p: string }
  const choices = (goal: Goal, list: Opt[]): Choice[] => list.map(({ p, ...o }, i) => ({ ...newChoice(`o${i + 1}`, cat.products.find(x => x.id === p)!, cat.fees.find(x => x.id === (goal === 'purchase' ? 'buy' : 'refi'))!, 0), ...o }))
  type State = 'draft' | 'sent' | 'viewed' | 'declined' | 'approved'
  /** oldRate: the plan was made when every rate was this much higher. */
  const plan = (id: string, customerId: string, d: number, facts: Facts, opts: Opt[], state: State, o: { message?: string; stay?: number; best?: string; token?: string; views?: number; oldRate?: number } = {}) => {
    const when = at(d), then = o.oldRate ? { ...cat, products: cat.products.map(p => ({ ...p, rates: p.rates.map(r => ({ ...r, ratePct: r.ratePct + o.oldRate! })) })) } : cat
    const v = newVersion({ now: when }, company, cat, 1, facts)
    Object.assign(v, { scenarios: choices(facts.goal, opts).map(c => scenario(then, facts, c)), now: baseline(facts), message: o.message ?? '', stayYears: o.stay ?? 7, recommendedId: o.best ?? '' })
    if (state !== 'draft') Object.assign(v, { status: state === 'viewed' ? 'sent' : state, sentAt: at(d, 12).toISOString(), validUntil: dayOf(addDays(when, company.settings.validDays)) })
    if (state !== 'draft' && state !== 'sent') Object.assign(v, { viewedAt: at(d, 18).toISOString(), lastViewedAt: at(Math.min(d + 1, 0), 9).toISOString(), views: o.views ?? 3 })
    if (state === 'declined') Object.assign(v, { decidedAt: at(d + 4).toISOString(), reason: 'أجّل الشراء للسنة الجاي' })
    return newPlan(ctxAt(when), customerId, v, id, o.token)
  }
  const file = (id: string, customerId: string, d: number, facts: Facts, opts: Opt[], stage: FileStage, oldRate = 0) => {
    const p = plan(`p${id}`, customerId, d, facts, opts, 'approved', { best: 'o1', oldRate }), v = latest(p), when = at(d + 3), by = store.get<Customer>('customers', customerId)!.name
    Object.assign(v, { chosenId: 'o1', chosenBy: by, decidedAt: when.toISOString() })
    store.put('plans', p)
    const step = FILE_STAGES.indexOf(stage)
    const docs = cat.lending.documents.filter(x => x.goal === 'any' || x.goal === facts.goal)
    store.put<LoanFile>('files', {
      id, companyId: cid, number: nextNumber(ctxAt(when), 'F'), planId: p.id, versionN: 1, customerId, createdAt: when.toISOString(), stage, goal: facts.goal, property: facts.property, price: facts.price, currency: 'USD', scenario: v.scenarios[0],
      history: FILE_STAGES.slice(0, step + 1).map((s, i) => ({ at: at(d + 3 + i * 6).toISOString(), by: i ? 'مها' : by, stage: s })), closing: dayOf(addDays(when, 45)), note: '',
      docs: docs.map((x, i) => ({ id: x.id, name: x.name, state: step >= 3 ? 'accepted' : step === 2 ? (i === 1 ? 'fix' : 'accepted') : step === 1 && i < 3 ? 'received' : 'needed', note: step === 2 && i === 1 ? 'ناقص كشف الشهر الأخير' : '' })),
    })
  }

  file('f7', 'c7', -790, buy(310_000, 8_400), [{ p: 'fixed30', down: usd(62_000) }], 'funded', 1.4)
  file('f8', 'c8', -750, buy(265_000, 7_600), [{ p: 'fixed20', down: usd(53_000) }], 'funded', 1.1)
  file('f6', 'c6', -104, buy(420_000, 12_500), [{ p: 'fixed15', down: usd(150_000) }, { p: 'fixed30', down: usd(150_000) }], 'funded')
  file('f5', 'c5', -70, refi(380_000, 9_800, 214_000, 7.6, 1_720), [{ p: 'fixed20', financeFees: true }], 'funded')
  file('f4', 'c4', -40, buy(345_000, 10_200, { property: 'حي الزيتون، شقة 4' }), [{ p: 'fixed30', down: usd(69_000) }], 'review')
  file('f9', 'c9', -12, buy(228_000, 6_900), [{ p: 'step7', down: usd(45_600) }], 'documents')
  plan('pc10', 'c10', -46, buy(510_000, 11_000), [{ p: 'fixed30', down: usd(51_000) }], 'declined')
  plan('demoplan', 'c1', -2, buy(320_000, 9_500, { property: 'شقة بحي الياسمين', rent: usd(1_650), hoaMonth: usd(60), debts: [{ id: 'car', name: 'قرض السيارة', balance: usd(11_400), ratePct: 7.9, payment: usd(385) }] }), [
    { p: 'fixed30', down: usd(48_000) }, { p: 'fixed15', down: usd(48_000) }, { p: 'step7', down: usd(48_000) }, { p: 'fixed30', down: usd(48_000), name: '30 سنة مع 150$ زيادة', extraMonthly: usd(150) },
  ], 'viewed', { token: 'demoquote', best: 'o4', stay: 7, views: 4, message: 'أهلين لينا، حطيتلك أربع خيارات لنفس الشقة. إذا القسط الشهري هو الأهم ابدئي بالـ30 سنة، وزيادة 150$ بالشهر بتختصر سنين وبتوفر مبلغ كبير. جرّبي الأرقام بنفسك تحت.' })
  plan('p2', 'c2', -4, refi(415_000, 9_200, 236_000, 7.9, 1_890, { debts: [{ id: 'car', name: 'قرض السيارة', balance: usd(18_500), ratePct: 9.2, payment: usd(520) }, { id: 'card', name: 'بطاقة الائتمان', balance: usd(9_800), ratePct: 21, payment: usd(340) }] }), [
    { p: 'fixed30', payDebts: ['car', 'card'], financeFees: true, name: 'دمج كل الديون' }, { p: 'fixed20' }, { p: 'equity', payDebts: ['car', 'card'], feeId: 'light', name: 'قرض ثاني للديون' },
  ], 'sent', { best: 'o1', stay: 10 })
  plan('p3', 'c3', 0, buy(275_000, 8_800, { rent: usd(1_400) }), [{ p: 'fixed30', down: usd(41_250), buydown: '2-1' }, { p: 'fixed20', down: usd(41_250) }], 'draft')

  plan('p11', 'c11', -1, buy(240_000, 7_200), [{ p: 'fixed30', down: usd(36_000) }], 'draft')
}
