import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { TURNS } from '../../system/layout'
import type { Piece } from '../../system/layout'
import type { Model } from './model'

/*
 * Draws a stand in metres. x runs left to right, y up, z from the back wall to the front aisle, as on the plan.
 * Each part carries lift (how far it rises in the exploded view) and order (when it appears in the build-up).
 */
type Mat = THREE.MeshStandardMaterial
interface Kit { main: Mat; accent: Mat; white: Mat; dark: Mat; wood: Mat; glass: Mat; glow: Mat; leaf: Mat; person: Mat; sign: THREE.CanvasTexture; signRatio: number }

/** Repeatable noise, so that the same design always looks the same. */
const random = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  draw(canvas.getContext('2d')!)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat) }
  return t
}
const mix = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`
const isLight = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 }
const readable = (hex: string) => (isLight(hex) ? '#15171c' : '#ffffff')

const planks = (base: string, repeat: [number, number]) => paint(512, 512, c => {
  const r = random(7)
  for (let i = 0; i < 8; i++) {
    c.fillStyle = mix(base, r() > 0.5 ? '#ffffff' : '#000000', r() * 0.14)
    c.fillRect(i * 64, 0, 64, 512)
    c.fillStyle = '#0003'; c.fillRect(i * 64, 0, 1.5, 512); c.fillRect(i * 64, r() * 512, 64, 1.5)
    c.strokeStyle = '#0000000f'
    for (let k = 0; k < 7; k++) { const x = i * 64 + r() * 60; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + 6, 170, x - 6, 340, x + 2, 512); c.stroke() }
  }
}, repeat)
const speckle = (base: string, repeat: [number, number]) => paint(256, 256, c => {
  const r = random(3)
  c.fillStyle = base; c.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 9000; i++) { c.fillStyle = r() > 0.5 ? '#ffffff14' : '#00000018'; c.fillRect(r() * 256, r() * 256, 1.6, 1.6) }
}, repeat)
const seams = (base: string, repeat: [number, number]) => paint(256, 256, c => { c.fillStyle = base; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#0004'; c.lineWidth = 3; c.strokeRect(0, 0, 256, 256); c.fillStyle = '#ffffff10'; c.fillRect(0, 0, 256, 128) }, repeat)

function loadPicture(src: string) {
  return new Promise<HTMLImageElement | null>(done => { if (!src) return done(null); const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = src })
}

function materials({ design: d, finish }: Model, logo: HTMLImageElement | null): Kit {
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...p })
  const size: [number, number] = [Math.max(1, d.width / 2000), Math.max(1, d.height / 2000)]
  const main = finish === 'timber' ? std({ map: planks('#b98a58', size), roughness: 0.6 })
    : finish === 'metal' ? std({ map: seams(mix(d.main, '#c9ced6', 0.35), size), metalness: 0.75, roughness: 0.34 })
      : finish === 'fabric' ? std({ map: speckle(d.main, [size[0] * 3, size[1] * 3]), roughness: 0.95 }) : std({ color: d.main, roughness: 0.55 })
  // The sign: logo and name side by side, light or dark to read well on what is behind it.
  const behind = finish === 'timber' ? '#b98a58' : d.main
  const text = d.brand || (logo ? '' : '•••')
  const probe = document.createElement('canvas').getContext('2d')!
  const font = '600 150px Changa, "Segoe UI", Tahoma, sans-serif'
  probe.font = font
  const tw = text ? Math.ceil(probe.measureText(text).width) : 0
  const lw = logo ? Math.min(520, Math.round((logo.width / logo.height) * 180)) : 0
  const w = Math.max(200, tw + lw + (tw && lw ? 50 : 0) + 40)
  const sign = paint(w, 240, c => {
    c.font = font; c.textBaseline = 'middle'; c.textAlign = 'left'; c.direction = 'ltr'; c.fillStyle = readable(behind)
    if (logo) { const h = Math.min(200, (lw / logo.width) * logo.height); c.drawImage(logo, 20, 120 - h / 2, lw, h) }
    if (text) c.fillText(text, 20 + (lw ? lw + 50 : 0), 128)
  })
  return {
    main, sign, signRatio: w / 240, accent: std({ color: d.accent, roughness: 0.5 }), white: std({ color: '#f2f2ef', roughness: 0.6 }), dark: std({ color: '#24272e', roughness: 0.5 }), wood: std({ map: planks('#c49a6c', [1, 1]) }),
    glass: std({ color: '#cfe3ea', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false }),
    glow: std({ color: '#ffffff', emissive: '#fff4dc', emissiveIntensity: 1.6 }), leaf: std({ color: '#3f7a4c', roughness: 0.85, flatShading: true }), person: std({ color: '#8b94a6', roughness: 0.9 }),
  }
}

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = !m.transparent; o.receiveShadow = true; return o }
/** A box standing on y, centred on x and z. */
const box = (m: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0, soft = 0) => mesh(soft ? new RoundedBoxGeometry(w, h, d, 3, Math.min(soft, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z)
const rod = (m: THREE.Material, r: number, h: number, x = 0, y = 0, z = 0, r2 = r) => mesh(new THREE.CylinderGeometry(r2, r, h, 28), m, x, y + h / 2, z)
const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...o); return g }
function signOn(k: Kit, maxW: number, maxH: number, glow = 0.35) {
  const h = Math.min(maxH, maxW / k.signRatio)
  const m = new THREE.MeshStandardMaterial({ map: k.sign, transparent: true, emissive: '#ffffff', emissiveMap: k.sign, emissiveIntensity: glow, roughness: 0.6 })
  const o = mesh(new THREE.PlaneGeometry(h * k.signRatio, h), m)
  o.castShadow = false
  return o
}

// ---------- furniture, centred on its own spot, facing the front ----------
function chair(k: Kit, tall = false) {
  const s = tall ? 0.75 : 0.45
  return tall ? group(rod(k.dark, 0.02, s), rod(k.dark, 0.18, 0.02), rod(k.accent, 0.17, 0.06, 0, s))
    : group(box(k.white, 0.44, 0.06, 0.44, 0, s, 0, 0.03), box(k.white, 0.44, 0.42, 0.05, 0, s + 0.05, -0.2, 0.02), ...[[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].map(([x, z]) => rod(k.dark, 0.014, s, x, 0, z)))
}
function around(o: () => THREE.Object3D, n: number, r: number) {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + Math.PI / 4, x = o(); x.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); x.rotation.y = a + Math.PI; return x })
}
const screenArt = (main: string, accent: string) => paint(640, 360, c => {
  const g = c.createLinearGradient(0, 0, 640, 360)
  g.addColorStop(0, mix(main, '#000000', 0.35)); g.addColorStop(1, mix(main, '#ffffff', 0.25))
  c.fillStyle = g; c.fillRect(0, 0, 640, 360)
  c.fillStyle = accent; c.beginPath(); c.arc(470, 190, 120, 0, 7); c.fill()
  c.fillStyle = '#ffffffe0'; c.fillRect(50, 120, 220, 26); c.fillRect(50, 166, 160, 14); c.fillRect(50, 192, 190, 14)
})
function product(k: Kit, n: number, s = 0.32) {
  const shapes = [() => mesh(new THREE.IcosahedronGeometry(s * 0.55, 3), k.accent, 0, s * 0.55), () => box(k.accent, s * 0.8, s * 1.2, s * 0.8, 0, 0, 0, 0.04), () => rod(k.accent, s * 0.42, s * 1.1), () => mesh(new THREE.TorusKnotGeometry(s * 0.32, s * 0.12, 80, 12), k.accent, 0, s * 0.5)]
  return shapes[n % shapes.length]()
}
function furniture(p: Piece, n: number, k: Kit, m: Model, turned: boolean): THREE.Object3D {
  const [w, d] = turned ? [p.d / 1000, p.w / 1000] : [p.w / 1000, p.d / 1000], h = p.h / 1000
  const art = () => { const t = screenArt(m.design.main, m.design.accent); return new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.3 }) }
  switch (p.shape) {
    case 'meeting': {
      const table = group(box(k.wood, w * 0.5, 0.05, d * 0.34, 0, 0.72, 0, 0.02), box(k.dark, 0.5, 0.72, 0.08))
      const seats = [-1, 1].flatMap(s => [-0.16, 0.16].map(x => { const c = chair(k); c.position.set(x * w, 0, s * d * 0.3); c.rotation.y = s > 0 ? Math.PI : 0; return c }))
      const post = (x: number, z: number) => box(k.dark, 0.06, h, 0.06, x, 0, z)
      return group(table, ...seats, post(-w / 2 + 0.03, d / 2 - 0.03), post(w / 2 - 0.03, d / 2 - 0.03), post(w * 0.18, d / 2 - 0.03), box(k.glass, w * 0.68, h - 0.12, 0.02, -w * 0.16, 0, d / 2 - 0.03),
        box(k.glass, 0.02, h - 0.12, d, -w / 2 + 0.02), box(k.glass, 0.02, h - 0.12, d, w / 2 - 0.02), box(k.main, w, 0.12, d, 0, h - 0.12), box(k.glow, w * 0.6, 0.015, 0.05, 0, h - 0.14), box(k.white, w, h - 0.12, 0.05, 0, 0, -d / 2 + 0.03))
    }
    case 'storage': return group(box(k.main, w, h, d), box(k.white, 0.8, 2.05, 0.02, 0, 0, d / 2), rod(k.dark, 0.02, 0.12, 0.3, 1, d / 2 + 0.02))
    case 'reception': {
      const s = signOn(k, w * 0.6, 0.3, 0.2)
      s.position.set(0, h * 0.55, d / 2 + 0.012)
      return group(box(k.main, w, h - 0.05, d, 0, 0, 0, 0.06), box(k.accent, w + 0.06, 0.05, d + 0.06, 0, h - 0.05, 0, 0.02), box(k.glow, w * 0.94, 0.03, 0.02, 0, 0.06, d / 2 + 0.005), s)
    }
    case 'bar': {
      const stools = Array.from({ length: Math.max(1, Math.floor(w / 0.8)) }, (_, i, a = Math.max(1, Math.floor(w / 0.8))) => { const c = chair(k, true); c.position.set(((i + 0.5) / a - 0.5) * w * 0.9, 0, d / 2 + 0.3); return c })
      return group(box(k.wood, w, h - 0.06, d * 0.7, 0, 0, 0, 0.02), box(k.white, w + 0.04, 0.06, d, 0, h - 0.06, 0, 0.02), box(k.dark, 0.42, 0.42, 0.36, -w * 0.3, h, -0.05, 0.04), rod(k.accent, 0.04, 0.1, w * 0.1, h), rod(k.accent, 0.04, 0.1, w * 0.18, h), ...stools)
    }
    case 'screen': return w > 2 ? group(box(k.dark, w, h, d * 0.6), mesh(new THREE.PlaneGeometry(w * 0.97, h * 0.94), art(), 0, h / 2, d * 0.3 + 0.01))
      : group(box(k.dark, w, w * 0.58, 0.05, 0, h - w * 0.58, 0, 0.02), mesh(new THREE.PlaneGeometry(w * 0.96, w * 0.54), art(), 0, h - w * 0.29, 0.032), box(k.dark, 0.08, h - 0.3, 0.05, 0, 0, -0.03), box(k.dark, w * 0.5, 0.03, d))
    case 'shelf': return group(box(k.wood, 0.05, h, d, -w / 2 + 0.025), box(k.wood, 0.05, h, d, w / 2 - 0.025), ...[0.15, 0.65, 1.15, 1.65, 2.1].filter(y => y < h).flatMap((y, i) => {
      const a = product(k, i, 0.2), b = product(k, i + 1, 0.2)
      a.position.x = -w * 0.22; a.position.y += y + 0.04; b.position.x = w * 0.2; b.position.y += y + 0.04
      return y > 1.9 ? [box(k.wood, w, 0.04, d, 0, y)] : [box(k.wood, w, 0.04, d, 0, y), a, b]
    }))
    case 'lightbox': return group(box(k.white, w, h, d * 0.7), mesh(new THREE.PlaneGeometry(w * 0.96, h * 0.97), art(), 0, h / 2, d * 0.35 + 0.01))
    case 'podium': { const o = product(k, n, 0.42); o.position.y += h; return group(box(n % 2 ? k.white : k.main, w, h, d, 0, 0, 0, 0.02), box(k.glow, w * 0.98, 0.02, d * 0.98, 0, 0.03), o) }
    case 'vitrine': { const base = h * 0.45; const a = product(k, n, 0.24), b = product(k, n + 2, 0.24); a.position.x = -w * 0.22; a.position.y += base; b.position.x = w * 0.22; b.position.y += base; return group(box(k.main, w, base, d), a, b, box(k.glass, w, h - base - 0.06, d, 0, base), box(k.dark, w, 0.06, d, 0, h - 0.06), box(k.glow, w * 0.9, 0.01, d * 0.5, 0, h - 0.075)) }
    case 'table': { const tall = h > 0.9; return group(rod(k.white, w * (tall ? 0.28 : 0.27), 0.04, 0, h - 0.04), rod(k.dark, 0.035, h), rod(k.dark, 0.24, 0.02), ...around(() => chair(k, tall), tall ? 3 : 4, w * 0.36)) }
    case 'lounge': { const sofa = (len: number) => group(box(k.accent, len, 0.24, 0.72, 0, 0.16, 0, 0.08), box(k.accent, len, 0.42, 0.18, 0, 0.34, -0.29, 0.08), box(k.dark, len * 0.9, 0.16, 0.5)); const a = sofa(w * 0.82), b = sofa(d * 0.5); a.position.z = -d / 2 + 0.4; b.position.set(w / 2 - 0.4, 0, d * 0.2); b.rotation.y = -Math.PI / 2; return group(a, b, rod(k.white, 0.32, 0.34, -w * 0.12, 0, d * 0.16)) }
    case 'plant': { const r = random(n + 11); return group(rod(k.white, w * 0.32, 0.42, 0, 0, 0, w * 0.4), ...Array.from({ length: 9 }, (_, i) => { const y = 0.6 + (i / 9) * (h - 0.85), s = w * (0.34 + r() * 0.16) * (i > 6 ? 0.7 : 1); const l = mesh(new THREE.IcosahedronGeometry(s, 0), k.leaf, (r() - 0.5) * w * 0.4, y, (r() - 0.5) * w * 0.4); l.rotation.set(r() * 3, r() * 3, 0); l.scale.y = 1.35; return l })) }
  }
}

// ---------- the structure, one form for each style ----------
const archShape = (w: number, h: number, t: number) => {
  const s = new THREE.Shape(), r = w / 2, rise = Math.min(r, h * 0.55), y = h - rise
  s.moveTo(-r, 0); s.lineTo(-r, y); s.absellipse(0, y, r, rise, Math.PI, 0, true); s.lineTo(r, 0); s.lineTo(r - t, 0); s.lineTo(r - t, y); s.absellipse(0, y, r - t, rise - t, 0, Math.PI, false); s.lineTo(-r + t, 0); s.closePath()
  return s
}
function structure(m: Model, k: Kit): THREE.Object3D[] {
  const { design: d, plan } = m
  const W = d.width / 1000, D = d.depth / 1000, H = d.height / 1000, { back } = plan.walls
  const out: THREE.Object3D[] = []
  const at = (o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); out.push(o); return o }
  const post = (x: number, z: number, mat = k.accent, s = 0.14, h = H) => out.push(box(mat, s, h, s, x, 0, z))
  const E = 0.12
  const brand = (maxW: number, maxH: number, x: number, y: number, z: number, turn = 0) => { const s = at(signOn(k, maxW, maxH), x, y, z); s.rotation.y = turn; return s }
  if (d.look === 'arch') {
    const bays = Math.max(1, Math.round(W / 5)), bw = W / bays
    const arch = (z: number, mat: Mat) => { for (let i = 0; i < bays; i++) at(mesh(new THREE.ExtrudeGeometry(archShape(bw, H, 0.2), { depth: 0.22, bevelEnabled: false, curveSegments: 40 }), mat), bw * (i + 0.5), 0, z) }
    arch(D - 0.23, k.main)
    if (!back) arch(0.01, k.main)
    if (D > 5 && back) arch(D * 0.5, k.accent)
    // Lit arches set into the back wall.
    if (back) for (let i = 0; i < Math.max(2, Math.round(W / 2)); i++) { const n = Math.max(2, Math.round(W / 2)); at(mesh(new THREE.ExtrudeGeometry(archShape((W / n) * 0.8, H * 0.8, 0.05), { depth: 0.03, bevelEnabled: false, curveSegments: 32 }), i % 2 ? k.accent : k.glow), (W / n) * (i + 0.5), 0, 0.1) }
  } else if (d.look === 'portal') {
    const s = 0.2
    for (const x of [E, W - E]) { post(x, D - E, k.main, s); if (!back) post(x, E, k.main, s) }
    out.push(box(k.main, W, 0.6, s, W / 2, H - 0.6, D - E), box(k.main, s, 0.6, D, E, H - 0.6, D / 2), box(k.main, s, 0.6, D, W - E, H - 0.6, D / 2))
    if (!back) out.push(box(k.main, W, 0.6, s, W / 2, H - 0.6, E))
    out.push(box(k.glow, W - 0.5, 0.04, 0.05, W / 2, H - 0.64, D - E), box(k.accent, W, 0.05, s + 0.02, W / 2, H - 0.6, D - E))
    brand(W * 0.5, 0.48, W / 2, H - 0.29, D - E + s / 2 + 0.01)
  } else if (d.look === 'slat') {
    const n = Math.max(6, Math.floor(W / 0.28))
    const slats = (count: number, g: THREE.BoxGeometry, put: (i: number) => [number, number, number]) => { const o = new THREE.InstancedMesh(g, k.wood, count); const mx = new THREE.Matrix4(); for (let i = 0; i < count; i++) o.setMatrixAt(i, mx.makeTranslation(...put(i))); o.castShadow = o.receiveShadow = true; out.push(o) }
    const x = (i: number) => 0.1 + ((W - 0.2) * i) / (n - 1)
    slats(n, new THREE.BoxGeometry(0.06, 0.16, D * (back ? 0.72 : 0.96)), i => [x(i), H - 0.08, back ? D * 0.36 : D / 2])
    if (back) slats(n, new THREE.BoxGeometry(0.06, H - 0.16, 0.08), i => [x(i), (H - 0.16) / 2, 0.14])
    for (const px of [E, W - E]) { post(px, back ? D * 0.72 : D - E, k.dark, 0.1, H - 0.16); if (!back) post(px, E, k.dark, 0.1, H - 0.16) }
    const z = back ? D * 0.72 : D - E
    out.push(box(k.main, W, 0.5, 0.1, W / 2, H - 0.5, z)); brand(W * 0.5, 0.4, W / 2, H - 0.25, z + 0.06)
  } else if (d.look === 'curve') {
    const r = Math.min(W, D) * 0.36, cx = W / 2, cz = D * 0.55
    const band = k.main.clone(); band.side = THREE.DoubleSide
    at(mesh(new THREE.CylinderGeometry(r, r, 0.6, 96, 1, true), band), cx, H - 0.3, cz)
    at(mesh(new THREE.TorusGeometry(r, 0.025, 8, 96), k.glow), cx, H - 0.61, cz).rotation.x = Math.PI / 2
    // The name bends with the ring, at the front and the back.
    const a = Math.min(1.9, (0.42 * k.signRatio) / r), t = new THREE.MeshStandardMaterial({ map: k.sign, transparent: true, emissive: '#ffffff', emissiveMap: k.sign, emissiveIntensity: 0.4 })
    for (const turn of [0, Math.PI]) at(mesh(new THREE.CylinderGeometry(r + 0.01, r + 0.01, (a * r) / k.signRatio, 48, 1, true, turn - a / 2, a), t), cx, H - 0.3, cz).castShadow = false
    for (const q of [0.5, 1.5, 2.5, 3.5]) out.push(rod(k.dark, 0.012, 1.4, cx + Math.sin((q * Math.PI) / 2) * r, H, cz + Math.cos((q * Math.PI) / 2) * r))
    if (back) for (let i = 0; i < 3; i++) { const w = W * 0.42, s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.bezierCurveTo(-w * 0.45, H * (0.5 + i * 0.12), w * 0.1, H * (0.9 - i * 0.2), w / 2, 0); s.closePath(); at(mesh(new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false, curveSegments: 40 }), [k.accent, k.white, k.main][i]), W * (0.25 + i * 0.25), 0, 0.1 + i * 0.03) }
  } else {
    // Stacked blocks in relief along the back, and a cantilevered block with the name over the front corner.
    if (back) { const r = random(5); let x = 0, i = 0; while (x < W - 0.3) { const w = Math.min(W - x, 0.7 + r() * 0.9); out.push(box([k.main, k.white, k.accent][i % 3], w, H * (0.45 + r() * 0.55), 0.06 + r() * 0.1, x + w / 2, 0, 0.14)); x += w; i++ } }
    const s = Math.min(1, H * 0.3), w = W * 0.5, x = d.flip ? W - w / 2 : w / 2
    out.push(box(k.main, w, s, Math.min(1.4, D * 0.3), x, H - s, D - Math.min(1.4, D * 0.3) / 2), box(k.glow, w * 0.9, 0.02, 0.8, x, H - s - 0.02, D - 0.6))
    brand(w * 0.8, s * 0.6, x, H - s / 2, D + 0.01)
    for (const px of [d.flip ? W - E : E, d.flip ? W - w + E : w - E]) post(px, D - E, k.dark, 0.16, H - s)
    if (!back) { out.push(box(k.accent, w, s, 1, W - x, H - s, 0.5)); for (const px of [E, W - E]) post(px, E, k.dark, 0.16, px < W / 2 === !d.flip ? H : H - s) }
  }
  if (back && !['portal', 'slat'].includes(d.look)) {
    // The name goes on the widest stretch of wall that no tall piece hides.
    let from = 0, best = [0, 0]
    for (const [a, b] of [...plan.pieces.filter(p => p.z < 700 && p.h / 1000 > H - 0.85).map(p => [p.x / 1000, (p.x + p.w) / 1000]).sort((a, b) => a[0] - b[0]), [W, W]]) { if (a - from > best[1] - best[0]) best = [from, a]; from = Math.max(from, b) }
    const [free, x] = best[1] - best[0] < 1 ? [W, W / 2] : [best[1] - best[0], (best[0] + best[1]) / 2]
    out.push(box(k.main, Math.min(free * 0.92, 0.62 * k.signRatio + 0.4), 0.62, 0.05, x, H - 0.8, 0.27)); brand(free * 0.84, 0.5, x, H - 0.49, 0.3)
  }
  return out
}

function person(k: Kit, x: number, z: number, turn: number, tall = 1) {
  const o = group(mesh(new THREE.CapsuleGeometry(0.17, 0.5, 6, 16), k.person, 0, 1.12, 0), mesh(new THREE.SphereGeometry(0.115, 20, 16), k.person, 0, 1.62, 0), rod(k.person, 0.07, 0.85, -0.085), rod(k.person, 0.07, 0.85, 0.085))
  o.position.set(x, 0, z); o.rotation.y = turn; o.scale.setScalar(tall)
  return o
}

export interface Built { scene: THREE.Scene; parts: THREE.Object3D[]; dispose(): void; exportable: THREE.Object3D }
export async function buildScene(m: Model): Promise<Built> {
  const { design: d, plan } = m
  const [logo] = await Promise.all([loadPicture(d.logo), document.fonts?.load('600 40px Changa', d.brand || 'A').catch(() => [])])
  const k = materials(m, logo)
  const W = d.width / 1000, D = d.depth / 1000, H = d.height / 1000
  const scene = new THREE.Scene(), stand = new THREE.Group()
  const parts: THREE.Object3D[] = []
  const add = (o: THREE.Object3D, lift: number) => { o.userData = { lift, y: o.position.y, order: parts.length }; parts.push(o); stand.add(o) }

  // ---------- floor, walls, structure, furniture, in the order a crew works ----------
  const rep: [number, number] = [Math.max(1, W / 2), Math.max(1, D / 2)]
  const floor = m.floor === 'wood' ? new THREE.MeshStandardMaterial({ map: planks('#a9794a', rep), roughness: 0.5 })
    : m.floor === 'gloss' ? new THREE.MeshStandardMaterial({ color: mix(d.main, '#ffffff', isLight(d.main) ? 0.2 : 0.82), roughness: 0.08, metalness: 0.15 })
      : new THREE.MeshStandardMaterial({ map: speckle(mix(d.main, '#8d929c', 0.55), rep), roughness: 1 })
  const base = 0.06
  const slab = box(floor, W, base, D, W / 2, -base, D / 2)
  add(slab, 0)
  const thick = 0.1, side = m.finish === 'timber' ? k.white : k.main
  if (plan.walls.back) add(box(k.main, W, H, thick, W / 2, 0, thick / 2), 0.9)
  // Side walls step down towards the aisle so that the inside stays in view.
  for (const [on, x] of [[plan.walls.left, thick / 2], [plan.walls.right, W - thick / 2]] as const) if (on) add(group(box(side, thick, H, D * 0.5, x, 0, D * 0.25), box(side, thick, Math.min(H, 1.1), D * 0.5, x, 0, D * 0.75), box(k.accent, thick + 0.02, 0.04, D * 0.5, x, Math.min(H, 1.1), D * 0.75)), 0.9)
  for (const o of structure(m, k)) add(o, 1.7)
  plan.pieces.forEach((p, n) => {
    const wide = TURNS.includes(p.shape)
    const turned = wide && p.d > p.w
    const o = furniture(p, n, k, m, turned)
    const x = (p.x + p.w / 2) / 1000
    o.position.set(x, 0, (p.z + p.d / 2) / 1000)
    if (turned) o.rotation.y = x < W / 2 ? Math.PI / 2 : -Math.PI / 2
    add(o, 0.35)
  })
  stand.position.y = base
  scene.add(stand)

  // ---------- the hall around it ----------
  const dark = m.light === 'drama', sky = dark ? '#171a22' : '#dfe3ea'
  scene.background = new THREE.Color(sky)
  scene.fog = new THREE.Fog(sky, 22, 60)
  const ground = mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ color: dark ? '#3a3e49' : '#b9bec8', roughness: 0.62 }), W / 2, 0, D / 2)
  ground.rotation.x = -Math.PI / 2
  scene.add(ground)
  const ghost = new THREE.MeshStandardMaterial({ color: dark ? '#2b2f3a' : '#eceff3', roughness: 1 })
  const r = random(9)
  for (let i = -2; i <= 2; i++) { const h = 2.4 + r() * 1.6, gx = W / 2 + i * 9; scene.add(box(ghost, 6 + r() * 2, h, 4, gx, 0, -5.5 - r() * 2)) }
  for (const s of [-1, 1]) scene.add(box(ghost, 5, 2.6 + r(), 6, W / 2 + s * (W / 2 + 7), 0, D / 2 - 1))
  // Visitors stand beside the stand, for scale, and leave the view of it clear.
  scene.add(person(k, -1.5, D * 0.35, Math.PI * 0.6), person(k, W + 1, D - 0.2, Math.PI * 1.4, 0.95), person(k, W + 1.6, D + 0.1, Math.PI * 1.35, 1.03))
  const desk = plan.pieces.find(p => p.shape === 'reception')
  if (desk && desk.w >= desk.d) add(person(k, (desk.x + desk.w / 2) / 1000, (desk.z - 350) / 1000, 0, 0.97), 0.35)

  // ---------- light ----------
  const warm = m.light === 'soft'
  scene.environmentIntensity = dark ? 0.22 : warm ? 0.5 : 0.62
  scene.add(new THREE.HemisphereLight(warm ? '#fff1dc' : '#ffffff', '#8a8f9c', dark ? 0.35 : 0.9))
  const sun = new THREE.DirectionalLight(warm ? '#ffe2b8' : '#ffffff', dark ? 0.7 : 2.1)
  sun.position.set(W * 0.5 - 6, H + 9, D + 7); sun.target.position.set(W / 2, 0, D / 2)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 5
  const reach = Math.max(W, D) * 0.75 + 3
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 50 })
  scene.add(sun, sun.target)
  if (dark) for (const [x, z, c] of [[0.25, 0.4, '#fff2dc'], [0.75, 0.4, '#fff2dc'], [0.5, 0.75, d.accent]] as const) {
    const s = new THREE.SpotLight(c, 90, 0, 0.6, 0.6, 1.6)
    s.position.set(W * x, H + 2.5, D * z + 2); s.target.position.set(W * x, 0.8, D * z - 0.6)
    scene.add(s, s.target)
  }
  return {
    scene, parts, exportable: stand,
    dispose() {
      sun.shadow.map?.dispose()
      scene.traverse(o => {
        const x = o as THREE.Mesh
        x.geometry?.dispose()
        if (o instanceof THREE.InstancedMesh) o.dispose()
        for (const mat of [x.material].flat().filter(Boolean) as Mat[]) { mat.map?.dispose(); mat.emissiveMap?.dispose(); mat.dispose() }
      })
      for (const mat of Object.values(k)) if (mat instanceof THREE.Material || mat instanceof THREE.Texture) mat.dispose()
    },
  }
}

/** explode: 0 to 1, lifts the layers apart. built: 0 to 1, how much of the stand is up. */
export function pose(b: Built, explode: number, built: number) {
  const last = b.parts.length
  for (const o of b.parts) {
    const { lift, y, order } = o.userData as { lift: number; y: number; order: number }
    const t = Math.min(1, Math.max(0, built * (last + 1.5) - order))
    o.visible = t > 0
    o.position.y = y + lift * explode * 1.6 + (1 - t) ** 2 * 1.2
  }
}
