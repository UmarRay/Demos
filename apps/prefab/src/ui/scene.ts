import {
  AmbientLight, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, EdgesGeometry, ExtrudeGeometry, Float32BufferAttribute,
  Fog, Group, HemisphereLight, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFSoftShadowMap, Path, PerspectiveCamera, Plane, Raycaster, RepeatWrapping,
  SRGBColorSpace, Scene, Shape, SphereGeometry, Vector2, Vector3, WebGLRenderer, type Material, type Object3D, type Texture,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { WALLS, type Catalog, type Item, type Opening, type Pattern, type Wall } from '../system/catalog'
import { finishOf } from '../system/engine'
import { INNER_DOOR, THICK, clamp, innerDoorAt, innerWallBox, itemBox, onWall, roofFaces, snap, wallLength, wallOutline, wallTop } from '../system/geometry'
import type { Design } from '../system/input'
import { extrasOf } from './parts'

export type Place = 'grass' | 'sand' | 'snow'
export type Angle = 'corner' | 'front' | 'back' | 'top'
export interface Look { inside: boolean; selected: string | null; bad: Set<string>; place: Place }
export interface View { show(cat: Catalog, d: Design, look: Look): void; turn(a: Angle): void; dispose(): void }
const PLACES: Record<Place, { ground: string; sky: string; far: string; leaf: string }> = {
  grass: { ground: '#8fb06a', sky: '#7fb9d8', far: '#e4f0ee', leaf: '#4f7f4a' }, sand: { ground: '#dcc190', sky: '#86bfe0', far: '#f6ead2', leaf: '#8a9a52' }, snow: { ground: '#eef3f6', sky: '#93b4cc', far: '#eaf0f4', leaf: '#3f6660' },
}
const M = (mm: number) => mm / 1000

// ---------- surfaces ----------
/** Light grey drawings that the chosen colour tints. One tile covers one square metre. */
const drawn = new Map<Pattern, Texture | null>()
function pattern(kind: Pattern) {
  const known = drawn.get(kind)
  if (known !== undefined) return known
  if (kind === 'smooth') { drawn.set(kind, null); return null }
  const c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = c.height = 256
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256)
  const line = (x: number, y: number, w: number, h: number, shade: number) => { g.fillStyle = `rgba(0,0,0,${shade})`; g.fillRect(x, y, w, h) }
  if (kind === 'ribs') for (let x = 0; x < 256; x += 64) { line(x, 0, 10, 256, 0.26); line(x + 10, 0, 6, 256, 0.1); line(x + 38, 0, 3, 256, 0.08) }
  if (kind === 'boards') for (let y = 0; y < 256; y += 51.2) { line(0, y, 256, 5, 0.34); line(0, y + 18, 256, 2, 0.07); line(0, y + 33, 256, 2, 0.05) }
  if (kind === 'tiles') for (let r = 0; r < 4; r++) { line(0, r * 64, 256, 4, 0.3); for (let k = 0; k < 4; k++) line(k * 64 + (r % 2) * 32, r * 64, 3, 64, 0.24) }
  if (kind === 'planks') for (let r = 0; r < 5; r++) { line(0, r * 51.2, 256, 3, 0.25); line((r * 97) % 256, r * 51.2, 3, 51, 0.25); line(0, r * 51.2, 256, 51, (r % 3) * 0.04) }
  const t = new CanvasTexture(c)
  t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = SRGBColorSpace; t.anisotropy = 8
  drawn.set(kind, t)
  return t
}
const surface = (hex: string, kind: Pattern = 'smooth', rough = 0.8) => { const map = pattern(kind); return new MeshStandardMaterial({ color: hex, roughness: rough, ...(map && { map, bumpMap: map, bumpScale: 1.5 }) }) }
const glass = () => new MeshStandardMaterial({ color: '#9cc7d6', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.5 })

function mesh(g: BufferGeometry, m: Material, shadow = true) { const x = new Mesh(g, m); x.castShadow = shadow; x.receiveShadow = true; return x }
/** A box by its lowest corner and size, in metres. */
function box(to: Object3D, m: Material, x: number, y: number, z: number, w: number, h: number, d: number) {
  const b = mesh(new BoxGeometry(w, h, d), m)
  b.position.set(x + w / 2, y + h / 2, z + d / 2)
  to.add(b)
  return b
}
/** A flat polygon given some thickness. up: thickness goes straight up, so neighbouring roof faces stay joined. */
function slab(points: Vector3[], thick: number, up: boolean) {
  const n = new Vector3().crossVectors(points[1].clone().sub(points[0]), points[2].clone().sub(points[1])).normalize()
  const p = n.y < 0 ? [...points].reverse() : points
  if (n.y < 0) n.negate()
  const e1 = points[1].clone().sub(points[0]).normalize(), e2 = new Vector3().crossVectors(n, e1)
  const top = p.map(v => (up ? v.clone().setY(v.y + thick) : v.clone().addScaledVector(n, thick)))
  const pos: number[] = [], uv: number[] = []
  const tri = (...vs: Vector3[]) => vs.forEach(v => { pos.push(v.x, v.y, v.z); uv.push(v.dot(e1), v.dot(e2)) })
  for (let i = 1; i < p.length - 1; i++) { tri(top[0], top[i], top[i + 1]); tri(p[0], p[i + 1], p[i]) }
  p.forEach((a, i) => { const k = (i + 1) % p.length; tri(a, p[k], top[k]); tri(a, top[k], top[i]) })
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return { geometry: g, normal: n, e1, e2 }
}

// ---------- the building ----------
function wallMesh(d: Design, wall: Wall, holes: { o: Opening; at: number }[], m: Material) {
  const len = M(wallLength(d, wall)), side = wall === 'left' || wall === 'right'
  // Side walls stop a hair short, so their ends never flicker against the front and back.
  const pts = wallOutline(d, wall).map(([u, v]) => new Vector2(side ? clamp(M(u), 0.012, len - 0.012) : M(u), M(v)))
  const shape = new Shape(pts)
  for (const { o, at } of holes) {
    const h = new Path(), x = M(at), y = Math.max(M(o.sill), 0.01), w = M(o.w), top = M(o.sill + o.h)
    if (o.look === 'round') h.absarc(x + w / 2, y + w / 2, w / 2, 0, Math.PI * 2)
    else { h.moveTo(x, y); h.lineTo(x, top); h.lineTo(x + w, top); h.lineTo(x + w, y); h.closePath() }
    shape.holes.push(h)
  }
  const x = mesh(new ExtrudeGeometry(shape, { depth: M(THICK), bevelEnabled: false }), m)
  if (side) x.rotation.y = -Math.PI / 2
  x.position.set(wall === 'left' ? M(THICK) : wall === 'right' ? M(d.length) : 0, 0, wall === 'front' ? M(d.width - THICK) : 0)
  x.userData.wall = wall
  return x
}
/** Drawn facing out of the wall: x to the right from outside, z outwards. */
function openingGroup(o: Opening, trim: string) {
  const g = new Group(), w = M(o.w), h = M(o.h), y = M(o.sill), f = 0.06, frame = surface(trim, 'smooth', 0.5), pane = glass(), leaf = surface('#5f6b70', 'smooth', 0.6), metal = surface('#d6dadb', 'smooth', 0.3)
  const bars = (x: number, y0: number, bw: number, bh: number, z = -0.07) => { box(g, frame, x, y0, z, f, bh, 0.1); box(g, frame, x + bw - f, y0, z, f, bh, 0.1); box(g, frame, x, y0 + bh - f, z, bw, f, 0.1); box(g, frame, x, y0, z, bw, f, 0.1) }
  const fill = (m: Material, x: number, y0: number, bw: number, bh: number, z = -0.04) => box(g, m, x, y0, z, bw, bh, 0.02)
  if (o.look === 'round') {
    const r = w / 2, ring = mesh(new CylinderGeometry(r + 0.05, r + 0.05, 0.12, 32, 1, true), new MeshStandardMaterial({ color: trim, side: DoubleSide })), lens = mesh(new CylinderGeometry(r, r, 0.02, 32), pane, false)
    for (const m of [ring, lens]) { m.rotation.x = Math.PI / 2; m.position.set(r, y + r, -0.02); g.add(m) }
  } else {
    bars(0, y, w, h)
    if (o.look === 'window') { fill(pane, f, y + f, w - 2 * f, h - 2 * f); if (o.w >= 900) box(g, frame, w / 2 - 0.02, y, -0.05, 0.04, h, 0.06); box(g, frame, -0.05, y - 0.04, -0.02, w + 0.1, 0.04, 0.1) }
    if (o.look === 'door') { fill(leaf, f, f, w - 2 * f, h - 2 * f); fill(pane, w * 0.32, h * 0.62, w * 0.36, h * 0.22, -0.02) }
    if (o.look === 'glassdoor') { fill(pane, f, f, w - 2 * f, h - 2 * f); box(g, frame, f, h * 0.42, -0.05, w - 2 * f, 0.07, 0.05) }
    if (o.look === 'double') { fill(leaf, f, f, w / 2 - f - 0.01, h - 2 * f); fill(leaf, w / 2 + 0.01, f, w / 2 - f - 0.01, h - 2 * f); box(g, metal, w / 2 + 0.06, h * 0.46, -0.02, 0.03, 0.18, 0.05) }
    if (o.look === 'slider') { fill(pane, f, f, w - 2 * f, h - 2 * f); bars(0, 0, w / 2 + 0.04, h, -0.02); box(g, metal, w / 2 - 0.04, h * 0.45, 0.08, 0.03, 0.22, 0.03) }
    if (o.look === 'shutter') { const s = surface('#c9ced0', 'boards', 0.5); fill(s, f, f, w - 2 * f, h - 2 * f); box(g, metal, w / 2 - 0.1, 0.25, -0.02, 0.2, 0.04, 0.05) }
    if (o.look === 'door' || o.look === 'glassdoor') box(g, metal, w - f - 0.12, h * 0.48, -0.03, 0.1, 0.03, 0.07)
  }
  return g
}
/** Furniture in its own box: its back at z = 0, facing +z. */
function furniture(i: Item) {
  const g = new Group(), w = M(i.w), d = M(i.d), h = M(i.h)
  const wood = surface('#b98f5f'), white = surface('#f2f1ec', 'smooth', 0.5), dark = surface('#4a5357'), cloth = surface('#2f7a7d'), soft = surface('#efe9dc'), steel = surface('#c3c9cb', 'smooth', 0.3)
  if (i.look === 'bed') { box(g, wood, 0, 0, 0, w, h * 0.5, d); box(g, soft, 0.04, h * 0.5, 0.05, w - 0.08, h * 0.4, d - 0.09); box(g, cloth, 0.03, h * 0.52, d * 0.36, w - 0.06, h * 0.42, d * 0.62); box(g, wood, 0, 0, 0, w, h * 1.9, 0.05); for (const x of w > 1.2 ? [0.12, w / 2 + 0.06] : [0.12]) box(g, white, x, h * 0.9, 0.12, (w > 1.2 ? w / 2 : w) - 0.2, 0.1, 0.35) }
  if (i.look === 'bunk') for (const y of [0.25, h - 0.35]) { box(g, wood, 0, y, 0, w, 0.12, d); box(g, soft, 0.04, y + 0.12, 0.04, w - 0.08, 0.13, d - 0.08); box(g, cloth, 0.03, y + 0.14, d * 0.4, w - 0.06, 0.14, d * 0.57) }
  if (i.look === 'bunk') for (const x of [0, w - 0.06]) for (const z of [0, d - 0.06]) box(g, wood, x, 0, z, 0.06, h, 0.06)
  if (i.look === 'sofa') { box(g, cloth, 0, 0.08, 0, w, h * 0.42, d); box(g, cloth, 0, 0.08, 0, w, h - 0.08, d * 0.26); for (const x of [0, w - 0.16]) box(g, cloth, x, 0.08, 0, 0.16, h * 0.65, d); box(g, soft, 0.24, h * 0.5, d * 0.28, 0.4, 0.35, 0.12) }
  if (i.look === 'table') { box(g, wood, w * 0.08, h - 0.05, d * 0.18, w * 0.84, 0.05, d * 0.64); box(g, dark, w / 2 - 0.04, 0, d / 2 - 0.04, 0.08, h - 0.05, 0.08); for (const x of [w * 0.12, w * 0.62]) for (const z of [0, d - 0.2]) box(g, cloth, x, 0, z, w * 0.26, 0.45, 0.2) }
  if (i.look === 'desk') { box(g, wood, 0, h - 0.04, 0, w, 0.04, d); for (const x of [0, w - 0.05]) box(g, dark, x, 0, 0.03, 0.05, h - 0.04, d - 0.06); box(g, dark, w / 2 - 0.27, h + 0.06, 0.12, 0.54, 0.32, 0.03); box(g, dark, w / 2 - 0.03, h, 0.12, 0.06, 0.08, 0.05) }
  if (i.look === 'kitchen') { box(g, white, 0, 0, 0, w, 0.86, d); box(g, wood, 0, 0.86, 0, w, 0.04, d); box(g, steel, w * 0.12, 0.89, d * 0.25, w * 0.24, 0.02, d * 0.5); box(g, dark, w * 0.6, 0.9, d * 0.18, w * 0.26, 0.015, d * 0.62); box(g, white, 0, 1.45, 0, w, h - 1.45, d * 0.55); for (let x = 0.6; x < w - 0.1; x += 0.6) { box(g, dark, x, 0.05, d, 0.01, 0.78, 0.004) } }
  if (i.look === 'bath') { const s = Math.min(0.9, w * 0.55); box(g, white, 0, 0, 0, s, 0.1, Math.min(0.9, d)); const pane = glass(); box(g, pane, s, 0.1, 0, 0.02, h - 0.15, Math.min(0.9, d)); box(g, steel, 0.06, h - 0.2, s / 2, 0.25, 0.03, 0.03); box(g, white, s + 0.08, 0, 0, Math.min(0.38, w - s - 0.1), 0.4, 0.55); box(g, white, s + 0.08, 0.4, 0, Math.min(0.38, w - s - 0.1), 0.4, 0.16); if (d > 1) box(g, white, w - 0.5, 0.75, d - 0.42, 0.5, 0.14, 0.42) }
  if (i.look === 'closet') { box(g, wood, 0, 0, 0, w, h, d); box(g, dark, w / 2 - 0.005, 0.05, d, 0.01, h - 0.1, 0.004); for (const x of [w / 2 - 0.08, w / 2 + 0.06]) box(g, steel, x, h * 0.48, d, 0.02, 0.18, 0.03) }
  return g
}


function build(cat: Catalog, d: Design, look: Look) {
  const all = new Group(), body = new Group()
  const model = cat.models.find(m => m.id === d.modelId), extras = extrasOf(cat, d)
  const paint = (part: 'wall' | 'roof' | 'floor' | 'trim', other: string) => { const f = finishOf(cat, d, part); return { hex: f?.colors.find(c => c.id === d.finishes[part].color)?.hex ?? other, kind: f?.pattern ?? ('smooth' as Pattern) } }
  const wallPaint = paint('wall', '#eeeeee'), roofPaint = paint('roof', '#7d858a'), floorPaint = paint('floor', '#c9a677'), trimHex = paint('trim', '#ffffff').hex
  const L = M(d.length), W = M(d.width), H = M(d.height), lift = model?.wheels ? 0.62 : extras.has('slab') ? 0.16 : 0.32
  const wallMat = surface(wallPaint.hex, wallPaint.kind), roofMat = surface(roofPaint.hex, roofPaint.kind), trim = surface(trimHex, 'smooth', 0.5), dark = surface('#3a4246'), concrete = surface('#b9bab5')
  roofMat.side = DoubleSide
  body.position.set(-L / 2, lift, -W / 2)
  all.add(body)

  const placed = d.openings.flatMap(o => { const type = cat.openings.find(x => x.id === o.openingId); return type ? [{ ...o, type }] : [] })
  for (const wall of WALLS) body.add(wallMesh(d, wall, placed.filter(o => o.wall === wall && o.type.sill + o.type.h < wallTop(d, wall) && o.at > 0 && o.at + o.type.w < wallLength(d, wall)).map(o => ({ o: o.type, at: o.at })), wallMat))
  for (const o of placed) {
    const g = openingGroup(o.type, trimHex), w = M(o.type.w), [x, , z] = onWall(d, o.wall, o.at + (o.wall === 'back' || o.wall === 'right' ? o.type.w : 0), 0)
    g.position.set(M(x), 0, M(z)); g.rotation.y = { front: 0, back: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 }[o.wall]
    const grab = box(g, new MeshBasicMaterial({ visible: false }), 0, M(o.type.sill), -0.12, w, M(o.type.h), 0.3)
    grab.castShadow = false; grab.userData.opening = o.id
    const mark = look.bad.has(o.id) ? '#e0312b' : look.selected === o.id ? '#c4e538' : null
    if (mark) { const line = new LineSegments(new EdgesGeometry(new BoxGeometry(w + 0.12, M(o.type.h) + 0.12, 0.2)), new LineBasicMaterial({ color: mark, depthTest: false })); line.position.set(w / 2, M(o.type.sill + o.type.h / 2), 0.02); line.renderOrder = 5; g.add(line) }
    body.add(g)
  }
  // Corner trims hide the wall joints; a rounded body has none.
  if (d.roof !== 'round') for (const x of [0, L]) for (const z of [0, W]) box(body, trim, x - 0.06, 0, z - 0.06, 0.12, d.roof === 'mono' && z ? M(wallTop(d, 'front')) : H, 0.12)
  box(body, surface(floorPaint.hex, 'smooth'), 0, -0.14, 0, L, 0.14, W)
  const floor = new Mesh(new BufferGeometry(), surface(floorPaint.hex, floorPaint.kind))
  floor.geometry = slab([new Vector3(0.02, 0, W - 0.02), new Vector3(L - 0.02, 0, W - 0.02), new Vector3(L - 0.02, 0, 0.02), new Vector3(0.02, 0, 0.02)], 0.012, true).geometry
  floor.receiveShadow = true
  body.add(floor)

  const faces = roofFaces(d).map(f => slab(f.map(([x, y, z]) => new Vector3(M(x), M(y), M(z))), d.roof === 'round' ? 0.025 : 0.09, d.roof !== 'round'))
  if (!look.inside) {
    for (const f of faces) body.add(mesh(f.geometry, roofMat))
    if (extras.has('solar')) {
      const best = roofFaces(d).map((f, n) => ({ f, s: faces[n] })).filter(x => x.s.normal.z >= -0.01).sort((a, b) => b.s.normal.y * area(b.f) - a.s.normal.y * area(a.f))[0]
      const mid = best.f.reduce((v, p) => v.add(new Vector3(M(p[0]), M(p[1]), M(p[2]))), new Vector3()).divideScalar(best.f.length), count = L > 5.5 ? 3 : 2, panel = surface('#1c3350', 'tiles', 0.25)
      const turn = new Matrix4().makeBasis(best.s.e1, best.s.normal, best.s.e1.clone().cross(best.s.normal))
      for (let k = 0; k < count; k++) { const p = mesh(new BoxGeometry(1, 0.05, Math.min(1.5, W * 0.34)), panel); p.quaternion.setFromRotationMatrix(turn); p.position.copy(mid).addScaledVector(best.s.e1, (k - (count - 1) / 2) * 1.12).addScaledVector(best.s.normal, 0.18); body.add(p) }
    }
  }
  const inner = surface('#e9e6de')
  for (const w of d.walls) {
    const b = innerWallBox(w), h = H - 0.02, from = M(w.dir === 'across' ? b.z : b.x), side = M(w.dir === 'across' ? b.x : b.z)
    const part = (a: number, len: number, y: number, ph: number) => { const p = w.dir === 'across' ? box(body, inner, side, y, from + a, M(THICK), ph, len) : box(body, inner, from + a, y, side, len, ph, M(THICK)); p.userData.part = w.id }
    const len = M(w.to - w.from), a = M(innerDoorAt(w)), dw = M(INNER_DOOR)
    if (w.door && a > 0) { part(0, a, 0, h); part(a + dw, len - a - dw, 0, h); part(a, dw, 2.05, Math.max(h - 2.05, 0.05)) } else part(0, len, 0, h)
  }
  for (const i of d.items) {
    const type = cat.items.find(x => x.id === i.itemId)
    if (!type) continue
    const b = itemBox(type, i), g = furniture(type), holder = new Group()
    g.position.set(-M(type.w) / 2, 0, -M(type.d) / 2)
    holder.add(g)
    holder.rotation.y = (-i.turn * Math.PI) / 180
    holder.position.set(M(b.x + b.w / 2), 0.012, M(b.z + b.d / 2))
    holder.traverse(o => { o.userData.part = i.id })
    const mark = look.bad.has(i.id) ? '#e0312b' : look.selected === i.id ? '#c4e538' : null
    if (mark) { const line = new LineSegments(new EdgesGeometry(new BoxGeometry(M(type.w) + 0.04, M(type.h), M(type.d) + 0.04)), new LineBasicMaterial({ color: mark, depthTest: false })); line.position.y = M(type.h) / 2; line.renderOrder = 5; holder.add(line) }
    body.add(holder)
  }

  // ---------- what stands around it ----------
  const ground = new Group()
  ground.position.set(-L / 2, 0, -W / 2)
  all.add(ground)
  if (model?.wheels) {
    for (const z of [W * 0.25, W * 0.72]) box(ground, dark, 0, lift - 0.26, z, L, 0.12, 0.08)
    const wheel = (x: number, z: number) => { const t = mesh(new CylinderGeometry(0.33, 0.33, 0.2, 24), dark), hub = mesh(new CylinderGeometry(0.17, 0.17, 0.22, 16), surface('#d6dadb', 'smooth', 0.3)); for (const c of [t, hub]) { c.rotation.x = Math.PI / 2; c.position.set(x, 0.33, z); ground.add(c) } }
    for (const x of d.length >= 6000 ? [L * 0.56 - 0.4, L * 0.56 + 0.4] : [L * 0.56]) for (const z of [0.12, W - 0.12]) wheel(x, z)
    for (const s of [-1, 1]) { const bar = mesh(new BoxGeometry(1.45, 0.08, 0.08), dark); bar.position.set(-0.62, lift - 0.2, W / 2 + s * 0.3); bar.rotation.y = s * 0.42; ground.add(bar) }
    box(ground, dark, -1.4, 0, W / 2 - 0.04, 0.08, lift - 0.1, 0.08)
    for (const x of [0.3, L - 0.4]) for (const z of [0.2, W - 0.3]) box(ground, surface('#8d9599'), x, 0, z, 0.08, lift - 0.2, 0.08)
  } else if (extras.has('slab')) box(ground, concrete, -0.4, 0, -0.4, L + 0.8, 0.05, W + 0.8)
  else for (let x = 0; x <= Math.ceil(L / 2.5); x++) for (const z of W > 5 ? [0.1, W / 2 - 0.15, W - 0.4] : [0.1, W - 0.4]) box(ground, concrete, 0.1 + ((L - 0.5) * x) / Math.ceil(L / 2.5), 0, z, 0.3, lift - 0.14, 0.3)
  const porch = extras.has('porch')
  if (porch) {
    const wood = surface('#a9804f', 'planks'), deep = 1.9
    box(ground, wood, 0, lift - 0.16, W, L, 0.12, deep)
    for (let x = 0; x <= Math.max(2, Math.round(L / 3)); x++) box(ground, trim, ((L - 0.1) * x) / Math.max(2, Math.round(L / 3)), 0, W + deep - 0.12, 0.1, lift + 2.1, 0.1)
    if (!look.inside) ground.add(mesh(slab([new Vector3(-0.15, lift + 2.1, W + deep + 0.15), new Vector3(L + 0.15, lift + 2.1, W + deep + 0.15), new Vector3(L + 0.15, lift + Math.min(H, 2.4), W + 0.05), new Vector3(-0.15, lift + Math.min(H, 2.4), W + 0.05)], 0.07, true).geometry, roofMat))
    box(ground, wood, L / 2 - 0.6, 0, W + deep, 1.2, lift * 0.5, 0.35)
  }
  for (const o of placed.filter(o => ['door', 'glassdoor', 'double', 'slider'].includes(o.type.look) && !(porch && o.wall === 'front'))) {
    const w = M(o.type.w) + 0.2, a = M(o.at) - 0.1, step = surface('#8d9599')
    for (const [n, out] of [[1, 0.32], [2, 0.64]] as const) {
      const h = lift * (n === 1 ? 0.62 : 0.3), run = 0.32
      if (o.wall === 'front') box(ground, step, a, 0, W + out - run + 0.02, w, h, run)
      if (o.wall === 'back') box(ground, step, a, 0, -out - 0.02, w, h, run)
      if (o.wall === 'left') box(ground, step, -out - 0.02, 0, a, run, h, w)
      if (o.wall === 'right') box(ground, step, L + out - run + 0.02, 0, a, run, h, w)
    }
  }
  if (extras.has('awning') && !look.inside) {
    const aw = Math.min(L - 0.6, 3.4), x = (L - aw) / 2, y = lift + H - 0.12, n = 8
    for (let k = 0; k < n; k++) ground.add(mesh(slab([[0, 2.1, -0.45], [1, 2.1, -0.45], [1, 0, 0], [0, 0, 0]].map(([u, z, dy]) => new Vector3(x + ((k + u) * aw) / n, y + dy, W + 0.03 + z)), 0.02, true).geometry, surface(k % 2 ? '#fbfaf5' : trimHex === '#f7f8f6' ? '#2f7a7d' : trimHex)))
    for (const px of [x + 0.05, x + aw - 0.09]) box(ground, surface('#d6dadb'), px, 0, W + 2.05, 0.04, y - 0.45, 0.04)
  }
  if (extras.has('ac')) { box(ground, surface('#eceeed'), L + 0.12, 0.08, 0.35, 0.34, 0.62, 0.85); const fan = mesh(new CylinderGeometry(0.23, 0.23, 0.02, 24), dark); fan.rotation.z = Math.PI / 2; fan.position.set(L + 0.47, 0.39, 0.72); ground.add(fan) }
  return all
}
const area = (f: [number, number, number][]) => { const a = new Vector3(...f[1]).sub(new Vector3(...f[0])), b = new Vector3(...f[2]).sub(new Vector3(...f[1])); return a.cross(b).length() }

function free(o: Object3D) {
  o.traverse(x => {
    const m = x as Mesh
    m.geometry?.dispose()
    // Pattern textures are shared and stay.
    if (m.material) for (const k of [m.material].flat()) k.dispose()
  })
}

// ---------- the view ----------
export function createView(host: HTMLElement, on: { select(id: string | null): void; drag(id: string, wall: Wall, at: number, done: boolean): void }): View {
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: false })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFSoftShadowMap
  host.append(renderer.domElement)
  const el = renderer.domElement, scene = new Scene(), camera = new PerspectiveCamera(38, 1, 0.1, 300), controls = new OrbitControls(camera, el)
  controls.maxPolarAngle = Math.PI / 2 - 0.03; controls.minDistance = 3; controls.maxDistance = 60; controls.enablePan = false
  // A finger moving up or down still scrolls the page; sideways turns the building.
  el.style.touchAction = 'pan-y'
  scene.add(new HemisphereLight('#eaf4ff', '#b7a78a', 1.6), new AmbientLight('#ffffff', 0.5))
  const sun = new DirectionalLight('#fff3dc', 2.6)
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03
  scene.add(sun, sun.target)
  const land = mesh(new CircleGeometry(120, 48), new MeshStandardMaterial({ roughness: 1 }), false)
  land.rotation.x = -Math.PI / 2
  const sky = new Mesh(new SphereGeometry(140, 24, 12), new MeshBasicMaterial({ side: BackSide, vertexColors: true, fog: false }))
  scene.add(land, sky)
  const trees = new Group()
  for (let n = 0; n < 16; n++) {
    const a = Math.PI * (0.95 + (n / 15) * 1.1), r = 24 + ((n * 7) % 11) * 1.6, s = 0.8 + ((n * 5) % 7) / 9, t = new Group()
    const trunk = mesh(new CylinderGeometry(0.12, 0.16, 1, 6), surface('#6b5138'), false), low = mesh(new ConeGeometry(1.3, 2.4, 8), new MeshStandardMaterial({ flatShading: true }), false), high = mesh(new ConeGeometry(0.95, 1.9, 8), low.material as Material, false)
    trunk.position.y = 0.5; low.position.y = 2; high.position.y = 3.2
    t.add(trunk, low, high); t.scale.setScalar(s); t.position.set(Math.cos(a) * r, 0, Math.sin(a) * r)
    t.userData.leaf = low.material
    trees.add(t)
  }
  scene.add(trees)

  let model: Group | null = null, cur: { cat: Catalog; d: Design } | null = null, inside = false, place: Place | null = null, asked = 0, gone = false
  const draw = () => { if (!asked && !gone) asked = requestAnimationFrame(() => { asked = 0; if (!gone) renderer.render(scene, camera) }) }
  controls.addEventListener('change', draw)
  const setPlace = (p: Place) => {
    if (p === place) return
    place = p
    const c = PLACES[p], far = new Color(c.far), top = new Color(c.sky), pos = sky.geometry.getAttribute('position'), colors: number[] = []
    for (let i = 0; i < pos.count; i++) { const k = Math.min(1, Math.max(0, pos.getY(i) / 70)), m = far.clone().lerp(top, Math.sqrt(k)); colors.push(m.r, m.g, m.b) }
    sky.geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
    ;(land.material as MeshStandardMaterial).color.set(c.ground)
    scene.fog = new Fog(c.far, 40, 115)
    for (const t of trees.children) (t.userData.leaf as MeshStandardMaterial).color.set(c.leaf)
  }
  const reach = (d: Design) => { const w = host.clientWidth / Math.max(host.clientHeight, 1); return (Math.hypot(M(d.length), M(d.width)) * 0.62 + M(d.height) * 0.7) / Math.tan((38 * Math.PI) / 360) / Math.min(1.25, Math.max(0.62, w)) }
  const turn = (a: Angle) => {
    if (!cur) return
    const r = reach(cur.d), at = { corner: [0.62, 0.36], front: [0, 0.16], back: [Math.PI - 0.5, 0.34], top: [0.18, 1.02] }[a]
    controls.target.set(0, a === 'top' ? 0.6 : M(cur.d.height) * 0.55, 0)
    camera.position.set(Math.sin(at[0]) * Math.cos(at[1]) * r, controls.target.y + Math.sin(at[1]) * r, Math.cos(at[0]) * Math.cos(at[1]) * r)
    controls.update(); draw()
  }
  const size = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); draw() }
  const watch = new ResizeObserver(size)
  watch.observe(host)

  // ---------- picking and dragging ----------
  const ray = new Raycaster(), aim = (e: PointerEvent) => { const b = el.getBoundingClientRect(); ray.setFromCamera(new Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera) }
  const first = () => (model ? ray.intersectObject(model, true).find(h => !(h.object instanceof LineSegments)) : undefined)
  let held: { id: string; grip: number; wall: Wall; moved: boolean; last: [Wall, number] } | null = null, down: [number, number] | null = null
  /** Position along a wall under the pointer: on the walls that face the camera, or on the held wall's own plane beyond its ends. */
  const along = (wall: Wall | null) => {
    const { d } = cur!, off = new Vector3(M(d.length) / 2, 0, M(d.width) / 2)
    if (!wall) {
      const seen = ray.intersectObjects(model!.children[0].children.filter(c => c.userData.wall), false)[0]
      if (!seen) return null
      const p = seen.point.clone().add(off), w = seen.object.userData.wall as Wall
      return { wall: w, u: (w === 'front' || w === 'back' ? p.x : p.z) * 1000 }
    }
    const side = wall === 'left' || wall === 'right', plane = new Plane().setFromNormalAndCoplanarPoint(new Vector3(side ? 1 : 0, 0, side ? 0 : 1), new Vector3(...onWall(d, wall, 0, 0).map(M)).sub(off)), p = ray.ray.intersectPlane(plane, new Vector3())
    return p && { wall, u: (side ? p.add(off).z : p.add(off).x) * 1000 }
  }
  // Capture phase: a grabbed window must not turn the camera as well.
  const press = (e: PointerEvent) => {
    if (!cur || e.button) return
    aim(e); down = [e.clientX, e.clientY]
    const h = first(), id = h?.object.userData.opening as string | undefined
    if (!id) return
    const o = cur.d.openings.find(x => x.id === id)!, spot = along(o.wall)
    if (!spot) return
    e.stopImmediatePropagation(); e.preventDefault()
    el.setPointerCapture(e.pointerId)
    held = { id, grip: spot.u - o.at, wall: o.wall, moved: false, last: [o.wall, o.at] }
    on.select(id)
  }
  const move = (e: PointerEvent) => {
    if (!cur) return
    aim(e)
    if (!held) { if (e.pointerType === 'mouse' && !e.buttons) el.style.cursor = first()?.object.userData.opening ? 'grab' : ''; return }
    e.stopImmediatePropagation()
    if (!held.moved && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 4) return
    const type = cur.cat.openings.find(x => x.id === cur!.d.openings.find(o => o.id === held!.id)?.openingId)
    const spot = along(null) ?? along(held.wall)
    if (!spot || !type) return
    if (spot.wall !== held.wall) { held.wall = spot.wall; held.grip = type.w / 2 }
    const at = clamp(snap(spot.u - held.grip), 0, wallLength(cur.d, spot.wall) - type.w)
    held.moved = true
    if (held.last[0] !== spot.wall || held.last[1] !== at) { held.last = [spot.wall, at]; on.drag(held.id, spot.wall, at, false) }
  }
  const lift = (e: PointerEvent) => {
    if (held) { e.stopImmediatePropagation(); if (held.moved) on.drag(held.id, ...held.last, true); held = null }
    else if (down && e.type === 'pointerup' && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) { aim(e); on.select((first()?.object.userData.part as string) ?? null) }
    down = null
  }
  /** Stops the page from scrolling under a finger that holds a window. */
  const still = (e: TouchEvent) => { if (held) e.preventDefault() }
  el.addEventListener('pointerdown', press, true); el.addEventListener('pointermove', move, true); el.addEventListener('pointerup', lift, true); el.addEventListener('pointercancel', lift, true)
  el.addEventListener('touchstart', still, { passive: false }); el.addEventListener('touchmove', still, { passive: false })

  return {
    show(cat, d, look) {
      const before = cur?.d
      if (model) { scene.remove(model); free(model) }
      cur = { cat, d }
      setPlace(look.place)
      model = build(cat, d, look)
      scene.add(model)
      const r = Math.max(M(d.length), M(d.width)) * 0.75 + 3
      sun.position.set(r * 0.7, r * 1.35, r * 0.95)
      Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.5, far: r * 4 })
      sun.shadow.camera.updateProjectionMatrix()
      if (!before) { size(); turn(look.inside ? 'top' : 'corner') } else if (inside !== look.inside) turn(look.inside ? 'top' : 'corner')
      else if (before.length !== d.length || before.width !== d.width || before.modelId !== d.modelId) { const k = reach(d) / reach(before); camera.position.sub(controls.target).multiplyScalar(k).add(controls.target); controls.update() }
      inside = look.inside
      draw()
    },
    turn,
    dispose() { gone = true; cancelAnimationFrame(asked); watch.disconnect(); controls.dispose(); free(scene); renderer.dispose(); renderer.forceContextLoss(); el.remove() },
  }
}
