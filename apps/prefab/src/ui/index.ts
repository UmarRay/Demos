import type { SystemUi } from '@sys/ui'
import { FinishesPage, OptionsPage, PartsPage } from './catalog'
import { LineDrawing, LineEditor, LinePicture, newInput } from './line'
import { ModelsPage } from './models'
import { DesignsPage, PipelinePage } from './sales'
import { DealersPage, PlansPage, PricingPage } from './shop'
import { Site } from './site'
import './style.css'

const T = (ar: string, en: string) => ({ ar, en })
const HOUSE = 'M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6', CUBE = 'M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10'

export const prefabUi: SystemUi = {
  brand: T('رَحبة', 'Rahba'),
  tagline: T('نظام مبيعات لمصانع البيوت الجاهزة والكرفانات: الزبون بيصمم بنفسه، والسعر بيمشي معه لحد التسليم.', 'A sales system for makers of prefab houses and caravans. Customers design it themselves and the price follows through to delivery.'),
  LineEditor, LinePicture, LineDrawing, newInput, Site,
  pages: [
    { id: 'pipeline', label: T('مسار المبيعات', 'Pipeline'), icon: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v6h-4z', need: 'sales', Page: PipelinePage },
    { id: 'designs', label: T('التصاميم', 'Designs'), icon: CUBE, need: 'sales', Page: DesignsPage },
    { id: 'models', label: T('الموديلات والأسعار', 'Models and prices'), icon: HOUSE, need: 'catalog', Page: ModelsPage },
    { id: 'materials', label: T('المواد والألوان', 'Materials and colours'), icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', need: 'catalog', Page: FinishesPage },
    { id: 'parts', label: T('أبواب وشبابيك وتجهيز', 'Doors, windows, fittings'), icon: 'window', need: 'catalog', Page: PartsPage },
    { id: 'options', label: T('الخيارات والقواعد', 'Options and rules'), icon: 'options', need: 'catalog', Page: OptionsPage },
    { id: 'pricing', label: T('التسعير والتوصيل', 'Pricing and delivery'), icon: 'M12 21s7-6.500 7-12a7 7 0 1 0-14 0c0 5.500 7 12 7 12ZM12 11.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z', need: 'catalog', Page: PricingPage },
    { id: 'plans', label: T('تصاميم جاهزة', 'Ready designs'), icon: 'M5 3h14v18l-7-4-7 4z', need: 'catalog', Page: PlansPage },
    { id: 'dealers', label: T('الوكلاء', 'Dealers'), icon: 'M4 9h16v11H4zM3 9l2-5h14l2 5M10 20v-6h4v6', need: 'catalog', Page: DealersPage },
  ],
  demoLinks: [
    { label: T('موقع وكيل', 'A dealer’s site'), about: T('نفس المصمم باسم الوكيل ومناطقه', 'The same designer in the dealer’s name and areas'), hash: 'site-demo-mina' },
    { label: T('تصميم محفوظ', 'A saved design'), about: T('رابط شاركه زبون، وبيكمّل عليه أي حدا', 'A link a customer shared, open for anyone to continue'), hash: 'site-demo-direct-demodesign000002' },
  ],
  labels: {
    actions: {
      'model.saved': T('عدّل موديل', 'Saved model'), 'finish.saved': T('عدّل مادة', 'Saved material'), 'opening.saved': T('عدّل باب أو شباك', 'Saved door or window'), 'item.saved': T('عدّل قطعة داخلية', 'Saved fitting'),
      'rule.saved': T('عدّل قاعدة', 'Saved rule'), 'region.saved': T('عدّل منطقة', 'Saved area'), 'pricing.saved': T('عدّل قواعد التسعير', 'Saved pricing settings'), 'plan.saved': T('عدّل تصميم جاهز', 'Saved ready design'), 'dealer.saved': T('عدّل وكيل', 'Saved dealer'),
    },
    sources: { dealer: T('وكيل', 'Dealer') },
  },
  errors: {
    design_problems: T('في شي بالتصميم ما بينصنع هيك، صلّحه وجرّب', 'Part of this design cannot be made as it is. Fix it and try again'),
    dealer_role: T('حساب الوكيل لازم يكون موظف مبيعات', 'A dealer’s account must be a salesperson'), dealer_user: T('هالحساب مربوط بوكيل تاني', 'This account already belongs to another dealer'),
  },
  words: {
    'Instant price and booking a visit': T('مصمم ثلاثي الأبعاد مع سعر مباشر', '3D designer with a live price'),
    'Customers, measuring and quotes from a phone': T('زبائن وتصاميم وعروض ومسار مبيعات', 'Customers, designs, quotes and pipeline'),
    'Prices, suppliers, team and reports': T('موديلات وقواعد تسعير ووكلاء وتقارير', 'Models, pricing rules, dealers and reports'),
    Workshop: T('المصنع', 'Factory'), 'Orders and sizes without prices': T('طلبات ومخططات بلا أسعار', 'Orders and floor plans without prices'),
    Room: T('اسم البناء', 'Building name'), 'No room': T('بلا اسم', 'No name'), 'Add the first window and the price shows right away.': T('ضيف أول بناء وبيطلع السعر فوراً.', 'Add the first building and the price shows right away.'),
    'Note for the workshop': T('ملاحظة للمصنع', 'Note for the factory'), 'Workshop notes': T('ملاحظات المصنع', 'Factory notes'), 'Workshop sheet': T('ورقة المصنع', 'Factory sheet'),
    'Measuring visit': T('مدة زيارة الموقع', 'Site visit'), 'Book a measuring visit': T('ابعت طلبك', 'Send your request'), 'Book the visit': T('ابعت مع موعد زيارة', 'Send and book a visit'),
    Measured: T('زرنا الموقع', 'Site visited'), Measuring: T('زيارة موقع', 'Site visit'), Fitting: T('توصيل وتركيب', 'Delivery and set-up'),
    'Final measure': T('اعتماد المخطط', 'Plan sign-off'), 'Being made': T('عم ينصنع', 'In production'), 'Ready to fit': T('جاهز للنقل', 'Ready to ship'), Fitted: T('انسلّم وتركّب', 'Delivered'),
    'Everything is fitted. Thank you.': T('انسلّم وتركّب، يعطيكم العافية.', 'Delivered and set up. Thank you.'), Cut: T('انقصّ الهيكل', 'Frame cut'), Made: T('تجمّع', 'Assembled'),
  },
}
