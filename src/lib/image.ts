import { T } from '../i18n'
/** Resize an uploaded jpg/png in the browser to max `max` px on the long side, re-encoded as JPEG. */
export async function resizeImage(file: File, max = 1024): Promise<{ base64: string; dataUrl: string; mimeType: string }> {
  if (!/^image\/(jpeg|png)$/.test(file.type)) throw new Error(T.ai.imageType)
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff' // PNG transparency → white
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
  return { dataUrl, base64: dataUrl.split(',')[1], mimeType: 'image/jpeg' }
}
