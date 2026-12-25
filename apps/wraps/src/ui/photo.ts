import type { Finish } from '../system/catalog'

/**
 * Recolours a photo on the visitor's own device. There is no AI here: the person marks the paint or the glass,
 * and each marked pixel takes the film's colour while keeping its own light and shadow.
 */
export interface Pixels { width: number; height: number; data: Uint8ClampedArray }
export type Mask = Uint8Array

/** Marks the area around a point whose colour stays close to it, stopping at sharp edges. */
export function wand(px: Pixels, mask: Mask, x: number, y: number, tolerance: number) {
  const { width: w, height: h, data } = px
  const start = Math.round(y) * w + Math.round(x)
  if (x < 0 || y < 0 || x >= w || y >= h) return 0
  // Averages a small patch, so one odd pixel under the finger does not decide.
  let r0 = 0, g0 = 0, b0 = 0, n = 0
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const px1 = Math.round(x) + dx, py = Math.round(y) + dy
    if (px1 >= 0 && py >= 0 && px1 < w && py < h) { const i = (py * w + px1) * 4; r0 += data[i]; g0 += data[i + 1]; b0 += data[i + 2]; n++ }
  }
  r0 /= n; g0 /= n; b0 /= n
  // Brightness may drift further than hue, because light changes along a body panel.
  const near = (i: number) => {
    const r = data[i] - r0, g = data[i + 1] - g0, b = data[i + 2] - b0, l = (r + g + b) / 3
    return Math.abs(l) * 0.45 + Math.hypot(r - l, g - l, b - l) * 1.5 <= tolerance
  }
  const step = (a: number, b: number) => Math.abs(data[a] - data[b]) + Math.abs(data[a + 1] - data[b + 1]) + Math.abs(data[a + 2] - data[b + 2]) <= 24 + tolerance
  const seen = new Uint8Array(w * h)
  const stack = [start]
  seen[start] = 1
  let found = 0
  while (stack.length) {
    const p = stack.pop()!, i = p * 4
    mask[p] = 255; found++
    const cx = p % w
    for (const q of [cx > 0 ? p - 1 : -1, cx < w - 1 ? p + 1 : -1, p - w, p + w]) {
      if (q < 0 || q >= w * h || seen[q]) continue
      seen[q] = 1
      if (near(q * 4) && step(i, q * 4)) stack.push(q)
    }
  }
  return found
}
export function brush(mask: Mask, w: number, h: number, x: number, y: number, r: number, value: 0 | 255) {
  for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(h - 1, y + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(w - 1, x + r); i++) if ((i - x) ** 2 + (j - y) ** 2 <= r * r) mask[j * w + i] = value
}
/** Fills a hand-drawn outline (even-odd rule). */
export function lasso(mask: Mask, w: number, h: number, pts: [number, number][], value: 0 | 255) {
  if (pts.length < 3) return
  for (let y = 0; y < h; y++) {
    const xs: number[] = []
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[j]
      if (y1 > y + 0.5 !== y2 > y + 0.5) xs.push(x1 + ((y + 0.5 - y1) / (y2 - y1)) * (x2 - x1))
    }
    xs.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.round(xs[k])); x < Math.min(w, Math.round(xs[k + 1])); x++) mask[y * w + x] = value
  }
}
/** Blurs a mask by one or two pixels, so the edge of the film is not jagged. */
export function feather(mask: Mask, w: number, h: number): Mask {
  const pass = (src: Mask, step: number, wrap: boolean) => {
    const out = new Uint8Array(src.length)
    for (let p = 0; p < src.length; p++) {
      const a = wrap && p % w === 0 ? p : p - step, b = wrap && p % w === w - 1 ? p : p + step
      out[p] = (src[a < 0 ? p : a] + src[p] * 2 + src[b >= src.length ? p : b]) >> 2
    }
    return out
  }
  return h ? pass(pass(mask, 1, true), w, false) : mask
}

/** How strongly a finish keeps the photo's light: contrast of the shading, and how far highlights turn white. */
const SURFACE: Record<Finish, { contrast: number; shine: number }> = {
  gloss: { contrast: 1, shine: 0.9 }, metallic: { contrast: 1.15, shine: 1 }, satin: { contrast: 0.8, shine: 0.45 }, matte: { contrast: 0.55, shine: 0.12 }, carbon: { contrast: 0.9, shine: 0.6 }, chrome: { contrast: 1.9, shine: 1.3 },
}
export interface Film { color: string; finish: Finish; clear: boolean }
const LUM = (d: Uint8ClampedArray, i: number) => d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114

export function recolor(src: Pixels, body: Mask, film: Film | null, glass: Mask, vlt: number | null): Uint8ClampedArray {
  const { width: w, height: h, data } = src
  const out = new Uint8ClampedArray(data)
  if (film) {
    // The film's flat colour stands where the paint has its middle brightness.
    const hist = new Uint32Array(256)
    let n = 0
    for (let p = 0; p < body.length; p++) if (body[p]) { hist[Math.round(LUM(data, p * 4))]++; n++ }
    let mid = 0
    for (let acc = 0; mid < 255 && acc < n / 2; mid++) acc += hist[mid]
    const ref = Math.max(mid, 34)
    const [fr, fg, fb] = [1, 3, 5].map(i => parseInt(film.color.slice(i, i + 2), 16))
    const { contrast, shine } = SURFACE[film.finish]
    const soft = feather(body, w, h)
    for (let p = 0; p < soft.length; p++) {
      if (!soft[p]) continue
      const i = p * 4, a = soft[p] / 255, l = LUM(data, i)
      const light = (l + 6) / (ref + 6)
      let r: number, g: number, b: number
      if (film.clear) {
        const k = film.finish === 'matte' ? 0.7 : 1.08
        r = ref + (data[i] - ref) * k; g = ref + (data[i + 1] - ref) * k; b = ref + (data[i + 2] - ref) * k
      } else {
        let k = Math.min(light, 1) ** contrast
        if (film.finish === 'metallic') k *= 0.94 + (((p * 2654435761) >>> 0) % 100) / 800
        if (film.finish === 'carbon') k *= ((p % w >> 2) + (Math.floor(p / w) >> 2)) % 2 ? 0.78 : 1.1
        const up = Math.min(1, Math.max(0, light - 1) * shine * (ref / Math.max(255 - ref, 60)) * 1.15)
        r = fr * k; g = fg * k; b = fb * k
        r += (255 - r) * up; g += (255 - g) * up; b += (255 - b) * up
      }
      out[i] = data[i] + (r - data[i]) * a; out[i + 1] = data[i + 1] + (g - data[i + 1]) * a; out[i + 2] = data[i + 2] + (b - data[i + 2]) * a
    }
  }
  if (vlt !== null) {
    const soft = feather(glass, w, h), keep = 0.06 + (vlt / 100) * 0.9
    for (let p = 0; p < soft.length; p++) if (soft[p]) { const i = p * 4, k = 1 - (soft[p] / 255) * (1 - keep); out[i] *= k; out[i + 1] *= k; out[i + 2] *= k * 1.02 }
  }
  return out
}
