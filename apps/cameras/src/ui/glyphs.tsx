import type { Text } from '@sys/core'
import type { Glyph, SystemKind } from '../system/catalog'

const T = (ar: string, en: string): Text => ({ ar, en })
/** Our own line drawings on a 24 × 24 grid. */
const PATHS: Record<Glyph, string> = {
  bullet: 'M3 8l13-3 2 7-13 3zM18 7l3-1 1 4-3 1M9 14l1 5H5', dome: 'M4 7h16M5 7a7 7 0 0 0 14 0M12 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', ptz: 'M12 3v4M6 7h12v4a6 6 0 0 1-12 0zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM4 20l3-1M20 20l-3-1M12 21v-1',
  fisheye: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', reader: 'M7 3h10v18H7zM10 7h4M10 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3M12 15v2',
  button: 'M5 5h14v14H5zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', intercom: 'M6 3h12v18H6zM12 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM10 14h4M10 17h4', contact: 'M4 6h6v12H4zM14 6h6v12h-6z', motion: 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10',
  siren: 'M7 17v-5a5 5 0 0 1 10 0v5M4 20h16v-3H4zM12 4V2M4 7 2.500 5.500M20 7l1.500-1.500', panel: 'M4 4h16v16H4zM8 8h8v4H8zM8 16h.010M12 16h.010M16 16h.010', keypad: 'M5 3h14v18H5zM9 8h.010M12 8h.010M15 8h.010M9 12h.010M12 12h.010M15 12h.010M9 16h.010M12 16h.010M15 16h.010',
  smoke: 'M4 15h16l-2 4H6zM8 11c0-2 2-2 2-4M13 11c0-2 2-2 2-4', callpoint: 'M4 4h16v16H4zM12 8v5M12 16h.010', switch: 'M3 8h18v8H3zM7 12h.010M10 12h.010M13 12h.010M17 11v2', recorder: 'M3 6h18v12H3zM8 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM15 10h3M15 14h3',
  rack: 'M5 3h14v18H5zM8 7h8M8 11h8M8 15h8', wifi: 'M4 10a12 12 0 0 1 16 0M7 13.500a7.500 7.500 0 0 1 10 0M12 18h.010', speaker: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6', door: 'M6 21V3h12v18M3 21h18M14 12h.010', part: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM12 12l8-4.500M12 12v9M12 12 4 7.500',
}
export const SYSTEM: Record<SystemKind, { name: Text; color: string }> = {
  video: { name: T('كاميرات', 'Cameras'), color: '#2456d6' }, access: { name: T('أبواب ودخول', 'Doors and access'), color: '#b4470e' }, intrusion: { name: T('إنذار سرقة', 'Intruder alarm'), color: '#a8175b' },
  fire: { name: T('إنذار حريق', 'Fire alarm'), color: '#c32014' }, network: { name: T('شبكة', 'Network'), color: '#5a5f6b' }, audio: { name: T('صوت', 'Audio'), color: '#0f766e' },
}
export const GlyphPath = ({ glyph }: { glyph: Glyph }) => <path d={PATHS[glyph]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
export const GlyphIcon = ({ glyph, system }: { glyph: Glyph; system: SystemKind }) => <span className="glyph" style={{ background: SYSTEM[system].color }}><svg viewBox="0 0 24 24" aria-hidden="true"><GlyphPath glyph={glyph} /></svg></span>
