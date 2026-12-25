import type { SystemUi } from '@sys/ui'
import { DevicesPage, RatesPage } from './admin'
import { LineEditor, LinePicture, newInput } from './line'
import { QuoteSurvey } from './panels'
import { SurveyReport } from './report'
import { QuotePlan, Site } from './site'
import { SurveysPage } from './surveys'
import './style.css'

const T = (ar: string, en: string) => ({ ar, en })
export const camerasUi: SystemUi = {
  brand: T('ناطور', 'Natour'),
  tagline: T('ارسم الموقع، حط الكاميرات، وبيطلعوا الكميات والسعر لحالهم. من المعاينة لحد التسليم والكفالة.', 'Draw the site, place the cameras, and quantities and prices follow. From the first survey to handover and warranty.'),
  LineEditor, LinePicture, newInput, Site,
  words: {
    'Room': T('المنطقة', 'Area'), 'No room': T('بلا منطقة', 'No area'), 'Which room?': T('أي منطقة؟', 'Which area?'), 'Workshop': T('فريق التركيب', 'Installers'), 'Workshop sheet': T('ورقة التركيب', 'Installation sheet'), 'Workshop notes': T('ملاحظات فريق التركيب', 'Notes for installers'), 'Note for the workshop': T('ملاحظة لفريق التركيب', 'Note for the installers'),
    'Cut': T('تمدّد', 'Cabled'), 'Made': T('تركّب', 'Mounted'), 'Checked': T('انفحص', 'Tested'), 'Measured': T('تعاين', 'Surveyed'), 'Measuring': T('معاينة', 'Survey'), 'Fitting': T('تركيب', 'Installation'),
    'Final measure': T('معاينة نهائية', 'Final survey'), 'Materials ordered': T('طلبنا الأجهزة', 'Equipment ordered'), 'Being made': T('عم يتركّب', 'Installing'), 'Ready to fit': T('فحص وتجربة', 'Testing'), 'Fitted': T('تسلّم', 'Handed over'), 'Everything is fitted. Thank you.': T('كل شي تركّب وشغّال، يعطيكم العافية.', 'Everything is installed and working. Thank you.'),
    'Measuring visit': T('مدة زيارة المعاينة', 'Survey visit'), 'Book a measuring visit': T('احجز معاينة للموقع', 'Book a site survey'), 'Showroom': T('المكتب', 'Office'), 'Add the first window and the price shows right away.': T('ضيف أول بند، أو اعمل العرض من صفحة المعاينة.', 'Add the first line, or make the quote from a survey.'),
    'Instant price and booking a visit': T('مخطط بتجرّبه بنفسك وتقدير كلفة وحجز معاينة', 'A plan to try yourself, a cost estimate and survey booking'), 'What the customer gets: options, signature, tracking': T('المخطط والبنود والخيارات والتوقيع', 'The plan, the items, options and a signature'), 'Customers, measuring and quotes from a phone': T('معاينات ومخططات وعروض أسعار', 'Surveys, plans and quotes'),
    'Prices, suppliers, team and reports': T('أجهزة وأسعار وأجور وموظفين وتقارير', 'Devices, prices, rates, team and reports'), 'Orders and sizes without prices': T('مخططات وحالة تركيب كل جهاز، بلا أسعار', 'Plans and the state of every device, without prices'),
  },
  labels: {
    units: { h: T('ساعة', 'h'), month: T('شهر', 'months') },
    actions: { 'survey.created': T('عمل معاينة', 'Created survey'), 'survey.shared': T('شارك مخطط', 'Shared a plan'), 'setup.saved': T('عدّل الأجور والمعايير', 'Saved rates and levels') },
  },
  errors: {
    survey_stale: T('حدا تاني عدّل هالمخطط، افتح آخر نسخة', 'Someone else changed this plan. Open the latest version'), nested_kit: T('الطقم ما بيقدر يكون فيه طقم تاني', 'A set cannot contain another set'), too_many_photos: T('وصلت لأكبر عدد صور لهالموقع', 'This site has the most photos it can hold'),
    no_survey: T('هالطلب ما إله مخطط', 'This order has no plan'), big_file: T('الملف كبير كتير، جرّب ملف أصغر', 'This file is too large. Try a smaller one'), bad_picture: T('ما قدرنا نقرا هالملف، جرّب صورة أو PDF', 'We could not read this file. Try a picture or a PDF'), unsaved: T('المخطط لسا ما انحفظ، تأكد من الاتصال وجرّب مرة تانية', 'The plan is not saved yet. Check the connection and try again'),
  },
  pages: [
    { id: 'surveys', label: T('المعاينات', 'Surveys'), icon: 'M4 5l5-2 6 2 5-2v16l-5 2-6-2-5 2zM9 3v16M15 5v16', need: ['sales', 'orders'], Page: SurveysPage },
    { id: 'products', label: T('الأجهزة والأسعار', 'Devices and prices'), icon: 'M3 8l13-3 2 7-13 3zM18 7l3-1 1 4-3 1M9 14l1 5H5', need: 'catalog', Page: DevicesPage },
    { id: 'rates', label: T('الكابلات والأجور', 'Cables and rates'), icon: 'M5 5h6v14h8M5 3v4M19 17v4', need: 'catalog', Page: RatesPage },
  ],
  orderLink: { page: 'surveys', label: T('المخطط والتركيب', 'Plan and installation') },
  panels: { quote: QuoteSurvey, customer: QuotePlan },
  prints: { survey: SurveyReport },
  demoLinks: [
    { label: T('مخطط لمهندس الزبون', 'Plan for a guest'), about: T('رابط بيفتح المخطط وبيقبل ملاحظات', 'A link that opens a plan and takes notes'), hash: 'site-demo-plan-demoplan' },
    { label: T('فريق خارجي', 'Outside crew'), about: T('رابط لتسجيل تركيب كل جهاز، بلا حساب', 'A link to record each installed device, no account'), hash: 'site-demo-plan-democrew' },
  ],
}
