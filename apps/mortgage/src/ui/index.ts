import type { SystemUi } from '@sys/ui'
import { FeesPage, LoansPage, RulesPage } from './catalog'
import { FilePage, Files } from './files'
import { PlanLink } from './link'
import { Insights, SettingsPage } from './office'
import { PlanPage } from './plan'
import { PrintPlan } from './print'
import { Site } from './site'
import { CustomerPage, Plans, Today } from './today'
import { actions, errors, words } from './words'
import './style.css'

const nothing = () => null
export const mortgageUi: SystemUi = {
  brand: { ar: 'مِفتاح', en: 'Miftah' },
  tagline: { ar: 'نظام كامل لمستشاري القروض السكنية: قارن الخيارات مع الزبون، وابعتله رابط يفهم منه كلفة كل قرض على السنين.', en: 'A complete system for home-loan advisers: compare options with the borrower and send a link that shows what each loan costs over the years.' },
  // Loan plans replace quote lines, so the line editor and picture are never shown.
  LineEditor: nothing, LinePicture: nothing, newInput: async () => null,
  Site, CustomerLink: PlanLink, prints: { plan: PrintPlan }, words, errors, labels: { actions },
  screens: {
    today: { Page: Today }, customer: { Page: CustomerPage }, quotes: { label: { ar: 'المقارنات', en: 'Plans' }, Page: Plans }, quote: { Page: PlanPage },
    orders: { label: { ar: 'ملفات القروض', en: 'Loan files' }, icon: 'M3 6h7l2 3h9v11H3zM3 6v14', Page: Files }, order: { Page: FilePage }, suppliers: null, reports: { Page: Insights }, settings: { Page: SettingsPage },
  },
  pages: [
    { id: 'loans', label: { ar: 'القروض والفوائد', en: 'Loans and rates' }, icon: 'M5 19 19 5M7.500 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM16.500 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', need: 'catalog', Page: LoansPage },
    { id: 'fees', label: { ar: 'قوالب الرسوم', en: 'Fee templates' }, icon: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', need: 'catalog', Page: FeesPage },
    { id: 'rules', label: { ar: 'قواعد الحساب', en: 'Calculation rules' }, icon: 'options', need: 'catalog', Page: RulesPage },
  ],
}
