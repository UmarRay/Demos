const read = (f: Blob) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.onerror = () => fail({ code: 'bad_file' }); r.readAsDataURL(f) })

/** Makes a chosen picture small enough to store. Keeps transparency when asked, for logos. */
export async function shrink(file: File, side: number, limit: number, clear = false): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => fail({ code: 'bad_file' }); i.src = url })
    for (let s = side; s > 40; s = Math.round(s * 0.75)) {
      // A drawing without a size of its own, as some SVG files are, is treated as square.
      const w = img.naturalWidth || 512, h = img.naturalHeight || 512, k = Math.min(1, s / Math.max(w, h))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k))
      const x = c.getContext('2d')!
      if (!clear) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height) }
      x.drawImage(img, 0, 0, c.width, c.height)
      const data = c.toDataURL(clear ? 'image/png' : 'image/jpeg', 0.85)
      if (data.length <= limit) return data
    }
    throw { code: 'bad_file' }
  } finally { URL.revokeObjectURL(url) }
}
export const shrinkLogo = (f: File) => shrink(f, 420, 60_000, true)
/** Pictures are made smaller; a PDF is kept as it is, up to 1 MB. */
export async function reference(f: File) {
  if (f.type !== 'application/pdf') return shrink(f, 1500, 1_300_000)
  if (f.size > 1_000_000) throw { code: 'big_file' }
  return read(f)
}
