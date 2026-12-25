import type { Text } from '@sys/core'
import type { SystemUi } from '@sys/ui'
import { BuildsPage, ItemsPage, OptionsPage } from './catalog'
import { CreditsPage } from './credits'
import { DrawingsPage, PrintDrawing } from './drawings'
import { LineDrawing, LineEditor, LinePicture, newInput } from './fields'
import { ProjectsPage } from './projects'
import { Site } from './site'
import './style.css'

const T = (ar: string, en: string): Text => ({ ar, en })
export const standUi: SystemUi = {
  brand: T('جَناح', 'Janah'),
  tagline: T('من بريف الزبون لستاند جاهز بالمعرض: أفكار ثلاثية الأبعاد، موافقة، سعر، ومخططات للورشة.', 'From the customer’s brief to a finished stand at the show: 3D ideas, approval, price and drawings for the workshop.'),
  LineEditor, LinePicture, LineDrawing, newInput, Site,
  pages: [
    { id: 'projects', label: T('المشاريع', 'Projects'), icon: 'M12 3l9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8', need: 'sales', Page: ProjectsPage },
    { id: 'drawings', label: T('المخططات الفنية', 'Technical drawings'), icon: 'M4 4h16v16H4zM4 10h7M11 4v6M14 20v-7h6', need: 'orders', Page: DrawingsPage },
    { id: 'builds', label: T('أنواع البناء', 'Build types'), icon: 'M3 21V8l9-5 9 5v13M8 21v-9h8v9', need: 'catalog', Page: BuildsPage },
    { id: 'items', label: T('الأثاث والمعدات', 'Furniture and equipment'), icon: 'M5 11V6h14v5M3 11h18v6H3zM5 17v3M19 17v3', need: 'catalog', Page: ItemsPage },
    { id: 'options', label: T('التشطيب والخدمات', 'Finishes and services'), icon: 'options', need: 'catalog', Page: OptionsPage },
    { id: 'credits', label: T('رصيد التصميم', 'Design credits'), icon: 'M12 3l2.500 6.500L21 12l-6.500 2.500L12 21l-2.500-6.500L3 12l6.500-2.500z', need: 'reports', Page: CreditsPage },
  ],
  orderLink: { page: 'drawings', label: T('المخططات الفنية', 'Technical drawings') },
  prints: { drawing: PrintDrawing },
  demoLinks: [{ label: T('أفكار وصلت لزبون', 'A customer’s ideas'), about: T('بيلفّ الستاند ويختار فكرة أو يطلب تعديل', 'Turn each stand, pick one or ask for a change'), hash: 'site-demo-show-p1-demoshow' }],
  labels: {
    actions: {
      'project.created': T('فتح مشروع', 'Started a project'), 'project.ideas': T('عمل أفكار', 'Made ideas'), 'project.shared': T('شارك فكرة مع الزبون', 'Shared an idea'), 'project.chosen': T('الزبون اختار فكرة', 'Customer chose an idea'),
      'build.saved': T('عدّل نوع بناء', 'Saved a build type'), 'item.saved': T('عدّل قطعة', 'Saved a piece'), 'option.saved': T('عدّل تشطيب أو خدمة', 'Saved a finish or service'), 'credits.saved': T('عدّل حدود الرصيد', 'Changed credit limits'), 'credits.bought': T('زاد رصيد التصميم', 'Added design credits'),
    },
    sources: { showroom: T('معرض', 'Trade show') },
  },
  errors: {
    no_credits: T('خلص رصيد التصميم لهالشهر. المدير بيقدر يزيده من صفحة الرصيد.', 'Design credits are used up for this month. An admin can add more on the credits page.'), credit_cap: T('وصلت لحدّك الشهري من الرصيد', 'You have reached your monthly credit limit'),
    dates: T('راجع التواريخ: آخر يوم لازم يكون بعد أول يوم', 'Check the dates: the last day must come after the first'), no_provider: T('خدمة الصور الواقعية مو موصولة لسا', 'The realistic picture service is not connected yet'),
    chosen: T('الزبون اختار هالفكرة، ما بتنشال', 'The customer chose this idea, so it stays'), too_many: T('وصلت للحد الأقصى بهالمشروع', 'This project has reached its limit'), no_payment: T('الدفع مو موصول لسا', 'Payment is not connected yet'),
    video: T('متصفحك ما بيقدر يسجّل فيديو', 'Your browser cannot record video'), bad_file: T('ما قدرنا نقرا هالملف', 'We could not read this file'), big_file: T('الملف كبير كتير', 'This file is too large'),
  },
  words: {
    Room: T('الموقع', 'Position'), 'No room': T('الستاند', 'Stand'), 'Add the first window and the price shows right away.': T('ضيف ستاند وبيطلع السعر فوراً، أو اعمل العرض من فكرة بصفحة المشاريع.', 'Add a stand and the price shows right away, or make the quote from an idea in Projects.'),
    'Book a measuring visit': T('احكي مع مصمم', 'Talk to a designer'), 'Book the visit': T('احجز الاجتماع', 'Book the meeting'), 'Send without a visit': T('ابعت الطلب بلا اجتماع', 'Send without a meeting'), 'Measuring visit': T('مدة الاجتماع', 'Meeting length'), 'First visit at': T('أول اجتماع الساعة', 'First meeting at'),
    Measured: T('اجتمعنا', 'Met'), Measuring: T('اجتماع', 'Meeting'), Fitting: T('تركيب بالمعرض', 'Building at the show'), Visit: T('زيارة', 'Visit'),
    'Final measure': T('اعتماد المخططات', 'Drawings signed off'), 'Being made': T('عم ينبنى بالورشة', 'Being built'), 'Ready to fit': T('جاهز للنقل', 'Ready to ship'), Fitted: T('تسلّم بالمعرض', 'Handed over'), 'Everything is fitted. Thank you.': T('الستاند جاهز بالمعرض. بالتوفيق!', 'Your stand is ready at the show. Good luck!'),
    Cut: T('انقص الخشب', 'Panels cut'), Made: T('تجمّع بالورشة', 'Test-built'), 'Best-selling products': T('الستاندات الأكتر بيع', 'Best-selling stands'),
    'Instant price and booking a visit': T('ستاند ثلاثي الأبعاد وسعر فوري', 'A 3D stand and an instant price'), 'Customers, measuring and quotes from a phone': T('بريفات وأفكار وعروض أسعار', 'Briefs, ideas and quotes'), 'Prices, suppliers, team and reports': T('أسعار وأثاث وموظفين ورصيد تصميم', 'Rates, furniture, team and design credits'), 'Orders and sizes without prices': T('مخططات فنية ومقاسات بلا أسعار', 'Technical drawings without prices'),
  },
}
