import type { z } from 'zod'
import { AppError, randomId, type Text } from './base'
import { hashToken } from './auth'
import type { Activity, Calc, Company, Quote, Session, User } from './model'
import { can, type Permission } from './permissions'
import type { Store } from './store'

/** 'public': anyone. 'user': any signed-in member of a company. 'platform': runs the platform. */
export type Access = 'public' | 'user' | 'platform' | Permission | Permission[]

export interface Ctx {
  store: Store
  now: Date
  demo: boolean
  user?: User
  company?: Company
  /** Set by login and logout. The transport turns it into a cookie. */
  session?: string | null
  log(action: string, subject: string): void
}
export interface AuthedCtx extends Ctx { user: User; company: Company }

export interface Method<I = any, O = any, C = any> {
  access: Access
  input: z.ZodType<I>
  /** Hashing methods are async, so they group their own writes with store.atomic. */
  async?: boolean
  /** Calls per minute from one address; the server's default is 300. */
  limit?: number
  run(ctx: C, input: I): O
}
export type Methods = Record<string, Method>
export const open = <I, O>(input: z.ZodType<I>, run: (ctx: Ctx, input: I) => O): Method<I, O, Ctx> => ({ access: 'public', input, run })
export const secured = <I, O>(access: Exclude<Access, 'public'>, input: z.ZodType<I>, run: (ctx: AuthedCtx, input: I) => O): Method<I, O, AuthedCtx> => ({ access, input, run })
export const slow = <M extends Method>(m: M): M => ({ ...m, async: true })

export const limited = <M extends Method>(limit: number, m: M): M => ({ ...m, limit })

export type In<M> = M extends Method<infer I, any, any> ? I : never
export type Out<M> = M extends Method<any, infer O, any> ? Awaited<O> : never
export type Client<M> = <K extends keyof M & string>(name: K, input: In<M[K]>) => Promise<Out<M[K]>>

/** What each of the ten systems plugs into the shared core. */
export interface System<I = any> {
  id: string
  name: Text
  lineInput: z.ZodType<I>
  /** What a visitor of the public site may submit. By default any line without a typed price or cost. */
  visitorInput?: z.ZodType<I>
  /** Prices one line from the company's catalog. */
  price(store: Store, company: Company, input: I): Calc
  methods: Methods
  /** What a customer may read of a line's input. By default everything except a typed cost. */
  publicInput?(input: I): unknown
  /** The due day of the order a quote turns into. By default three weeks after approval. */
  due?(store: Store, quote: Quote): string | undefined
  /** Fills a new company with whatever the system needs to open. */
  setup?(store: Store, company: Company): void
  seedDemo(store: Store, now: Date): void
}

export interface Reply { data: unknown; session?: string | null }
export function createApi(methods: Methods, store: Store, opts: { demo: boolean; now?: () => Date }) {
  return async function call(name: string, raw: unknown, token?: string): Promise<Reply> {
    const m = Object.hasOwn(methods, name) ? methods[name] : undefined
    if (!m) throw new AppError('not_found', 404)
    const now = opts.now?.() ?? new Date()
    const ctx: Ctx = {
      store, now, demo: opts.demo,
      log(action, subject) {
        store.put<Activity>('activity', { id: randomId(), companyId: ctx.company?.id ?? '', at: now.toISOString(), by: ctx.user?.name ?? '', action, subject })
      },
    }
    if (token) {
      const s = store.get<Session>('sessions', await hashToken(token))
      const user = s && s.expires > now.getTime() ? store.get<User>('users', s.userId) : undefined
      const company = user && store.get<Company>('companies', user.companyId)
      if (user?.active && (user.role === 'platform' || company?.active)) { ctx.user = user; ctx.company = company }
    }
    if (m.access !== 'public') {
      if (!ctx.user) throw new AppError('login', 401)
      const { role } = ctx.user
      const ok = m.access === 'platform' ? role === 'platform'
        : !!ctx.company && (m.access === 'user' || [m.access].flat().some(p => can(role, p as Permission)))
      if (!ok) throw new AppError('forbidden', 403)
    }
    const parsed = m.input.safeParse(raw ?? {})
    if (!parsed.success) throw new AppError('invalid', 422, parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; '))
    const data = m.async ? await m.run(ctx, parsed.data) : store.atomic(() => m.run(ctx, parsed.data))
    return { data: data ?? null, session: ctx.session }
  }
}
export type ApiCall = ReturnType<typeof createApi>
