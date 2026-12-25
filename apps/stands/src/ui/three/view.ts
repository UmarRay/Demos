import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { Model, View } from './model'
import { buildScene, pose, type Built } from './scene'

const FOV = 38
function renderer(canvas?: HTMLCanvasElement) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  r.shadowMap.enabled = true
  r.shadowMap.type = THREE.PCFSoftShadowMap
  r.toneMapping = THREE.ACESFilmicToneMapping
  r.toneMappingExposure = 1.05
  const pmrem = new THREE.PMREMGenerator(r), room = new RoomEnvironment()
  const env = pmrem.fromScene(room, 0.04).texture
  room.dispose(); pmrem.dispose()
  return { r, env }
}
interface Shot { from: THREE.Vector3; to: THREE.Vector3 }
export function shotOf(m: Model, view: View, aspect: number): Shot {
  const W = m.design.width / 1000, D = m.design.depth / 1000, H = m.design.height / 1000
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  if (view.startsWith('piece')) {
    const p = m.plan.pieces[Number(view.slice(5))] ?? m.plan.pieces[0]
    if (p) {
      const c = V((p.x + p.w / 2) / 1000, (p.h / 1000) * 0.55, (p.z + p.d / 2) / 1000), size = Math.max(p.w, p.d, p.h) / 1000
      return { to: c, from: c.clone().add(V((c.x < W / 2 ? 0.45 : -0.45) * (size + 1), 0.35 + size * 0.2, size * 1.15 + 1.3)) }
    }
  }
  if (view === 'eye') {
    // From the aisle, where a visitor sees furthest in.
    const depth = (x: number) => Math.min(D * 0.9, ...m.plan.pieces.filter(p => p.h > 1300 && p.x / 1000 < x + 0.45 && (p.x + p.w) / 1000 > x - 0.45).map(p => D - (p.z + p.d) / 1000))
    let best = W / 2
    for (let x = W * 0.25; x <= W * 0.75; x += 0.1) if (depth(x) - Math.abs(x - W / 2) * 0.3 > depth(best) - Math.abs(best - W / 2) * 0.3) best = x
    return { from: V(best, 1.65, D + Math.max(1.6, D * 0.3)), to: V(best * 0.6 + W * 0.2, 1.4, D * 0.2) }
  }
  const to = V(W / 2, H * 0.4, D * 0.48)
  const half = Math.tan(((FOV / 2) * Math.PI) / 180)
  // Far enough for the whole stand to fit, whichever way the picture is shaped.
  const wide = (view === 'front' ? W : view === 'top' ? W : (W + D) * 0.74) * 0.56, high = (view === 'top' ? D : H + D * 0.35) * 0.56
  const dist = Math.max(wide / (half * aspect), high / half) + (view === 'top' ? H : D * 0.6)
  const dir = { front: V(0, 0.2, 1), left: V(-0.72, 0.34, 1), right: V(0.72, 0.34, 1), top: V(0, 1, 0.001) }[view as 'front'].normalize()
  return { to: view === 'top' ? V(W / 2, 0, D / 2) : to, from: (view === 'top' ? V(W / 2, 0, D / 2) : to).clone().addScaledVector(dir, dist) }
}

/** A path at eye height from the aisle into the stand, keeping to the emptiest line between the pieces. */
function walkPath(m: Model) {
  const W = m.design.width / 1000, D = m.design.depth / 1000
  const room = (x: number, z: number) => Math.min(...m.plan.pieces.map(p => Math.hypot(Math.max(p.x / 1000 - x, 0, x - (p.x + p.w) / 1000), Math.max(p.z / 1000 - z, 0, z - (p.z + p.d) / 1000))), 2)
  let last = W * 0.2
  const points = [new THREE.Vector3(-1.5, 1.65, D + 3.6), new THREE.Vector3(W * 0.15, 1.65, D + 2.4)]
  for (const z of [D + 0.6, D * 0.86, D * 0.68, D * 0.52]) {
    let best = last, score = -Infinity
    for (let x = 0.5; x <= W - 0.5; x += 0.1) { const s = Math.min(room(x, z), 0.9) * 3 - Math.abs(x - last) * 0.25; if (s > score) { score = s; best = x } }
    points.push(new THREE.Vector3(best, 1.65, z)); last = best
  }
  return new THREE.CatmullRomCurve3(points)
}

export class Viewer {
  private gl: ReturnType<typeof renderer>
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200)
  private controls: OrbitControls
  private built?: Built
  private model?: Model
  private view: View = 'left'
  private move?: { a: Shot; b: Shot; t0: number }
  private play?: { kind: 'walk' | 'build'; t0: number; path?: THREE.CatmullRomCurve3; done(): void }
  private explode = 0
  private explodeTo = 0
  private frame = 0
  private run = 0
  private watch: ResizeObserver
  constructor(private canvas: HTMLCanvasElement) {
    this.gl = renderer(canvas)
    this.controls = new OrbitControls(this.camera, canvas)
    Object.assign(this.controls, { enablePan: false, maxPolarAngle: Math.PI / 2 - 0.03, minDistance: 1.2, maxDistance: 45 })
    // One finger scrolls the page up and down and turns the stand sideways.
    canvas.style.touchAction = 'pan-y'
    this.controls.addEventListener('start', () => { this.move = undefined; this.stop() })
    this.controls.addEventListener('change', () => this.wake())
    this.watch = new ResizeObserver(() => { this.resize(); if (this.model && !this.play) this.jump(this.view) })
    this.watch.observe(canvas.parentElement!)
    this.resize()
  }
  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!
    if (!w || !h) return
    this.gl.r.setPixelRatio(Math.min(2, devicePixelRatio))
    this.gl.r.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.wake()
  }
  async show(m: Model) {
    const mine = ++this.run
    const next = await buildScene(m)
    if (mine !== this.run) return next.dispose()
    const old = this.model?.design, d = m.design
    const same = old && old.width === d.width && old.depth === d.depth && old.height === d.height
    this.built?.dispose()
    next.scene.environment = this.gl.env
    this.built = next; this.model = m
    this.stop()
    if (!same) this.jump(this.view.startsWith('piece') ? 'left' : this.view)
    this.wake()
  }
  private put(s: Shot) { this.camera.position.copy(s.from); this.controls.target.copy(s.to); this.controls.update() }
  private jump(v: View) { this.view = v; this.move = undefined; this.put(shotOf(this.model!, v, this.camera.aspect)); this.wake() }
  goTo(v: View) {
    if (!this.model) return
    this.stop(); this.view = v
    const b = shotOf(this.model, v, this.camera.aspect)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return this.put(b)
    this.move = { a: { from: this.camera.position.clone(), to: this.controls.target.clone() }, b, t0: performance.now() }
    this.wake()
  }
  setExplode(on: boolean) { this.explodeTo = on ? 1 : 0; this.wake() }
  start(kind: 'walk' | 'build', done: () => void) {
    if (!this.model) return
    this.stop(); this.move = undefined
    if (kind === 'build') this.jump('left')
    this.play = { kind, t0: performance.now(), done, path: kind === 'walk' ? walkPath(this.model) : undefined }
    this.wake()
  }
  stop() { const p = this.play; this.play = undefined; if (p) { if (p.kind === 'walk') this.jump('eye'); p.done(); this.wake() } }
  private wake() { this.frame ||= requestAnimationFrame(this.tick) }
  /** Draws only while something moves, so an idle page uses no power. */
  private tick = (now: number) => {
    this.frame = 0
    if (!this.built) return
    let again = false, up = 1
    if (this.move) {
      const t = Math.min(1, Math.max(0, now - this.move.t0) / 900), e = t * t * (3 - 2 * t)
      this.put({ from: this.move.a.from.clone().lerp(this.move.b.from, e), to: this.move.a.to.clone().lerp(this.move.b.to, e) })
      if (t < 1) again = true; else this.move = undefined
    }
    if (this.play) {
      const long = this.play.kind === 'walk' ? 11_000 : 9000, t = Math.min(1, Math.max(0, now - this.play.t0) / long)
      if (this.play.path) {
        const W = this.model!.design.width / 1000, D = this.model!.design.depth / 1000
        const p = this.play.path.getPointAt(t)
        this.camera.position.copy(p)
        // Eyes start on the whole stand and then sweep across the inside.
        this.camera.lookAt(W * (0.45 + 0.35 * Math.sin(t * Math.PI * 1.6)), 1.35, D * 0.45 - t * D * 0.6)
      } else up = t
      if (t < 1) again = true; else this.stop()
    }
    if (Math.abs(this.explode - this.explodeTo) > 0.002) { this.explode += (this.explodeTo - this.explode) * 0.14; again = true } else this.explode = this.explodeTo
    pose(this.built, this.explode, up)
    this.gl.r.render(this.built.scene, this.camera)
    if (again) this.wake()
  }
  /** The current view as a picture, with the watermark if there is one. */
  picture(watermark = '', width = 0) {
    this.gl.r.render(this.built!.scene, this.camera)
    const c = document.createElement('canvas'), k = width ? width / this.canvas.width : 1
    c.width = Math.round(this.canvas.width * k); c.height = Math.round(this.canvas.height * k)
    const x = c.getContext('2d')!
    x.drawImage(this.canvas, 0, 0, c.width, c.height)
    if (watermark) { x.font = `600 ${c.width / 28}px Changa, sans-serif`; x.fillStyle = '#ffffffb0'; x.shadowColor = '#0008'; x.shadowBlur = 6; x.textAlign = 'right'; x.fillText(watermark, c.width * 0.97, c.height * 0.95) }
    return c.toDataURL('image/jpeg', 0.9)
  }
  /** Records one walk through the stand as a video file. */
  record(kind: 'walk' | 'build') {
    return new Promise<Blob>((done, fail) => {
      const type = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t))
      if (!type) return fail(new Error('video'))
      const rec = new MediaRecorder(this.canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 8e6 }), bits: Blob[] = []
      rec.ondataavailable = e => { bits.push(e.data) }
      rec.onstop = () => done(new Blob(bits, { type: type.split(';')[0] }))
      rec.start()
      this.start(kind, () => rec.stop())
    })
  }
  async model3d() {
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js')
    return new Blob([(await new GLTFExporter().parseAsync(this.built!.exportable, { binary: true, onlyVisible: true })) as ArrayBuffer], { type: 'model/gltf-binary' })
  }
  dispose() {
    this.run++; this.play = undefined
    cancelAnimationFrame(this.frame)
    this.watch.disconnect(); this.controls.dispose(); this.built?.dispose(); this.gl.env.dispose(); this.gl.r.dispose()
    this.gl.r.forceContextLoss()
  }
}

// ---------- still pictures, all from one shared drawing surface ----------
let shared: ReturnType<typeof renderer> | undefined
let queue: Promise<unknown> = Promise.resolve()
export function snapshot(m: Model, view: View, w: number, h: number): Promise<string> {
  const job = queue.then(async () => {
    // Give the page a moment between pictures, so lists stay smooth.
    await new Promise(r => setTimeout(r, 0))
    shared ??= renderer()
    const b = await buildScene(m)
    try {
      b.scene.environment = shared.env
      shared.r.setSize(w, h, false)
      const cam = new THREE.PerspectiveCamera(FOV, w / h, 0.1, 200), s = shotOf(m, view, w / h)
      cam.position.copy(s.from); cam.lookAt(s.to)
      shared.r.render(b.scene, cam)
      return shared.r.domElement.toDataURL('image/jpeg', 0.86)
    } finally { b.dispose() }
  })
  queue = job.catch(() => {})
  return job
}
