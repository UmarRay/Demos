import type { SystemUi } from '@sys/ui'
import { CarsPage, FilmsPage, OffersPage } from './catalog'
import { LeadsPage } from './leads'
import { LineDrawing, LineEditor, LinePicture, newInput } from './line'
import { Site } from './site'
import { StudioPage } from './studio'
import './style.css'

const T = (ar: string, en: string) => ({ ar, en })
export const wrapUi: SystemUi = {
  brand: T('لمعة', 'Lamaa'),
  tagline: T('نظام مبيعات كامل لورش تغليف وحماية السيارات: الزبون بيشوف سيارته باللون الجديد، والورشة بتستلم طلب جاهز بسعره.', 'A complete sales system for car wrap and protection shops. Customers see their car in its new colour, and the shop gets a priced request.'),
  LineEditor, LinePicture, LineDrawing, newInput, Site,
  pages: [
    { id: 'studio', label: T('طلبات المعاينة', 'Studio requests'), icon: 'M4 15l2-6h12l2 6v4H4zM7 19v2M17 19v2M4 14h16', need: 'sales', Page: LeadsPage },
    { id: 'films', label: T('الأفلام والألوان', 'Films and colours'), icon: 'M12 3a9 9 0 1 0 0 18c2 0 2-2 1-3s0-3 2-3h3a3 3 0 0 0 3-3c0-5-4-9-9-9ZM7.500 11h.010M10 7h.010M15 7h.010', need: 'catalog', Page: FilmsPage },
    { id: 'cars', label: T('أسعار السيارات', 'Car prices'), icon: 'M3 12V4h8l10 10-7 7zM7.500 8h.010', need: 'catalog', Page: CarsPage },
    { id: 'offers', label: T('الباقات والتصاميم', 'Packages and designs'), icon: 'options', need: 'catalog', Page: OffersPage },
    { id: 'look', label: T('استوديو الموقع', 'Site studio'), icon: 'window', need: 'admin', Page: StudioPage },
  ],
  labels: {
    actions: {
      'film.saved': T('عدّل فيلم', 'Saved film'), 'class.saved': T('عدّل حجم سيارة', 'Saved car size'), 'package.saved': T('عدّل باقة', 'Saved package'), 'design.saved': T('عدّل تصميم', 'Saved design'),
      'rules.saved': T('عدّل قواعد الحساب', 'Saved price rules'), 'studio.saved': T('عدّل استوديو الموقع', 'Saved site studio'), 'photo.removed': T('محى صورة زبون', 'Deleted a customer picture'),
    },
  },
  errors: { no_ai: T('خدمة الصور مو موصولة بعد', 'The picture service is not connected yet'), ai_limit: T('خلص عدد الصور لهالشهر', 'This month’s pictures are used up') },
  words: {
    Room: T('السيارة', 'Car'), 'No room': T('بلا سيارة', 'No car'),
    'Add the first window and the price shows right away.': T('ضيف أول خدمة وبيطلع السعر فوراً.', 'Add the first service and the price shows right away.'),
    'Note for the workshop': T('ملاحظة للورشة (متل رقم اللوحة)', 'Note for the workshop, such as the plate number'),
    'Final measure': T('فحص الدهان', 'Paint check'), 'Materials ordered': T('طلبنا الأفلام', 'Film ordered'), 'Being made': T('عم تتركب', 'Being fitted'), 'Ready to fit': T('جاهزة للاستلام', 'Ready to collect'), Fitted: T('استلمها الزبون', 'Collected'),
    'Everything is fitted. Thank you.': T('خلصت السيارة واستلمتها، مبروك عليك.', 'Your car is finished and collected. Enjoy it.'),
    Measuring: T('فحص', 'Check'), Fitting: T('تسليم السيارة للورشة', 'Car drop-off'), Measured: T('انفحصت', 'Checked'), 'Measuring visit': T('مدة الفحص', 'Length of a check'),
    Cut: T('انقص', 'Cut'), Made: T('تركّب', 'Fitted'), Items: T('الخدمات', 'Services'),
    'Instant price and booking a visit': T('معاينة السيارة وسعر فوري وحجز فحص', 'See the car, get a price, book a check'),
    'Customers, measuring and quotes from a phone': T('طلبات وزبائن وعروض من الهاتف', 'Requests, customers and quotes from a phone'),
    'Prices, suppliers, team and reports': T('أفلام وأسعار وفروع وتقارير', 'Films, prices, branches and reports'), 'Orders and sizes without prices': T('الطلبات والقطع بلا أسعار', 'Orders and parts without prices'),
    'Orders and sizes, no prices': T('الطلبات والقطع، بلا أسعار', 'Orders and parts, no prices'),
  },
}
