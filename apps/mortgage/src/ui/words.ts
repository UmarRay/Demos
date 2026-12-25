import type { Text } from '@sys/core'
import type { FeeGroup, FeeItem, FileDoc, FileStage, Goal } from '../system/model'
import type { Part } from './charts'

const T = (ar: string, en: string): Text => ({ ar, en })
type Tone = 'good' | 'warn' | 'bad' | 'info' | 'mute'
export const GOAL: Record<Goal | 'any', Text> = { purchase: T('شراء', 'Purchase'), refinance: T('إعادة تمويل', 'Refinance'), any: T('الكل', 'Any') }
export const PLAN: Record<string, [Text, Tone]> = {
  draft: [T('مسودة', 'Draft'), 'mute'], sent: [T('انبعتت', 'Sent'), 'info'], viewed: [T('الزبون فتحها', 'Opened'), 'warn'], approved: [T('اختار قرض', 'Loan chosen'), 'good'], declined: [T('ما ناسبه', 'Declined'), 'bad'], expired: [T('خلصت مدتها', 'Expired'), 'bad'], superseded: [T('نسخة قديمة', 'Old version'), 'mute'],
}
export const FILE: Record<FileStage, Text> = {
  opened: T('انفتح الملف', 'Opened'), documents: T('جمع الأوراق', 'Documents'), review: T('دراسة الملف', 'Review'), approved: T('موافقة', 'Approved'), signing: T('توقيع', 'Signing'), funded: T('انصرف القرض', 'Funded'),
}
export const DOC: Record<FileDoc['state'], [Text, Tone]> = { needed: [T('مطلوبة', 'Needed'), 'mute'], received: [T('وصلت', 'Received'), 'info'], accepted: [T('مقبولة', 'Accepted'), 'good'], fix: [T('بدها تصحيح', 'Needs a fix'), 'bad'] }
export const FEE_GROUP: Record<FeeGroup, Text> = { lender: T('رسوم الممول', 'Lender fees'), services: T('خدمات', 'Services'), government: T('رسوم حكومية', 'Government fees'), prepaid: T('مدفوع مقدّماً', 'Paid in advance') }
export const FEE_KIND: Record<FeeItem['kind'], Text> = { amount: T('مبلغ ثابت', 'Fixed amount'), pctLoan: T('% من القرض', '% of the loan'), pctPrice: T('% من سعر العقار', '% of the price'), monthsTax: T('أشهر من ضريبة العقار', 'months of property tax'), monthsInsurance: T('أشهر من تأمين البيت', 'months of home insurance') }
export const BUYDOWN: Record<string, Text> = { none: T('بلا', 'None'), '1-0': T('سنة وحدة: 1% أقل', 'One year, 1% lower'), '2-1': T('سنتين: 2% وبعدها 1%', 'Two years, 2% then 1%'), '3-2-1': T('3 سنين: 3% ثم 2% ثم 1%', 'Three years, 3%, 2%, 1%') }

export const MONTHLY: Part[] = [
  { key: 'loan', label: T('قسط القرض', 'Loan payment'), color: 1 }, { key: 'second', label: T('القرض الثاني', 'Second loan'), color: 2 }, { key: 'insurance', label: T('تأمين القرض', 'Mortgage insurance'), color: 3 },
  { key: 'escrow', label: T('ضريبة وتأمين البيت', 'Property tax and home insurance'), color: 4 }, { key: 'hoa', label: T('خدمات البناية', 'Building fees'), color: 5 }, { key: 'debts', label: T('ديون تانية', 'Other debts'), color: 6 },
]
export const COSTS: Part[] = [
  { key: 'interest', label: T('فوائد القرض', 'Loan interest'), color: 1 }, { key: 'fees', label: T('الرسوم', 'Fees'), color: 2 }, { key: 'insurance', label: T('تأمين القرض', 'Mortgage insurance'), color: 3 }, { key: 'debts', label: T('فوائد الديون التانية', 'Interest on other debts'), color: 6 },
]

/** Our wording for the screens shared with the other systems, keyed by their English text. */
export const words: Record<string, Text> = {
  // stages, visits, roles
  Measured: T('خلصت الاستشارة', 'Consulted'), Quoted: T('عنده مقارنة', 'Has a plan'), Won: T('اختار قرض', 'Chose a loan'),
  Measuring: T('استشارة', 'Consultation'), Fitting: T('توقيع', 'Signing'), Visit: T('موعد', 'Meeting'), 'New visit': T('موعد جديد', 'New meeting'), 'Edit visit': T('تعديل الموعد', 'Edit meeting'),
  Sales: T('مستشار تمويل', 'Loan officer'), Salesperson: T('مستشار التمويل', 'Loan officer'), Workshop: T('فريق الملفات', 'File team'), Showroom: T('المكتب', 'Office'),
  // start page
  'Instant price and booking a visit': T('حاسبة قسط ومقارنة قروض وحجز استشارة', 'Payment calculator, loan comparison and booking'),
  'Quote link': T('رابط المقارنة', 'Plan link'), 'What the customer gets: options, signature, tracking': T('اللي بيوصل للزبون: خيارات وتجربة أرقام ومتابعة الملف', 'What the borrower gets: options, what-if and file tracking'),
  'Customers, measuring and quotes from a phone': T('زبائن وديون وخيارات قرض جنب بعض', 'Borrowers, debts and loan options side by side'),
  'Prices, suppliers, team and reports': T('فوائد ورسوم وقواعد حساب وموظفين وتقارير', 'Rates, fees, rules, team and reports'), 'Orders and sizes without prices': T('ملفات القروض وأوراقها ومراحلها', 'Loan files, documents and stages'),
  'A customer’s quote': T('مقارنة وصلت لزبون', 'A borrower’s plan'), 'All names and prices here are invented.': T('كل الأسماء والفوائد والرسوم هون من اختراعنا، ومو عرض تمويل.', 'All names, rates and fees here are invented. Nothing here is a loan offer.'),
  // team
  'Own customers and quotes, no costs': T('زبائنه ومقارناته بس، بلا دخل الشركة', 'Own borrowers and plans, no company income'), 'Orders and sizes, no prices': T('ملفات القروض وأوراقها', 'Loan files and documents'), 'Discount limit': T('حد تخفيض رسوم الممول', 'Lender-fee discount limit'),
  // booking
  'Book a measuring visit': T('احجز استشارة مجانية', 'Book a free consultation'), 'Book the visit': T('احجز الموعد', 'Book the meeting'), 'Send without a visit': T('ابعت أرقامي بلا موعد', 'Send my numbers without a meeting'),
  Address: T('العنوان', 'Address'), Quotes: T('المقارنات', 'Plans'), Orders: T('الملفات', 'Files'),
  'Each company has its own catalog and customers and cannot see the others.': T('كل شركة إلها فوائدها وزبائنها، وما بتشوف غيرها.', 'Each company has its own rates and customers and cannot see the others.'),
  'This discount is above your limit:': T('تخفيض الرسوم أعلى من الحد المسموح إلك:', 'This fee discount is above your limit:'),
}
export const errors: Record<string, Text> = {
  gone: T('في منتج أو قالب رسوم ما عاد متوفر، اختار غيره', 'A loan product or fee template is no longer available. Choose another'),
  need_consent: T('اكتب اسمك وأكّد إنك فهمت إن الأرقام تقديرية', 'Add your name and confirm that the figures are estimates'),
  has_problems: T('في خيار فيه مشكلة، صلّحه قبل الإرسال', 'One option has a problem. Fix it before sending'), empty: T('ضيف خيار قرض واحد على الأقل', 'Add at least one loan option'),
  not_sent: T('ابعت المقارنة أول', 'Send the plan first'), expired: T('خلصت مدة المقارنة، اطلب وحدة محدّثة', 'This plan has expired. Ask for an updated one'),
  stale: T('المقارنة تغيّرت، حدّث الصفحة لتشوف آخر نسخة', 'This plan has changed. Reload to see the latest version'), locked: T('هالمقارنة انحسمت وما بتتعدل', 'This plan is closed and cannot change'),
}
export const actions: Record<string, Text> = {
  'plan.created': T('عمل مقارنة', 'Created plan'), 'plan.sent': T('بعت مقارنة', 'Sent plan'), 'plan.chosen': T('اختيار قرض', 'Loan chosen'), 'plan.declined': T('مقارنة ما ناسبت', 'Plan declined'),
  'loan.saved': T('عدّل منتج قرض', 'Saved loan product'), 'rates.shifted': T('حرّك الفوائد', 'Moved rates'), 'fees.saved': T('عدّل قالب رسوم', 'Saved fee template'), 'rules.saved': T('عدّل قواعد الحساب', 'Saved calculation rules'),
  ...Object.fromEntries(Object.entries(FILE).map(([k, v]) => [`file.${k}`, T(`الملف صار: ${v.ar}`, `File moved to: ${v.en}`)])),
}
