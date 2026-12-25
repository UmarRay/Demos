import type { SystemUi } from '@sys/ui'
import { BundlesPage, ItemsPage, RatesPage } from './catalog'
import { LineEditor, LinePicture, newInput } from './line'
import { PortalPanel } from './portal'
import { ProjectPanel } from './project'
import { QuotePanel } from './quote'
import { MyWorkPage, ServicePage, StockPage } from './service'
import { Site } from './site'
import './style.css'

const T = (ar: string, en: string) => ({ ar, en })
export const smarthomeUi: SystemUi = {
  brand: T('صدى', 'Sada'),
  tagline: T('نظام كامل لشركات البيت الذكي والصوت والشاشات: من أول كبسة على الموقع، للعرض والتركيب، ولحد الصيانة.', 'A complete system for smart home, audio and screen companies, from the first click on the website to installation and service.'),
  LineEditor, LinePicture, newInput, Site,
  panels: { quote: QuotePanel, order: ProjectPanel, customer: PortalPanel },
  pages: [
    { id: 'mywork', label: T('شغل اليوم', 'My work'), icon: 'check', need: 'orders', Page: MyWorkPage },
    { id: 'service', label: T('الصيانة', 'Service'), icon: 'M14 7a4 4 0 0 1 5-4l-3 3 2 2 3-3a4 4 0 0 1-5 5L8 18a2 2 0 0 1-3-3z', need: ['orders', 'sales'], Page: ServicePage },
    { id: 'stock', label: T('المستودع', 'Stock'), icon: 'M3 9l9-5 9 5v11H3zM8 20v-7h8v7M8 16h8', need: 'orders', Page: StockPage },
    { id: 'items', label: T('الأجهزة والأسعار', 'Equipment and prices'), icon: 'M3 5h18v11H3zM8 20h8M12 16v4', need: 'catalog', Page: ItemsPage },
    { id: 'packages', label: T('الباقات', 'Packages'), icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', need: 'catalog', Page: BundlesPage },
    { id: 'rates', label: T('الأجور والقواعد', 'Rates and rules'), icon: 'options', need: 'catalog', Page: RatesPage },
  ],
  demoLinks: [
    { label: T('مشروع شغّال', 'Running project'), about: T('الزبون بيتابع التقدم وبيوقّع على تعديل', 'The customer follows progress and signs a change'), hash: 'q-demoproject' },
    { label: T('بعد التسليم', 'After handover'), about: T('أجهزة الزبون وكفالاتها وطلبات الصيانة', 'The customer’s equipment, warranties and service requests'), hash: 'q-demohome' },
  ],
  labels: {
    units: { h: T('ساعة', 'h'), mo: T('شهر', 'months') },
    actions: {
      'item.saved': T('عدّل جهاز', 'Saved equipment'), 'bundle.saved': T('عدّل باقة', 'Saved package'), 'plan.saved': T('عدّل باقة صيانة', 'Saved service plan'), 'trade.saved': T('عدّل قسم', 'Saved system'), 'rates.saved': T('عدّل الأجور', 'Saved rates'), 'quote.reviewed': T('راجع عرض هندسياً', 'Reviewed quote'),
      'change.sent': T('بعت تعديل للزبون', 'Sent change'), 'change.approved': T('موافقة على تعديل', 'Change approved'), 'change.declined': T('رفض تعديل', 'Change declined'), 'ticket.open': T('طلب صيانة', 'Service request'), 'ticket.scheduled': T('موعد صيانة', 'Service visit booked'), 'ticket.done': T('خلّص صيانة', 'Service done'),
    },
  },
  errors: {
    clock_running: T('العداد شغّال على مشروع، وقّفه أول', 'Your clock is already running. Stop it first'), serial_used: T('هالرقم التسلسلي مسجّل على جهاز تاني', 'This serial number is already on another item'), no_stock: T('ما في كمية كافية بهالمكان', 'There is not enough in this place'),
  },
  words: {
    Orders: T('المشاريع', 'Projects'), 'Orders in progress': T('مشاريع شغّالة', 'Projects in progress'), 'No open orders': T('ما في مشاريع مفتوحة', 'No open projects'), 'Open order': T('افتح المشروع', 'Open project'), 'Your order': T('وين صار مشروعك', 'Your project'), 'Visits and orders': T('المواعيد والمشاريع', 'Visits and projects'),
    'Record approval and open order': T('سجّل الموافقة وافتح مشروع', 'Record approval and open project'),
    'Final measure': T('هندسة نهائية', 'Final engineering'), 'Materials ordered': T('طلبنا الأجهزة', 'Equipment ordered'), 'Being made': T('عم نركّب', 'Installing'), 'Ready to fit': T('برمجة وتجربة', 'Programming and testing'), Fitted: T('تسلّم', 'Handed over'),
    Measured: T('عاينّا', 'Surveyed'), Measuring: T('معاينة', 'Site survey'), Fitting: T('تركيب', 'Installation'), 'Everything is fitted. Thank you.': T('خلص المشروع وتسلّم، يعطيكم العافية.', 'Your project is complete. Thank you.'),
    Workshop: T('فني', 'Technician'), 'Workshop notes': T('ملاحظات للفنيين', 'Notes for technicians'), 'Note for the workshop': T('ملاحظة للفنيين', 'Note for technicians'), 'Workshop sheet': T('ورقة التركيب', 'Installation sheet'), Cut: T('وصل', 'Arrived'), Made: T('تركّب', 'Installed'), Checked: T('انفحص', 'Tested'),
    'Add the first window and the price shows right away.': T('ضيف أول جهاز أو باقة وبيطلع السعر فوراً.', 'Add the first item or package and the price shows right away.'), 'Materials and parts are grouped by supplier.': T('منجمع الأجهزة حسب كل مورد.', 'Equipment is grouped by supplier.'),
    'Best-selling products': T('الأكتر بيع', 'Best sellers'), 'Measuring visit': T('مدة المعاينة', 'Survey length'), 'Book a measuring visit': T('احجز معاينة', 'Book a site survey'),
    'Instant price and booking a visit': T('شغّل شو بدك بكل غرفة وشوف السعر', 'Switch on what you want in each room and see the price'), 'Customers, measuring and quotes from a phone': T('زبائن وعروض وتعديلات', 'Customers, quotes and changes'), 'Prices, suppliers, team and reports': T('أجهزة وأجور وربح كل مشروع', 'Equipment, rates and the profit of every project'), 'Orders and sizes without prices': T('مهام ووقت وأرقام تسلسلية، بلا أسعار', 'Tasks, time and serial numbers, without prices'),
  },
}
