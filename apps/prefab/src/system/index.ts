import { coreMethods, type System } from '@sys/core'
import { priceLine } from './engine'
import { lineInput, type LineInput } from './input'
import { prefabMethods, readCatalog, setup } from './methods'
import { seedDemo } from './seed'

export const prefab = {
  id: 'prefab',
  name: { ar: 'رَحبة', en: 'Rahba' },
  lineInput,
  price: (store, company, input) => priceLine(readCatalog(store, company.id), input),
  methods: prefabMethods,
  setup,
  seedDemo,
} satisfies System<LineInput>
// prefabMethods comes second: its site.request takes a design in place of the shared list of windows.
export const methods = { ...coreMethods(prefab as unknown as System), ...prefabMethods }
export type PrefabMethods = typeof methods
