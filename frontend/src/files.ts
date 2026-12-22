// ذخیره/اشتراک فایل و کار با تصاویر
export const isNative = (): boolean => !!(window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result).split(',')[1] ?? '')
    r.onerror = () => rej(r.error)
    r.readAsDataURL(blob)
  })
}
export function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64)
  const arr = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
  return new Blob([arr], {type})
}

/** در وب: دانلود فایل. در اپ اندروید: ذخیره موقت و باز شدن منوی «ذخیره/ارسال». */
export async function saveFile(blob: Blob, name: string): Promise<void> {
  if (isNative()) {
    const [{Filesystem, Directory}, {Share}] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
    const data = await blobToBase64(blob)
    const r = await Filesystem.writeFile({path: name, data, directory: Directory.Cache})
    await Share.share({title: name, url: r.uri, dialogTitle: 'ذخیره یا ارسال فایل'})
    return
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

/** ارسال فایل با منوی اشتراک‌گذاری گوشی؛ اگر پشتیبانی نشود false برمی‌گرداند */
export async function shareFile(blob: Blob, name: string): Promise<boolean> {
  if (isNative()) {
    await saveFile(blob, name)
    return true
  }
  const file = new File([blob], name, {type: blob.type})
  if (navigator.canShare?.({files: [file]})) {
    try {
      await navigator.share({files: [file], title: name})
    } catch (e) {
      if ((e as Error).name !== 'AbortError') throw e
    }
    return true
  }
  return false
}

/** کوچک کردن تصویر برای صرفه‌جویی در حافظه (JPEG) */
export async function resizeImage(file: Blob, max: number, quality: number): Promise<Blob> {
  let w: number, h: number, src: CanvasImageSource, cleanup = () => {}
  if ('createImageBitmap' in window) {
    const bmp = await createImageBitmap(file)
    w = bmp.width; h = bmp.height; src = bmp; cleanup = () => bmp.close()
  } else {
    const url = URL.createObjectURL(file)
    const img = new Image()
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('تصویر خوانده نشد.')); img.src = url })
    w = img.naturalWidth; h = img.naturalHeight; src = img; cleanup = () => URL.revokeObjectURL(url)
  }
  const s = Math.min(1, max / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s))
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(src, 0, 0, c.width, c.height)
  cleanup()
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('تبدیل تصویر ممکن نشد.'))), 'image/jpeg', quality))
}
