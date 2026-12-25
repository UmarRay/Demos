/** Shrinks a chosen picture in the browser, so that a mood board stays small enough to store and send. */
export async function smallImage(file: Blob, side = 720, limit = 180_000): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const k = Math.min(1, side / Math.max(bitmap.width, bitmap.height))
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(bitmap.width * k)), height: Math.max(1, Math.round(bitmap.height * k)) })
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff' // a transparent picture on white, since JPEG has no transparency
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  for (const quality of [0.8, 0.65, 0.5, 0.35]) {
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.length < limit) return url
  }
  return smallImage(file, Math.round(side * 0.7), limit)
}
