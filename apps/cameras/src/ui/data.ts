import { useApi, useApp, useLoad } from '@sys/ui'
import type { CameraMethods } from '../system'
import type { Catalog } from '../system/catalog'

/** Every picture on a screen shares one request. */
const cache = new Map<string, { at: number; data: Promise<Catalog> }>()
export const forgetCatalog = () => cache.clear()
export function useCatalog(slug?: string) {
  const api = useApi<CameraMethods>()
  const { me } = useApp()
  const key = slug ? `site ${slug}` : `user ${me.user?.id}`
  return useLoad(() => {
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < 30_000) return hit.data
    const data = slug ? api('site.catalog', { slug }) : api('catalog.get', {})
    cache.set(key, { at: Date.now(), data })
    data.catch(() => cache.delete(key))
    return data
  }, [key])
}

/** Draws a picture or the first page of a PDF onto a canvas no wider than max. */
export async function readPicture(file: File, max = 1600): Promise<HTMLCanvasElement> {
  if (file.size > 30_000_000) throw Object.assign(new Error('big'), { code: 'big_file' })
  const canvas = document.createElement('canvas')
  const white = (w: number, h: number) => { canvas.width = Math.round(w); canvas.height = Math.round(h); const c = canvas.getContext('2d')!; c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); return c }
  try {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      const [pdf, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
      pdf.GlobalWorkerOptions.workerSrc = new URL(worker.default, document.baseURI).href
      const page = await (await pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise).getPage(1)
      const one = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: max / Math.max(one.width, one.height) })
      white(viewport.width, viewport.height)
      await page.render({ canvas, viewport }).promise
      return canvas
    }
    const image = await createImageBitmap(file)
    const k = Math.min(1, max / Math.max(image.width, image.height))
    white(image.width * k, image.height * k).drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas
  } catch { throw Object.assign(new Error('picture'), { code: 'bad_picture' }) }
}
/** Lowers the quality until the picture fits what the server accepts. */
export function toJpeg(canvas: HTMLCanvasElement) {
  for (const q of [0.82, 0.6, 0.4, 0.2]) { const data = canvas.toDataURL('image/jpeg', q); if (data.length < 1_400_000) return data }
  throw Object.assign(new Error('big'), { code: 'big_file' })
}
