import type { SystemUi } from './kit'
import type { OrderStage, Payment, QuoteState, Role, Stage, Text } from '@sys/core'
type Tone = 'good' | 'warn' | 'bad' | 'info' | 'mute'
const T = (ar: string, en: string): Text => ({ ar, en })
export const QUOTE: Record<QuoteState, [Text, Tone]> = {
  draft: [T('مسودة', 'Draft'), 'mute'], sent: [T('انبعت', 'Sent'), 'info'], viewed: [T('الزبون شافه', 'Viewed'), 'warn'], approved: [T('موافق عليه', 'Approved'), 'good'],
  declined: [T('مرفوض', 'Declined'), 'bad'], expired: [T('خلصت مدته', 'Expired'), 'bad'], superseded: [T('نسخة قديمة', 'Old version'), 'mute'],
}
export const STAGE: Record<Stage, [Text, Tone]> = {
  lead: [T('جديد', 'New lead'), 'info'], contacted: [T('تواصلنا', 'Contacted'), 'info'], measured: [T('انقاس', 'Measured'), 'warn'], quoted: [T('عنده عرض', 'Quoted'), 'warn'], won: [T('زبون', 'Won'), 'good'], lost: [T('خسرناه', 'Lost'), 'bad'],
}
export const ORDER: Record<OrderStage, Text> = {
  confirmed: T('مؤكد', 'Confirmed'), check: T('قياس نهائي', 'Final measure'), ordered: T('طلبنا المواد', 'Materials ordered'), making: T('عم يتفصّل', 'Being made'), ready: T('جاهز للتركيب', 'Ready to fit'), installed: T('تركّب', 'Fitted'),
}
export const VISIT = { measure: T('قياس', 'Measuring'), install: T('تركيب', 'Fitting'), visit: T('زيارة', 'Visit') }
export const VISIT_STATE: Record<string, [Text, Tone]> = { requested: [T('طلب جديد', 'Requested'), 'warn'], confirmed: [T('مؤكد', 'Confirmed'), 'info'], done: [T('خلص', 'Done'), 'good'], cancelled: [T('ملغي', 'Cancelled'), 'mute'] }
export const ROLE: Record<Role, Text> = { owner: T('مالك', 'Owner'), manager: T('مدير', 'Manager'), sales: T('مبيعات', 'Sales'), workshop: T('ورشة', 'Workshop'), platform: T('إدارة المنصة', 'Platform admin') }
export const PAY: Record<Payment['method'], Text> = { cash: T('كاش', 'Cash'), card: T('بطاقة', 'Card'), transfer: T('حوالة', 'Transfer'), demo: T('دفعة تجريبية', 'Demo payment') }
export const LINE = { included: T('محسوب', 'Included'), optional: T('اختياري للزبون', 'Optional for customer'), draft: T('مسودة', 'Draft'), internal: T('داخلي (كلفة بس)', 'Internal (cost only)') }
export const PO: Record<string, [Text, Tone]> = { draft: [T('مسودة', 'Draft'), 'mute'], ordered: [T('انطلب', 'Ordered'), 'info'], received: [T('وصل', 'Received'), 'good'] }
export const SOURCE: Record<string, Text> = { website: T('الموقع', 'Website'), showroom: T('المعرض', 'Showroom'), referral: T('توصية', 'Referral'), instagram: T('انستغرام', 'Instagram'), phone: T('هاتف', 'Phone') }
export const UNIT_OF: Record<string, Text> = { pc: T('قطعة', 'pc'), m: T('م', 'm'), m2: T('م²', 'm²'), width: T('عرض', 'widths'), '%': T('%', '%') }
export const ACTION: Record<string, Text> = {
  'quote.created': T('عمل عرض', 'Created quote'), 'quote.sent': T('بعت عرض', 'Sent quote'), 'quote.approved': T('موافقة على عرض', 'Quote approved'), 'quote.declined': T('رفض عرض', 'Quote declined'),
  'customer.created': T('ضاف زبون', 'Added customer'), 'order.paid': T('سجّل دفعة', 'Recorded payment'), 'user.saved': T('عدّل موظف', 'Saved team member'), 'settings.saved': T('عدّل الإعدادات', 'Saved settings'), 'site.request': T('طلب من الموقع', 'Website request'),
  'product.saved': T('عدّل منتج', 'Saved product'), 'prices.imported': T('استورد أسعار', 'Imported prices'), 'prices.adjusted': T('عدّل أسعار', 'Adjusted prices'), 'prices.undone': T('رجّع أسعار', 'Undid prices'), 'fabric.saved': T('عدّل قماش', 'Saved fabric'), 'option.saved': T('عدّل إضافة', 'Saved option'),
}

/** Adds a system's extra units, log actions and sources. Each app runs one system, so this happens once, at start. */
export function addLabels({ units, actions, sources }: NonNullable<SystemUi['labels']>) {
  Object.assign(UNIT_OF, units); Object.assign(ACTION, actions); Object.assign(SOURCE, sources)
}
