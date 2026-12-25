import type { KeyboardEvent, ReactNode } from 'react'
import type { Effect, Look, RoomKind } from '../system/catalog'

/** One line drawing for each kind of equipment, on a 48 × 48 grid. */
const DRAW: Record<Look, string> = {
  screen: 'M5 10h38v24H5zM18 40h12M24 34v6', projector: 'M6 17h36v16H6zM16 25a4 4 0 1 0 8 0 4 4 0 1 0-8 0M31 23h6M31 27h6M12 33v4M36 33v4', speaker: 'M13 5h22v38H13zM24 36a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM24 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  ceiling: 'M5 12h38M12 12c0 7 5 12 12 12s12-5 12-12M17 32c4 3 10 3 14 0M13 38c7 5 15 5 22 0', amp: 'M5 15h38v18H5zM12 24a4 4 0 1 0 8 0 4 4 0 1 0-8 0M27 21h10M27 27h10M10 33v4M38 33v4', rack: 'M11 4h26v40H11zM11 13h26M11 22h26M11 31h26M16 8.500h4M16 17.500h4M16 26.500h4',
  keypad: 'M13 6h22v36H13zM18 12h12M18 20h12M18 28h12M18 36h12', panel: 'M6 9h36v30H6zM12 15h11v8H12zM27 15h9v8h-9zM12 28h24M12 33h15', light: 'M24 5a13 13 0 0 0-7 24v5h14v-5A13 13 0 0 0 24 5ZM19 39h10M21 43h6', shade: 'M6 6h36M9 6v28h30V6M9 13h30M9 20h30M9 27h30M24 34v8',
  climate: 'M24 42a18 18 0 1 0 0-36 18 18 0 0 0 0 36ZM24 14v11l7 5', camera: 'M6 14h25v14H6zM31 18l10-5v16l-10-5M15 28v8M9 38h12', doorbell: 'M15 5h18v38H15zM24 18a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM24 37a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z', lock: 'M11 21h26v21H11zM16 21v-6a8 8 0 0 1 16 0v6M24 29v6',
  wifi: 'M5 19c11-10 27-10 38 0M12 27c7-6 17-6 24 0M18 34c4-3 8-3 12 0M24 41h.010', switch: 'M4 17h40v14H4zM10 22h4v4h-4zM18 22h4v4h-4zM26 22h4v4h-4zM36 24h3', sensor: 'M16 8h16l4 12H12zM16 27c5 4 11 4 16 0M11 34c8 7 18 7 26 0', mic: 'M19 6h10v20H19zM12 22c0 16 24 16 24 0M24 34v8M17 42h14',
  hub: 'M7 17h34v16H7zM13 25h.010M19 25h.010M27 25h9M14 33v4M34 33v4', cable: 'M8 8v9c0 14 32 0 32 16v7M4 8h8M36 40h8', work: 'M30 8a9 9 0 0 0-11 11L6 32a5 5 0 0 0 8 8l13-13A9 9 0 0 0 40 17l-6 6-7-7z', plan: 'M24 42S7 33 7 19a9 9 0 0 1 17-5 9 9 0 0 1 17 5c0 14-17 23-17 23Z',
}
export const DeviceArt = ({ look, color }: { look: Look; color: string }) => <svg className="device" viewBox="0 0 48 48" aria-hidden="true" style={{ color }}><rect width="48" height="48" rx="10" fill="currentColor" opacity=".13" /><path d={DRAW[look]} fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" transform="translate(6 6) scale(.75)" /></svg>

const W = 300, H = 215
/** Furniture for each room, standing on a floor at y = 200. */
const FURNITURE: Record<string, ReactNode> = {
  bedroom: <><path d="M34 200v-44h10v18h112v26h-8v-10H44v10z" /><rect x="50" y="160" width="34" height="14" rx="6" className="soft" /><path d="M172 200v-32h28v32z" /></>,
  kids: <><path d="M150 200v-70h8v24h82v-24h8v70h-8v-14h-82v14z" /><rect x="164" y="143" width="26" height="11" rx="5" className="soft" /><circle cx="60" cy="186" r="14" className="soft" /><path d="M90 200v-24h24v24z" /></>,
  cinema: <><path d="M36 200v-34q0-10 10-10h32q10 0 10 10v34zM100 200v-34q0-10 10-10h32q10 0 10 10v34zM164 200v-34q0-10 10-10h32q10 0 10 10v34z" /><path d="M30 178h12v22H30zM94 178h12v22H94zM158 178h12v22h-12zM210 178h12v22h-12z" className="soft" /></>,
  living: <><path d="M30 200v-32q0-8 8-8h8v-8q0-10 10-10h92q10 0 10 10v8h8q8 0 8 8v32z" /><rect x="60" y="150" width="38" height="22" rx="6" className="soft" /><rect x="104" y="150" width="38" height="22" rx="6" className="soft" /><path d="M204 200v-18h64v18h-6v-12h-52v12z" /></>,
  kitchen: <><path d="M24 200v-52h150v52z" /><path d="M24 142h156v8H24z" className="soft" /><path d="M206 200V92h64v108z" /><path d="M206 138h64M214 118v12M214 148v18" stroke="#0b3134" strokeWidth="3" /><path d="M52 142v-14h26v14z" className="soft" /></>,
  entrance: <><path d="M44 200V92h62v108z" /><path d="M54 104h42v36H54z" className="soft" /><path d="M210 200v-40h8v40z" /><circle cx="214" cy="140" r="34" className="leaf" /><circle cx="240" cy="158" r="20" className="leaf" /></>,
  meeting: <><path d="M40 162h200v10H40zM70 172h10v28H70zM200 172h10v28h-10z" /><path d="M60 156v-24h26v24zM126 156v-24h26v24zM192 156v-24h26v24z" className="soft" /></>,
  boss: <><path d="M70 152h150v10H70zM80 162h10v38H80zM170 162h40v38h-40z" /><path d="M120 148v-26h40v26z" className="soft" /></>,
  training: <><path d="M30 178h64v8H30zM36 186h6v14h-6zM82 186h6v14h-6zM118 178h64v8h-64zM124 186h6v14h-6zM170 186h6v14h-6zM206 178h64v8h-64zM212 186h6v14h-6zM258 186h6v14h-6z" /><path d="M50 172v-22h24v22zM138 172v-22h24v22zM226 172v-22h24v22z" className="soft" /></>,
  reception: <><path d="M40 200v-54h130v54z" /><path d="M34 140h142v8H34z" className="soft" /><path d="M206 200v-30h58v30z" /><path d="M206 172v-16h12v16z" className="soft" /></>,
  desks: <><path d="M24 164h110v8H24zM32 172h6v28h-6zM120 172h6v28h-6zM160 164h110v8H160zM168 172h6v28h-6zM256 172h6v28h-6z" /><path d="M42 160v-22h30v22zM86 160v-22h30v22zM178 160v-22h30v22zM222 160v-22h30v22z" className="soft" /></>,
  lobby: <><path d="M40 200V86h50v114zM96 200V86h50v114z" className="soft" /><path d="M92 86h2v114h-2z" /><path d="M214 200v-28h34v28z" /><path d="M231 172c-24-16-18-40-10-52 8 14 12 28 10 52c4-32 14-46 26-52c2 22-8 42-26 52z" className="leaf" /></>,
}
const hasWindow = (id: string) => !['cinema', 'entrance', 'lobby'].includes(id)

function Room({ kind, on, label, selected, onPick }: { kind: RoomKind; on: Set<Effect>; label: string; selected: boolean; onPick(): void }) {
  const lit = on.has('light')
  const big = kind.id === 'cinema' || kind.id === 'meeting' || kind.id === 'training'
  const press = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick() } }
  return <g className={`room ${lit ? 'lit' : ''} ${selected ? 'sel' : ''}`} role="button" tabIndex={0} aria-pressed={selected} aria-label={label} onClick={onPick} onKeyDown={press}>
    <rect width={W} height={H} className="wall" />
    <rect y="200" width={W} height="15" className="floor" />
    {hasWindow(kind.id) && <g><rect x="196" y="36" width="76" height={kind.id === 'kitchen' ? 44 : 78} className="glass" /><path d={`M234 36v${kind.id === 'kitchen' ? 44 : 78}`} stroke="#0b3134" strokeWidth="3" /></g>}
    <g className="things">{FURNITURE[kind.id]}</g>
    {on.has('shade') && <g className="pop">{(hasWindow(kind.id) ? [0, 1, 2, 3, 4, 5] : [0, 1, 2]).map(i => <rect key={i} x={hasWindow(kind.id) ? 192 : 226} y={34 + i * 10} width={hasWindow(kind.id) ? 84 : 54} height="8" rx="2" fill="#8fd3ea" />)}</g>}
    {on.has('screen') && <g className="pop"><rect x={big ? 62 : 46} y={big ? 40 : 58} width={big ? 128 : 96} height={big ? 74 : 56} rx="4" fill="#0a2326" /><rect x={big ? 67 : 50} y={big ? 45 : 62} width={big ? 118 : 88} height={big ? 64 : 48} rx="2" fill="#6fe0cf" /><path d={big ? 'M67 109l38-34 24 20 18-14 38 28z' : 'M50 110l28-26 18 16 14-10 28 20z'} fill="#1c7c7a" /></g>}
    {on.has('light') && <g className="pop"><path d="M150 0v22" stroke="#0b3134" strokeWidth="3" /><path d="M132 40a18 18 0 0 1 36 0z" fill="#ff9a62" /><ellipse cx="150" cy="42" rx="10" ry="4" fill="#fff4dc" /></g>}
    {on.has('sound') && <g className="pop waves"><path d="M84 3h30v7H84zM180 3h30v7h-30z" fill="#f4f7f3" />{[0, 1, 2].map(i => <path key={i} d={`M${90 - i * 6} ${18 + i * 9}q${9 + i * 6} ${8 + i * 2} ${18 + i * 12} 0M${186 - i * 6} ${18 + i * 9}q${9 + i * 6} ${8 + i * 2} ${18 + i * 12} 0`} fill="none" stroke="#ff7fa8" strokeWidth="3.500" strokeLinecap="round" />)}</g>}
    {on.has('climate') && <g className="pop"><circle cx="24" cy="112" r="15" fill="#f4f7f3" /><text x="24" y="117" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0b3134">22°</text></g>}
    {on.has('guard') && <g className="pop"><path d="M150 52l-78 148h170z" fill="#ff9a62" opacity=".22" /><path d="M136 34h28v14h-28zM164 37l10-3v14l-10-3z" fill="#f4f7f3" /><circle cx="144" cy="41" r="3" fill="#e5482d" /><rect x="110" y="140" width="9" height="20" rx="3" fill="#6fe0cf" /></g>}
    {on.has('wifi') && <g className="pop waves" transform="translate(32 22)"><circle r="4" fill="#b7f07a" />{[11, 19, 27].map(r => <path key={r} d={`M${-r * 0.7} ${r * 0.7}A${r} ${r} 0 0 0 ${r * 0.7} ${r * 0.7}`} fill="none" stroke="#b7f07a" strokeWidth="3.500" strokeLinecap="round" />)}</g>}
    <rect x="3" y="3" width={W - 6} height={H - 6} className="ring" />
  </g>
}
/** The building cut open. Rooms are buttons, and what the visitor switches on appears inside. */
export function HouseArt({ rooms, on, selected, onPick, name }: { rooms: RoomKind[]; on: Record<string, Set<Effect>>; selected: string; onPick(id: string): void; name(r: RoomKind): string }) {
  const home = rooms[0].scene === 'home'
  const top = home ? 150 : 96
  return <svg className="house" viewBox={`0 0 1010 ${top + H * 2 + 62}`} role="group">
    <circle cx="858" cy="66" r="30" fill="#ffe3c2" />{[[90, 60], [190, 30], [300, 78], [700, 34], [960, 130], [40, 170]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.500" fill="#d9efe6" />)}
    {home ? <path d={`M20 ${top}L505 24l485 126z`} fill="#c4552f" /> : <><rect x="36" y={top - 22} width="938" height="22" fill="#c4552f" /><path d={`M690 ${top - 22}v-34h110v34z`} fill="#7f3a24" /></>}
    <rect x="42" y={top} width="926" height={H * 2 + 26} fill="#f4f7f3" />
    {rooms.map((r, i) => <g key={r.id} transform={`translate(${49 + (i % 3) * (W + 6)} ${top + 8 + Math.floor(i / 3) * (H + 8)})`}><Room kind={r} on={on[r.id] ?? new Set()} label={name(r)} selected={selected === r.id} onPick={() => onPick(r.id)} /></g>)}
    <rect y={top + H * 2 + 26} width="1010" height="40" fill="#1f5a45" />
  </svg>
}
