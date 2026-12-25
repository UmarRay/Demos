import type { Line, Money, Rec, Text } from '@sys/core'
import type { Look, Phase } from './catalog'

export interface Task extends Rec { orderId: string; title: Text; phase: Phase; room: string; hours: number; userId: string | null; due: string; done: boolean; doneAt: string; doneBy: string; note: string }
/** started is set while the clock runs. rate is what an hour cost us on that day. */
export interface Time extends Rec { orderId: string; userId: string; phase: Phase; day: string; mins: number; started: string; note: string; rate: Money }
/** A change to an approved project: new lines, and pieces that go back for credit. */
export interface Change extends Rec {
  orderId: string; ownerId: string; number: string; name: string; note: string; status: 'draft' | 'sent' | 'approved' | 'declined'
  lines: Line[]; returns: { lineId: string; qty: number; title: Text; room: string }[]
  /** Kept from the credit when equipment goes back. */
  feePct: number
  createdAt: string; sentAt?: string; decidedAt?: string; signedBy?: string; signature?: string; reason?: string
  /** Amounts fixed at the moment of approval. */
  outcome?: { credit: Money; fee: Money; delta: Money; cost: Money }
}
export interface Device extends Rec { orderId: string; customerId: string; lineId: string; itemId: string; name: Text; model: string; look: Look; room: string; serial: string; note: string; installedAt: string; warrantyMonths: number }
export interface Ticket extends Rec {
  number: string; orderId: string; customerId: string; ownerId: string; deviceId: string | null; status: 'open' | 'scheduled' | 'done'; userId: string | null; visitId: string | null
  /** Under warranty or a service plan on the day it was opened. */
  covered: boolean
  createdAt: string; messages: { at: string; from: 'staff' | 'customer'; by: string; text: string }[]
}
/** The engineer's approval of a quote. print is the content that was approved, so a later edit shows. */
export interface Review extends Rec { by: string; at: string; note: string; print: string }
export interface Stock extends Rec { itemId: string; place: string; qty: number; min: number }
export interface StockMove extends Rec { itemId: string; place: string; change: number; orderId: string | null; note: string; at: string; by: string }
