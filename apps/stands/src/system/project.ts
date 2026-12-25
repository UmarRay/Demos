import type { Rec, Text } from '@sys/core'
import type { Brief, Design } from './input'

export type Origin = 'generated' | 'refined' | 'manual' | 'visitor'
/** One idea for a stand. Changes never overwrite it: they make a new idea that points back to it. */
export interface Concept extends Rec {
  projectId: string; parentId: string | null; name: string; design: Design; origin: Origin
  /** What was typed to get here, and what it changed. */
  prompt: string; changes: Text[]
  /** Shown on the customer's page. */
  shared: boolean; createdAt: string; by: string
}
export interface Message { at: string; from: 'customer' | 'staff'; by: string; text: string }
/** Belongs to a customer; whoever may open the customer may open the project. */
export interface Project extends Rec {
  number: string; customerId: string; name: string; brief: Brief; token: string; closed: boolean; createdAt: string
  /** How many ideas were generated so far, so that asking again gives different ones. */
  made: number
  chosenId: string | null; chosenAt?: string; viewedAt?: string; quoteIds: string[]; messages: Message[]
}
export interface FileRec extends Rec { projectId: string; name: string; data: string; at: string; by: string }
export interface Photo extends Rec { projectId: string; conceptId: string; data: string; at: string }

export type ProjectState = 'brief' | 'ideas' | 'shared' | 'chosen' | 'quoted' | 'closed'
export function stateOfProject(p: Project, concepts: Pick<Concept, 'shared'>[]): ProjectState {
  if (p.closed) return 'closed'
  if (p.quoteIds.length) return 'quoted'
  if (p.chosenId) return 'chosen'
  if (concepts.some(c => c.shared)) return 'shared'
  return concepts.length ? 'ideas' : 'brief'
}

// ---------- design credits ----------
/** One use of credits, or one purchase. Monthly credits are spent first; bought ones never expire. */
export interface CreditMove extends Rec {
  at: string; month: string; userId: string; by: string; kind: 'use' | 'buy'; action: Action | 'pack'; projectId: string
  fromMonthly: number; fromBought: number
}
export const COSTS = { ideas: 1, refine: 1, photo: 4 } as const
export type Action = keyof typeof COSTS
export const PLANS = { solo: 80, team: 240, house: 600 } as const
export type PlanId = keyof typeof PLANS
export const PACK = 50
/** One per company, stored under the company's own id. */
export interface Studio extends Rec { plan: PlanId; watermark: string; caps: Record<string, number> }

export function balance(studio: Pick<Studio, 'plan'>, moves: CreditMove[], month: string) {
  const spent = moves.filter(m => m.kind === 'use' && m.month === month).reduce((n, m) => n + m.fromMonthly, 0)
  const bought = moves.reduce((n, m) => n + (m.kind === 'buy' ? m.fromBought : -m.fromBought), 0)
  const monthly = Math.max(0, PLANS[studio.plan] - spent)
  return { monthly, bought, left: monthly + bought }
}
