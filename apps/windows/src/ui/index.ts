import type { SystemUi } from '@sys/ui'
import { CatalogPage } from './catalog'
import { LineDrawing, LineEditor, LinePicture, newInput } from './line'
import { MoneyPage, PartnersPage, StockPage } from './office'
import { PricesPage } from './prices'
import { PrintCutPlan, PrintLabels, ProductionPage } from './production'
import { Site } from './site'
import './style.css'

export const windowUi: SystemUi = {
  brand: { ar: 'دَرفة', en: 'Darfeh' },
  tagline: { ar: 'نظام مبيعات وتصنيع لمعامل شبابيك وأبواب PVC والألمنيوم: من رسمة الزبون لحد قائمة القص.', en: 'Sales and production for makers of PVC and aluminium windows and doors, from the customer’s drawing to the cutting list.' },
  LineEditor, LinePicture, LineDrawing, newInput, Site,
  pages: [
    { id: 'production', label: { ar: 'الورشة', en: 'Workshop' }, icon: 'M4 4v16M4 8h13l3 3-3 3H4M8 8v3M12 8v3', need: 'orders', Page: ProductionPage },
    { id: 'stock', label: { ar: 'المستودع', en: 'Stock' }, icon: 'M3 9l9-5 9 5v11H3zM7 20v-7h10v7M7 16h10', need: 'orders', Page: StockPage },
    { id: 'money', label: { ar: 'الذمم والربح', en: 'Balances and profit' }, icon: 'M3 7h18v11H3zM12 15a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M6 10v0M18 15v0', need: 'reports', Page: MoneyPage },
    { id: 'partners', label: { ar: 'الوكلاء', en: 'Dealers' }, icon: 'M4 10l1-6h14l1 6M4 10a2.700 2.700 0 0 0 5.300 0 2.700 2.700 0 0 0 5.400 0 2.700 2.700 0 0 0 5.300 0M5 13v7h14v-7', need: 'sales.all', Page: PartnersPage },
    { id: 'catalog', label: { ar: 'الأنظمة والمواد', en: 'Systems and materials' }, icon: 'window', need: 'catalog', Page: CatalogPage },
    { id: 'prices', label: { ar: 'التسعير', en: 'Pricing' }, icon: 'M4 12V4h8l8 8-8 8zM8 8v0', need: 'catalog', Page: PricesPage },
  ],
  prints: { cutplan: PrintCutPlan, labels: PrintLabels },
  orderLink: { page: 'production', label: { ar: 'القص والتصنيع', en: 'Cutting and production' } },
  demoLinks: [{ label: { ar: 'بوابة الوكيل', en: 'Dealer portal' }, about: { ar: 'محل بيبيع شبابيكنا: بيرسم ويطلب بأسعاره', en: 'A shop that sells your windows draws and orders at its own prices' }, hash: 'site-demo-partner-demopartner' }],
  words: {
    'Instant price and booking a visit': { ar: 'ارسم شباكك، شوف سعره وعزله، واحجز قياس', en: 'Draw a window, see price and insulation, book a visit' },
    'Orders and sizes without prices': { ar: 'خطة القص والزجاج والملصقات بلا أسعار', en: 'Cut plan, glass and labels, without prices' },
    'Prices, suppliers, team and reports': { ar: 'أنظمة وأسعار ومخزون ووكلاء وأرباح', en: 'Systems, prices, stock, dealers and profit' },
    'Being made': { ar: 'عم يتصنّع', en: 'Being made' },
    'Materials and parts are grouped by supplier.': { ar: 'بنجمع البروفيلات والزجاج والإكسسوار حسب كل مورد.', en: 'Profiles, glass and hardware are grouped by supplier.' },
  },
  labels: {
    actions: {
      'system.saved': { ar: 'عدّل نظام', en: 'Saved system' }, 'glass.saved': { ar: 'عدّل زجاج', en: 'Saved glass' }, 'color.saved': { ar: 'عدّل لون', en: 'Saved colour' }, 'hardware.saved': { ar: 'عدّل إكسسوار', en: 'Saved hardware' }, 'rules.saved': { ar: 'عدّل قواعد التسعير', en: 'Saved pricing rules' },
      'stock.issued': { ar: 'سحب مواد لطلب', en: 'Took materials for' }, 'stock.moved': { ar: 'حركة مستودع', en: 'Stock movement' }, 'partner.saved': { ar: 'عدّل وكيل', en: 'Saved dealer' }, 'partner.order': { ar: 'طلبية من وكيل', en: 'Dealer order' },
    },
    sources: { partner: { ar: 'وكيل', en: 'Dealer' } },
  },
  errors: { short: { ar: 'الموجود بالمستودع ما بيكفي', en: 'There is not enough in stock' } },
}
