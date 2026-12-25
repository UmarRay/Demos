import type { Text } from '@sys/core'
import type { SystemUi } from '@sys/ui'
import { DesignsPage, IngredientsPage, PackagesPage, RentalsPage, RulesPage } from './catalog'
import { BuyingPage, EventsPage, PrintBuy, PrintEvent, ProfitPage } from './events'
import { LineEditor, LinePicture, newInput } from './line'
import { CustomerPanel, OrderPanel, QuotePanel } from './panels'
import { Site } from './site'
import './style.css'

const T = (ar: string, en: string): Text => ({ ar, en })
export const weddingUi: SystemUi = {
  brand: T('زفّة', 'Zaffa'),
  tagline: T('نظام مبيعات كامل لورد وديكور الأعراس: من أول فكرة على الموقع لحد رجعة آخر كرسي.', 'A complete sales system for wedding flowers and decor, from the first idea on the website to the last chair back in store.'),
  LineEditor, LinePicture, newInput, Site,
  panels: { quote: QuotePanel, order: OrderPanel, customer: CustomerPanel },
  prints: { event: PrintEvent, buy: PrintBuy },
  labels: {
    units: { stem: T('غصن', 'stems'), km: T('كم', 'km'), h: T('ساعة', 'h') },
    actions: {
      'ingredient.saved': T('عدّل وردة أو مادة', 'Saved a flower or material'), 'design.saved': T('عدّل تصميم', 'Saved a design'), 'rental.saved': T('عدّل قطعة تأجير', 'Saved a rental'), 'package.saved': T('عدّل باكيج', 'Saved a package'), 'rules.saved': T('عدّل قواعد التسعير', 'Saved pricing rules'),
      'event.moved': T('غيّر تاريخ حفل', 'Moved an event'), 'rentals.returned': T('سجّل رجعة قطع', 'Recorded returned rentals'),
      'buy.created': T('عمل طلبية ورد', 'Made a flower order'), 'buy.draft': T('رجّع طلبية لمسودة', 'Set a flower order back to draft'), 'buy.ordered': T('بعت طلبية ورد', 'Sent a flower order'), 'buy.received': T('استلم طلبية ورد', 'Received a flower order'),
    },
  },
  words: {
    Room: T('القسم', 'Section'), 'No room': T('بلا قسم', 'No section'),
    'Add the first window and the price shows right away.': T('ضيف أول تصميم أو باكيج كامل وبيطلع السعر فوراً.', 'Add a design or a whole package and the price shows right away.'),
    Measured: T('التقينا', 'Met'), 'Final measure': T('تأكدت التفاصيل', 'Details confirmed'), 'Materials ordered': T('طلبنا الورد', 'Flowers ordered'), 'Being made': T('عم يتنسّق', 'Being arranged'), 'Ready to fit': T('جاهز للحفل', 'Ready for the day'), Fitted: T('خلص الحفل', 'Event done'),
    Measuring: T('استشارة', 'Consultation'), Fitting: T('تركيب الحفل', 'Event set-up'), Visit: T('معاينة قاعة', 'Venue visit'),
    'Everything is fitted. Thank you.': T('ألف مبروك، وشكراً لثقتكم.', 'Congratulations, and thank you for having us.'), 'Expected by': T('موعد الحفل', 'Event day'), 'Measuring visit': T('مدة الاستشارة', 'Consultation'), 'Measuring unit': T('وحدة الطول', 'Length unit'),
    'Workshop sheet': T('ورقة التنسيق', 'Arranging sheet'), Cut: T('تجهّز الورد', 'Conditioned'), Made: T('تنسّق', 'Arranged'), Checked: T('انفحص', 'Checked'),
    'Instant price and booking a visit': T('تصميم الحفل بسعر فوري ومتجر واستشارة', 'Plan an event with instant prices, a shop and consultations'), 'What the customer gets: options, signature, tracking': T('اللي بيوصل للعرسان: لوحة ألوان وتوقيع ودفعات', 'What the couple gets: colours, signature and payments'),
    'Customers, measuring and quotes from a phone': T('زبائن وحفلات وعروض من الهاتف', 'Customers, events and quotes from a phone'), 'Prices, suppliers, team and reports': T('وصفات وأسعار وشراء وربح كل حفل', 'Recipes, prices, buying and the profit of each event'), 'Orders and sizes without prices': T('تنسيق وشراء وتأجير بلا أسعار', 'Arranging, buying and rentals without prices'),
  },
  pages: [
    { id: 'events', label: T('الحفلات', 'Events'), icon: 'M12 21C5 16 3 12 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5c0 3.5-2 7.5-9 12.5z', need: ['sales', 'orders'], Page: EventsPage },
    { id: 'buying', label: T('شراء الورد', 'Flower buying'), icon: 'M3 8h18l-2 12H5zM8 8l4-5 4 5M9 12v4M15 12v4', need: 'orders', Page: BuyingPage },
    { id: 'rentals', label: T('التأجير', 'Rentals'), icon: 'M7 3v18M17 3v18M7 12h10M7 4h10M7 8h10', need: ['catalog', 'orders'], Page: RentalsPage },
    { id: 'designs', label: T('التصاميم', 'Designs'), icon: 'M12 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 9v12M12 16c-4 0-6-2-6-5 4 0 6 2 6 5ZM12 19c4 0 6-2 6-5-4 0-6 2-6 5Z', need: 'catalog', Page: DesignsPage },
    { id: 'ingredients', label: T('الورد والمواد', 'Flowers and materials'), icon: 'M4 20C4 10 10 4 20 4c0 10-6 16-16 16ZM4 20 14 10', need: 'catalog', Page: IngredientsPage },
    { id: 'packages', label: T('الباكيجات', 'Packages'), icon: 'M4 9h16v12H4zM3 6h18v3H3zM12 6v15M12 6c-5 0-5-4-2-4 2 0 2 4 2 4s0-4 2-4c3 0 3 4-2 4', need: 'catalog', Page: PackagesPage },
    { id: 'rules', label: T('قواعد التسعير', 'Pricing rules'), icon: 'options', need: 'catalog', Page: RulesPage },
    { id: 'profit', label: T('ربح الحفلات', 'Profit by event'), icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM15 9c-1-1.5-6-1.5-6 .7C9 12.5 15 11.5 15 14.3c0 2.2-5 2.2-6 .7M12 6v12', need: 'costs', Page: ProfitPage },
  ],
}
