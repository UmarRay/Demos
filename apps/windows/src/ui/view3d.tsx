import { useEffect, useRef } from 'react'
import { AmbientLight, BoxGeometry, Color, DirectionalLight, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer, type Material } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Catalog } from '../system/catalog'
import type { UnitInput } from '../system/input'
import { boxOf, isDoor, layOut, type Rect, type Sash } from '../system/layout'

/** Millimetres become metres. Inside the room is +z, the street is -z. */
export default function View3D({ input, cat, open }: { input: UnitInput; cat: Catalog; open: number }) {
  const host = useRef<HTMLDivElement>(null)
  const stage = useRef<{ scene: Scene; camera: PerspectiveCamera; draw(): void; frame(w: number, h: number): void; unit: Group; swing: ((k: number) => void)[] } | null>(null)
  const last = useRef(open); last.current = open

  useEffect(() => {
    const el = host.current!
    let renderer: WebGLRenderer
    try { renderer = new WebGLRenderer({ antialias: true }) } catch { el.dataset.off = 'true'; return }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true
    el.append(renderer.domElement)
    const scene = new Scene(); scene.background = new Color('#cfe2e6')
    const sun = new DirectionalLight('#fff4e0', 2.6); sun.position.set(-3, 5, -6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024)
    const room = new DirectionalLight('#ffffff', 1.5); room.position.set(3, 4, 7)
    scene.add(new AmbientLight('#ffffff', 1.4), sun, room)
    const camera = new PerspectiveCamera(38, 1, .05, 60)
    const orbit = new OrbitControls(camera, renderer.domElement)
    orbit.enablePan = orbit.enableZoom = false; renderer.domElement.style.touchAction = 'pan-y'; orbit.minPolarAngle = .5; orbit.maxPolarAngle = Math.PI / 2 + .1
    const draw = () => renderer.render(scene, camera)
    orbit.addEventListener('change', draw)
    let size = 0
    const frame = (w: number, h: number) => {
      if (Math.abs(w + h - size) < .001) return
      size = w + h
      const far = Math.max(h / 2 / Math.tan(.33), w / 2 / Math.tan(.33) / Math.max(camera.aspect, .6)) + 1
     
      camera.position.set(-far * .42, h * .25, far * .95); orbit.update()
    }
    const fit = new ResizeObserver(() => { const { clientWidth: w, clientHeight: h } = el; if (!w || !h) return; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); draw() })
    fit.observe(el)
    const unit = new Group(); scene.add(unit)
    stage.current = { scene, camera, draw, frame, unit, swing: [] }
    return () => { fit.disconnect(); orbit.dispose(); clear(unit); renderer.dispose(); renderer.domElement.remove(); stage.current = null }
  }, [])

  useEffect(() => {
    const st = stage.current, s = cat.systems.find(x => x.id === input.systemId)
    if (!st || !s) return
    clear(st.unit); st.swing = []
    const lay = layOut(s, input, boxOf(cat, input)), W = input.width, H = input.height, depth = s.depth / 1000
    const X = (mm: number) => (mm - W / 2) / 1000, Y = (mm: number) => (H / 2 - mm) / 1000
    const hex = (id: string) => cat.colors.find(c => c.id === id)?.hex ?? '#f7f8f6'
    const paint = (h: string) => new MeshStandardMaterial({ color: h, roughness: s.material === 'alu' ? .42 : .55, metalness: s.material === 'alu' ? .25 : 0 })
    const inn = paint(hex(input.colorIn)), out = paint(hex(input.colorOut)), metal = new MeshStandardMaterial({ color: '#aab2b5', metalness: .7, roughness: .3 })
    const skin: Material[] = [inn, inn, inn, inn, inn, out]
    const slab = (to: Group, r: Rect, z: number, d: number, m: Material | Material[], ox = 0, oy = 0) => {
      const b = new Mesh(new BoxGeometry(r.w / 1000, r.h / 1000, d), m)
      b.position.set(X(r.x + r.w / 2) - ox, Y(r.y + r.h / 2) - oy, z); b.castShadow = b.receiveShadow = true; to.add(b); return b
    }
    const ring = (to: Group, o: Rect, f: { l: number; r: number; t: number; b: number }, z: number, d: number, ox = 0, oy = 0) => {
      slab(to, { ...o, h: f.t }, z, d, skin, ox, oy); slab(to, { ...o, y: o.y + o.h - f.b, h: f.b }, z, d, skin, ox, oy)
      const h = Math.max(1, o.h - f.t - f.b); slab(to, { x: o.x, y: o.y + f.t, w: f.l, h }, z, d, skin, ox, oy); slab(to, { x: o.x + o.w - f.r, y: o.y + f.t, w: f.r, h }, z, d, skin, ox, oy)
    }
    const pane = (to: Group, r: Rect, gid: string, z: number, ox = 0, oy = 0) => {
      const g = cat.glass.find(x => x.id === gid)
      if (g?.kind === 'panel') { slab(to, r, z, g.mm / 1000, skin, ox, oy); return }
      const m = slab(to, r, z, (g?.mm ?? 24) / 1000, new MeshPhysicalMaterial({ color: g?.hex ?? '#bcdde6', transparent: true, opacity: g?.build.endsWith('M') ? .8 : .28, roughness: .05, metalness: 0, clearcoat: 1 }), ox, oy)
      m.castShadow = false
    }
    // The wall it sits in, standing on a floor inside and a lawn outside.
    const wall = new MeshStandardMaterial({ color: '#ece8df', roughness: .95 }), thick = Math.max(.24, depth + .1), rim = 900, sill = lay.threshold ? 0 : 700
    const walls = [{ x: -rim, y: -rim * .6, w: W + 2 * rim, h: rim * .6 }, { x: -rim, y: 0, w: rim, h: H + sill }, { x: W, y: 0, w: rim, h: H + sill }]
    if (sill) walls.push({ x: 0, y: H, w: W, h: sill })
    for (const r of walls) slab(st.unit, r, 0, thick, wall)
    const ground = (color: string, z: number, y: number) => { const g = new Mesh(new PlaneGeometry(80, 40), new MeshStandardMaterial({ color, roughness: .9 })); g.rotation.x = -Math.PI / 2; g.position.set(0, y, z); g.receiveShadow = true; st.unit.add(g) }
    ground('#b99b78', 20, Y(H + sill)); ground('#9db78f', -20, Y(H + sill) - .02)
    if (lay.box) slab(st.unit, { x: 0, y: 0, w: W, h: lay.box }, 0, depth + .08, skin)
    ring(st.unit, lay.frame, { l: lay.face, r: lay.face, t: lay.face, b: lay.bottomFace }, 0, depth)
    for (const b of lay.bars) slab(st.unit, b.rect, 0, depth * .98, skin)
    const lift = .014
    for (const f of lay.fields) {
      if (!f.sashes.length) { pane(st.unit, f.day, f.leaf.glassId, 0); continue }
      for (const x of f.sashes) {
        const g = new Group(), dir = input.swing === 'in' ? 1 : -1, slide = x.hinge === 'none'
        const px = x.hinge === 'left' ? X(x.rect.x) : x.hinge === 'right' ? X(x.rect.x + x.rect.w) : X(x.rect.x + x.rect.w / 2)
        const py = x.hinge === 'bottom' ? Y(x.rect.y + x.rect.h) : Y(x.rect.y + x.rect.h / 2)
        const sd = slide ? depth / 3.4 : depth, z = slide ? (x.track - .5 * (Math.max(...f.sashes.map(q => q.track)))) * sd * 1.05 : lift * dir
        const pz = slide ? 0 : (depth / 2) * dir
        g.position.set(px, py, pz); st.unit.add(g)
        ring(g, x.rect, { l: x.face, r: x.face, t: x.face, b: x.face }, z - pz, sd, px, py)
        pane(g, { x: x.rect.x + x.face, y: x.rect.y + x.face, w: Math.max(1, x.rect.w - 2 * x.face), h: Math.max(1, x.rect.h - 2 * x.face) }, f.leaf.glassId, z - pz, px, py)
        if (x.handle) handle(g, x, isDoor(f.leaf.open), z - pz + sd / 2 + .018, px, py)
        st.swing.push(k => {
          if (slide) g.position.x = px + (x.move * k * x.rect.w * .82) / 1000
          else if (x.hinge === 'bottom') g.rotation.x = k * .42 * dir
          else g.rotation.y = k * 1.45 * dir * (x.hinge === 'left' ? -1 : 1)
        })
      }
    }
    function handle(g: Group, x: Sash, door: boolean, z: number, ox: number, oy: number) {
      const side = x.move ? (x.move > 0 ? x.rect.x + x.face / 2 : x.rect.x + x.rect.w - x.face / 2) : x.hinge === 'left' ? x.rect.x + x.rect.w - x.face / 2 : x.hinge === 'right' ? x.rect.x + x.face / 2 : x.rect.x + x.rect.w / 2
      const y = x.hinge === 'bottom' ? x.rect.y + x.face / 2 : door ? x.rect.y + x.rect.h - 1000 : x.rect.y + x.rect.h / 2
      slab(g, x.hinge === 'bottom' ? { x: side - 65, y: y - 10, w: 130, h: 20 } : { x: side - 10, y: y - 10, w: 20, h: x.move ? 260 : 130 }, z, .02, metal, ox, oy)
    }
    st.frame((W + 700) / 1000, (H + 500) / 1000)
    for (const f of st.swing) f(last.current)
    st.draw()
  }, [input, cat])
  useEffect(() => { const st = stage.current; if (st) { for (const f of st.swing) f(open); st.draw() } }, [open])
  return <div ref={host} className="view3d" />
}
function clear(g: Group) {
  g.traverse(o => { if (o instanceof Mesh) { o.geometry.dispose(); for (const m of [o.material].flat() as Material[]) m.dispose() } })
  g.clear()
}
