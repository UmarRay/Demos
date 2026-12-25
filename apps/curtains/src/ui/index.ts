import type { SystemUi } from '@sys/ui'
import { FabricsPage, OptionsPage, ProductsPage } from './catalog'
import { ImportPage } from './import'
import { LineEditor, LinePicture, newInput } from './line'
import { Site } from './site'
import './style.css'

export const curtainUi: SystemUi = {
  brand: { ar: 'سِتارة', en: 'Sitara' },
  tagline: { ar: 'نظام مبيعات كامل لمحلات الستائر: من سعر الشباك على الموقع لحد التركيب عند الزبون.', en: 'A complete sales system for curtain shops, from the first price on the website to fitting day.' },
  LineEditor, LinePicture, newInput, Site,
  pages: [
    { id: 'products', label: { ar: 'المنتجات والأسعار', en: 'Products and prices' }, icon: 'window', need: 'catalog', Page: ProductsPage },
    { id: 'import', label: { ar: 'استيراد أسعار', en: 'Import prices' }, icon: 'upload', need: 'catalog', Page: ImportPage },
    { id: 'fabrics', label: { ar: 'الأقمشة', en: 'Fabrics' }, icon: 'fabric', need: 'catalog', Page: FabricsPage },
    { id: 'options', label: { ar: 'الإضافات', en: 'Options' }, icon: 'options', need: 'catalog', Page: OptionsPage },
  ],
}
