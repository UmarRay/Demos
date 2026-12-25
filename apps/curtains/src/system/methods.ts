import { AppError, companyBySlug, open, owned, randomId, schemas as s, secured, type AuthedCtx, type Company, type Store, type Supplier } from '@sys/core'
import { z } from 'zod'
import type { Catalog, Fabric, OptionGroup, PriceChange, Product } from './catalog'
import { priceLine } from './engine'
import { windowInput } from './input'

export const readCatalog = (store: Store, companyId: string): Catalog => ({
  products: store.list<Product>('products', companyId), fabrics: store.list<Fabric>('fabrics', companyId), options: store.list<OptionGroup>('options', companyId),
})
/** Sellers and visitors get prices to show, never purchase costs. */
export const withoutCosts = (c: Catalog): Catalog => ({
  products: c.products.map(p => p.kind === 'sewn'
    ? { ...p, trackCostPerM: 0, headings: p.headings.map(h => ({ ...h, makingCost: 0 })), linings: p.linings.map(l => ({ ...l, costPerM: 0 })) }
    : { ...p, costPct: 0 }),
  fabrics: c.fabrics.map(f => ({ ...f, costPerM: 0 })),
  options: c.options.map(o => ({ ...o, choices: o.choices.map(x => ({ ...x, cost: 0 })) })),
})
/** What the public site may read: no supplier links and, if the shop hides prices, no prices either. */
export function publicCatalog(c: Catalog, showPrices: boolean): Catalog {
  const products = c.products.filter(p => p.active && p.isPublic)
  const ids = new Set(products.map(p => p.id))
  const open = withoutCosts({ products, fabrics: c.fabrics.filter(f => f.active && f.productIds.some(id => ids.has(id))), options: c.options.filter(o => o.productIds.some(id => ids.has(id))) })
  const hide = (n: number) => (showPrices ? n : 0)
  return {
    products: open.products.map((p): Product => {
      const b = { ...p, supplierId: '' }
      if (b.kind === 'grid') return { ...b, grids: showPrices ? b.grids : [] }
      if (b.kind === 'area') return { ...b, perM2: hide(b.perM2) }
      return { ...b, trackPerM: hide(b.trackPerM), headings: b.headings.map(h => ({ ...h, making: hide(h.making) })), linings: b.linings.map(l => ({ ...l, perM: hide(l.perM) })) }
    }),
    fabrics: open.fabrics.map(f => ({ ...f, supplierId: '', perM: hide(f.perM) })),
    options: open.options.map(o => ({ ...o, choices: o.choices.map(x => ({ ...x, price: hide(x.price) })) })),
  }
}

const size = z.number().int().min(1).max(30_000)
const rising = (a: number[]) => a.every((n, i) => i === 0 || n > a[i - 1])
const grid = z.object({
  group: z.string().trim().min(1).max(20), widths: z.array(size).min(1).max(80).refine(rising, 'widths must rise'),
  heights: z.array(size).min(1).max(80).refine(rising, 'heights must rise'), prices: z.array(z.array(s.money.nullable())).min(1),
}).refine(g => g.prices.length === g.heights.length && g.prices.every(r => r.length === g.widths.length), 'the table does not match its sizes')
const base = {
  id: s.id.optional(), name: s.name2, about: s.text, look: z.enum(['curtain', 'sheer', 'roller', 'roman', 'zebra', 'venetian']), supplierId: s.id,
  active: z.boolean(), isPublic: z.boolean(), minW: size, maxW: size, minH: size, maxH: size,
}
const product = z.discriminatedUnion('kind', [
  z.object({ ...base, kind: z.literal('grid'), costPct: s.percent, grids: z.array(grid).max(12).refine(g => new Set(g.map(x => x.group)).size === g.length, 'each price group once') }),
  z.object({ ...base, kind: z.literal('area'), costPct: s.percent, perM2: s.money, minM2: z.number().min(0).max(100) }),
  z.object({
    ...base, kind: z.literal('sewn'), hems: z.number().int().min(0).max(2000), sides: z.number().int().min(0).max(2000), trackPerM: s.money, trackCostPerM: s.money,
    headings: z.array(z.object({ id: s.id, name: s.name2, fullness: z.number().min(1).max(5), making: s.money, makingCost: s.money })).min(1).max(20),
    linings: z.array(z.object({ id: s.id, name: s.name2, perM: s.money, costPerM: s.money })).max(20),
  }),
]).refine(p => p.minW <= p.maxW && p.minH <= p.maxH, 'smallest size is above the largest')
const fabric = z.object({
  id: s.id.optional(), name: s.name2, supplierId: s.id, productIds: z.array(s.id).max(100), active: z.boolean(), group: z.string().trim().min(1).max(20),
  colors: z.array(z.object({ id: s.id, name: s.name2, hex: z.string().regex(/^#[0-9a-f]{6}$/i) })).min(1).max(60),
  perM: s.money, costPerM: s.money, width: size, repeat: z.number().int().min(0).max(5000), railroad: z.boolean(),
})
const option = z.object({
  id: s.id.optional(), name: s.name2, productIds: z.array(s.id).max(100), required: z.boolean(),
  choices: z.array(z.object({ id: s.id, name: s.name2, price: s.money, cost: s.money, per: z.enum(['item', 'mWidth', 'm2', 'pct']), maxW: z.number().int().min(0).max(30_000) })).min(1).max(30),
})

function change(ctx: AuthedCtx, before: Product, what: string) {
  ctx.store.put<PriceChange>('priceChanges', { id: randomId(), companyId: ctx.company.id, at: ctx.now.toISOString(), by: ctx.user.name, productId: before.id, what, before, undone: false })
}
/** Applies f to every selling price of a product. */
export function mapPrices(p: Product, f: (n: number) => number): Product {
  const g = (n: number) => Math.max(0, Math.round(f(n)))
  if (p.kind === 'grid') return { ...p, grids: p.grids.map(x => ({ ...x, prices: x.prices.map(r => r.map(n => (n === null ? null : g(n)))) })) }
  if (p.kind === 'area') return { ...p, perM2: g(p.perM2) }
  return { ...p, headings: p.headings.map(h => ({ ...h, making: g(h.making) })) }
}
const checkRefs = (ctx: AuthedCtx, supplierId: string, productIds: string[] = []) => {
  owned<Supplier>(ctx, 'suppliers', supplierId)
  for (const id of productIds) owned<Product>(ctx, 'products', id)
}

export const curtainMethods = {
  'catalog.get': secured('user', s.none, ctx => {
    const c = readCatalog(ctx.store, ctx.company.id)
    return ['owner', 'manager'].includes(ctx.user.role) ? c : withoutCosts(c)
  }),
  'products.save': secured('catalog', product, (ctx, i) => {
    checkRefs(ctx, i.supplierId)
    const old = i.id ? owned<Product>(ctx, 'products', i.id) : undefined
    if (old && JSON.stringify(mapPrices(old, n => n)) !== JSON.stringify({ ...old, ...i })) change(ctx, old, 'edit')
    ctx.log('product.saved', i.name.ar || i.name.en)
    return ctx.store.put<Product>('products', { ...i, id: old?.id ?? randomId(), companyId: ctx.company.id } as Product)
  }),
  /** Replaces the price tables of one product and nothing else. */
  'products.import': secured('catalog', z.object({ productId: s.id, grids: z.array(grid).min(1).max(12) }), (ctx, i) => {
    const p = owned<Product>(ctx, 'products', i.productId)
    if (p.kind !== 'grid') throw new AppError('invalid', 422)
    change(ctx, p, 'import')
    const kept = p.grids.filter(g => !i.grids.some(n => n.group === g.group))
    const grids = [...kept, ...i.grids].sort((a, b) => a.group.localeCompare(b.group))
    ctx.log('prices.imported', p.name.ar || p.name.en)
    return ctx.store.put<Product>('products', {
      ...p, grids, maxW: Math.max(...grids.map(g => g.widths.at(-1)!)), maxH: Math.max(...grids.map(g => g.heights.at(-1)!)),
    })
  }),
  'products.adjust': secured('catalog', z.object({ productIds: z.array(s.id).min(1).max(200), kind: z.enum(['pct', 'amount']), value: z.number().min(-1e9).max(1e9) }), (ctx, i) => {
    if (i.kind === 'pct' && i.value <= -100) throw new AppError('invalid', 422)
    for (const id of i.productIds) {
      const p = owned<Product>(ctx, 'products', id)
      change(ctx, p, i.kind === 'pct' ? `${i.value > 0 ? '+' : ''}${i.value}%` : 'amount')
      ctx.store.put('products', mapPrices(p, n => (i.kind === 'pct' ? n * (1 + i.value / 100) : n + i.value)))
      ctx.log('prices.adjusted', p.name.ar || p.name.en)
    }
  }),
  'prices.history': secured('catalog', s.none, ctx => ctx.store.list<PriceChange>('priceChanges', ctx.company.id)
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50).map(({ before, ...c }) => ({ ...c, name: before.name }))),
  /** Puts a product back as it was before one change. Newer changes to it must be undone first. */
  'prices.undo': secured('catalog', z.object({ id: s.id }), (ctx, i) => {
    const c = owned<PriceChange>(ctx, 'priceChanges', i.id)
    const newer = ctx.store.list<PriceChange>('priceChanges', ctx.company.id).some(x => x.productId === c.productId && !x.undone && x.at > c.at)
    if (c.undone || newer) throw new AppError('undo_newer', 409)
    ctx.store.put('products', c.before)
    ctx.store.put('priceChanges', { ...c, undone: true })
    ctx.log('prices.undone', c.before.name.ar || c.before.name.en)
  }),
  'fabrics.save': secured('catalog', fabric, (ctx, i) => {
    checkRefs(ctx, i.supplierId, i.productIds)
    if (i.id) owned<Fabric>(ctx, 'fabrics', i.id)
    ctx.log('fabric.saved', i.name.ar || i.name.en)
    return ctx.store.put<Fabric>('fabrics', { ...i, id: i.id ?? randomId(), companyId: ctx.company.id })
  }),
  'options.save': secured('catalog', option, (ctx, i) => {
    for (const id of i.productIds) owned<Product>(ctx, 'products', id)
    if (i.id) owned<OptionGroup>(ctx, 'options', i.id)
    ctx.log('option.saved', i.name.ar || i.name.en)
    return ctx.store.put<OptionGroup>('options', { ...i, id: i.id ?? randomId(), companyId: ctx.company.id })
  }),
  'site.catalog': open(z.object({ slug: s.short }), (ctx, i) => {
    const c = companyBySlug(ctx, i.slug)
    return publicCatalog(readCatalog(ctx.store, c.id), c.settings.publicPrices)
  }),
  'site.estimate': open(z.object({ slug: s.short, input: windowInput }), (ctx, i) => {
    const c: Company = companyBySlug(ctx, i.slug)
    const calc = priceLine(publicCatalog(readCatalog(ctx.store, c.id), true), i.input)
    return { price: c.settings.publicPrices ? calc.unitPrice : null, problems: calc.problems, title: calc.title }
  }),
}
