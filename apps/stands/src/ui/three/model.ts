import type { Catalog } from '../../system/catalog'
import { tagOf } from '../../system/engine'
import type { Design } from '../../system/input'
import { layout, type Layout } from '../../system/layout'

/** All the drawing needs, worked out from a design and the catalog. */
export interface Model { design: Design; plan: Layout; floor: string; finish: string; light: string }
export const modelOf = (cat: Catalog, design: Design): Model => ({
  design, plan: layout(cat, design), floor: tagOf(cat, design, 'floor') || 'carpet', finish: tagOf(cat, design, 'finish') || 'paint', light: tagOf(cat, design, 'light') || 'bright',
})
export type View = 'front' | 'left' | 'right' | 'top' | 'eye' | `piece${number}`
export const MAIN_VIEWS = ['left', 'front', 'right', 'eye', 'top'] as const
