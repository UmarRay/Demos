import { fromMm, tx, type Lang } from '@sys/core'
import { UNIT_NAMES, useApi, useApp, useLoad } from '@sys/ui'
import { useCallback } from 'react'
import type { PrefabMethods } from '../system'
import type { Catalog, Unit } from './types'
import { fits } from '../system/engine'
import type { Design } from '../system/input'

/** Pictures on one screen share one request. */
const cache = new Map<string, { at: number; data: Promise<Catalog> }>()
export const forgetCatalog = () => cache.clear()
export function useCatalog(slug?: string) {
  const api = useApi<PrefabMethods>()
  const { me } = useApp()
  const key = slug ? `site ${slug}` : `user ${me.user?.id}`
  return useLoad(() => {
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < 30_000) return hit.data
    const data = slug ? api('site.catalog', { slug }) : api('catalog.get', {})
    cache.set(key, { at: Date.now(), data })
    data.catch(() => cache.delete(key))
    return data
  }, [key])
}
export const extrasOf = (cat: Catalog, d: Design) => new Set(cat.options.filter(o => fits(o, d.modelId)).flatMap(o => o.choices.filter(c => c.id === d.options[o.id]).map(c => c.shows)))
export function useSize(unit?: Unit) {
  const { settings, lang } = useApp()
  const u = unit ?? settings?.unit ?? 'm'
  const size = useCallback((mm: number) => `${fromMm(mm, u)}`, [u])
  return { unit: u, size, long: (mm: number, l: Lang = lang) => `${size(mm)} ${tx(UNIT_NAMES[u], l)}` }
}
