import type { SystemUi } from '@sys/ui'
import { ListsPage, StonesPage, TemplatesPage, WorkPage } from './admin'
import { LineDrawing, LineEditor, LinePicture, newInput } from './line'
import { Site } from './site'
import './style.css'
import { CuttingPage, PrintCutting } from './workshop'

export const counterUi: SystemUi = {
  brand: { ar: 'مَرمَر', en: 'Marmar' },
  tagline: { ar: 'نظام مبيعات كامل لمعامل الرخام وأسطح المطابخ: من رسم المطبخ وسعره لحد توزيع القص على الألواح.', en: 'A complete sales system for stone and countertop shops, from drawing and pricing a kitchen to laying it out on slabs.' },
  LineEditor, LinePicture, LineDrawing, newInput, Site,
  words: {
    'Add the first window and the price shows right away.': { ar: 'ضيف أول سطح وبيطلع السعر فوراً.', en: 'Add the first countertop and the price shows right away.' },
    Room: { ar: 'المكان', en: 'Area' }, 'No room': { ar: 'بلا مكان', en: 'No area' },
    'Being made': { ar: 'عم ينقص ويتلمّع', en: 'Being cut and polished' },
    'Customers, measuring and quotes from a phone': { ar: 'رسم المطبخ وسعره قدام الزبون', en: 'Draw and price a kitchen in front of the customer' },
    'Orders and sizes without prices': { ar: 'طلبات وخطة قص الألواح بلا أسعار', en: 'Orders and slab cutting plans without prices' },
    'Prices, suppliers, team and reports': { ar: 'أحجار وأسعار وموظفين وتقارير', en: 'Stones, prices, team and reports' },
  },
  labels: {
    units: { slab: { ar: 'لوح', en: 'slab' } },
    actions: { 'catalog.saved': { ar: 'عدّل الكتالوج', en: 'Saved catalog item' }, 'rates.saved': { ar: 'عدّل الأجور', en: 'Saved labour rates' } },
  },
  pages: [
    { id: 'cutting', label: { ar: 'خطة القص', en: 'Cutting plan' }, icon: 'options', need: 'orders', Page: CuttingPage },
    { id: 'stones', label: { ar: 'الأحجار والأسعار', en: 'Stones and prices' }, icon: 'fabric', need: 'catalog', Page: StonesPage },
    { id: 'work', label: { ar: 'الشغل والقطع', en: 'Work and fittings' }, icon: 'settings', need: 'catalog', Page: WorkPage },
    { id: 'lists', label: { ar: 'قوائم الأسعار', en: 'Price lists' }, icon: 'quote', need: 'catalog', Page: ListsPage },
    { id: 'shapes', label: { ar: 'أشكال جاهزة', en: 'Ready shapes' }, icon: 'window', need: 'catalog', Page: TemplatesPage },
  ],
  orderLink: { page: 'cutting', label: { ar: 'خطة القص', en: 'Cutting plan' } },
  prints: { cutting: PrintCutting },
}
