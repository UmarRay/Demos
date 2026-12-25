import type { Design } from './input'
import { WALL, type Layout } from './layout'

/** The floor plan as a DXF drawing in millimetres, for the builder's CAD program. y grows towards the back, as CAD expects. */
export function planDxf(d: Design, plan: Layout) {
  const out: (string | number)[] = [0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES']
  const line = (layer: string, x1: number, z1: number, x2: number, z2: number) => out.push(0, 'LINE', 8, layer, 10, x1, 20, d.depth - z1, 30, 0, 11, x2, 21, d.depth - z2, 31, 0)
  const rect = (layer: string, x: number, z: number, w: number, h: number) => { line(layer, x, z, x + w, z); line(layer, x + w, z, x + w, z + h); line(layer, x + w, z + h, x, z + h); line(layer, x, z + h, x, z) }
  const text = (layer: string, x: number, z: number, size: number, value: string) => out.push(0, 'TEXT', 8, layer, 10, x, 20, d.depth - z, 30, 0, 40, size, 1, value)
  rect('FLOOR', 0, 0, d.width, d.depth)
  if (plan.walls.back) rect('WALLS', 0, 0, d.width, WALL)
  if (plan.walls.left) rect('WALLS', 0, 0, WALL, d.depth)
  if (plan.walls.right) rect('WALLS', d.width - WALL, 0, WALL, d.depth)
  plan.pieces.forEach((p, i) => { rect('PIECES', p.x, p.z, p.w, p.d); text('NUMBERS', p.x + p.w / 2, p.z + p.d / 2, 150, String(i + 1)) })
  text('SIZES', d.width / 2, d.depth + 400, 200, `${d.width} mm`)
  text('SIZES', -900, d.depth / 2, 200, `${d.depth} mm`)
  out.push(0, 'ENDSEC', 0, 'EOF')
  return out.join('\n') + '\n'
}
