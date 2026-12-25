import type { Rec } from '@sys/core'

/** Plan coordinates and heights are whole millimetres from the top left corner of the floor. */
export interface Point { x: number; y: number }
/** wall stops sight. door and window are openings laid over a wall, and sight passes through them. */
export interface Wall { id: string; kind: 'wall' | 'door' | 'window'; x1: number; y1: number; x2: number; y2: number }
/** A named area. Outdoor areas have no walls of their own. */
export interface Room { id: string; name: string; x: number; y: number; w: number; h: number; outdoor: boolean }
export interface Device extends Point {
  id: string; productId: string; label: string
  /** Direction it looks at, in degrees clockwise from the right of the plan. */
  angle: number
  /** Chosen lens or detection angle in degrees. */
  fov: number
  height: number
  accessories: Record<string, number>
  /** What the camera must be able to do, and how far away. Null: general view. */
  goal: { level: Level; distance: number } | null
  /** Already on site: shown and checked, never priced. */
  existing: boolean
  /** Offered to the customer as an extra. */
  optional: boolean
  note: string
}
export interface Cable {
  id: string; cableId: string; from: string | null; to: string | null
  /** Corners between the two ends; a free end is the first or last point. */
  points: Point[]
  /** Length that the plan cannot show, such as a riser to another floor. */
  extra: number
}
export interface Floor {
  id: string; name: string; w: number; h: number; ceiling: number
  /** Photo record used as the background, stretched over the floor. */
  imageId: string
  walls: Wall[]; rooms: Room[]; devices: Device[]; cables: Cable[]
}
export const LEVELS = ['detect', 'observe', 'recognise', 'identify'] as const
export type Level = (typeof LEVELS)[number]
export interface Design {
  floors: Floor[]
  /** Recording: how many days are kept and how many hours a day are recorded. */
  days: number; hours: number
}
export interface Survey extends Rec, Design {
  number: string; customerId: string; name: string; address: string; createdAt: string; updatedAt: string; updatedBy: string
  /** Rises with every saved design, so two people cannot overwrite each other. */
  rev: number
  archived: boolean; quoteIds: string[]
}

export const INSTALL = ['planned', 'cabled', 'mounted', 'live', 'issue'] as const
export type InstallStatus = (typeof INSTALL)[number]
/** What the installers record for one device. Kept apart from the design so both can be edited at once. */
export interface Install extends Rec {
  surveyId: string; deviceId: string; status: InstallStatus; serial: string; ip: string; installedAt: string; note: string; by: string; at: string
}
export interface Comment extends Rec { surveyId: string; floorId: string; x: number | null; y: number | null; text: string; by: string; guest: boolean; at: string; done: boolean }
export interface Photo extends Rec { surveyId: string; deviceId: string; note: string; data: string; by: string; at: string; plan: boolean }
export const SHARE_MODES = ['view', 'comment', 'work'] as const
/** A guest link. Its id is the secret part of the address. */
export interface Share extends Rec { surveyId: string; name: string; mode: (typeof SHARE_MODES)[number]; expires: string; createdAt: string; by: string; openedAt: string }
/** The plan exactly as it was when a quote version was prepared: what the customer's link shows. */
export interface Snapshot extends Rec { quoteId: string; n: number; surveyId: string; name: string; design: Design }
