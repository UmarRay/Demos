import { coreMethods, type System } from '@sys/core'
import { priceLine } from './engine'
import { lineInput, type LineInput } from './input'
import { curtainMethods, readCatalog } from './methods'
import { seedDemo } from './seed'

export const curtains = {
  id: 'curtains',
  name: { ar: 'سِتارة', en: 'Sitara' },
  lineInput,
  price: (store, company, input) => priceLine(readCatalog(store, company.id), input),
  methods: curtainMethods,
  seedDemo,
} satisfies System<LineInput>
export const methods = { ...coreMethods(curtains as unknown as System), ...curtainMethods }
export type CurtainMethods = typeof methods
