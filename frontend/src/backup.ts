// پشتیبان‌گیری و بازیابی کامل (اطلاعات + تصاویر) در یک فایل JSON
import {STORES, getAll, openDb, runTx, type ImageRec, type StoreName} from './db'
import {base64ToBlob, blobToBase64} from './files'

const APP = 'baloji-dozi'
type Row = Record<string, unknown>
export interface BackupFile {
  app: typeof APP; version: 1; exportedAt: string
  data: Partial<Record<Exclude<StoreName, 'images'>, Row[]>>
  images: {id: number; type: string; data: string}[]
}

export async function createBackup(): Promise<{blob: Blob; counts: Record<string, number>}> {
  const data: BackupFile['data'] = {}
  const counts: Record<string, number> = {}
  for (const s of STORES) {
    if (s === 'images') continue
    const rows = await getAll<Row>(s)
    data[s] = rows
    counts[s] = rows.length
  }
  const imgs = await getAll<ImageRec>('images')
  const images: BackupFile['images'] = []
  for (const im of imgs) images.push({id: im.id as number, type: im.type, data: await blobToBase64(im.blob)})
  counts.images = images.length
  const file: BackupFile = {app: APP, version: 1, exportedAt: new Date().toISOString(), data, images}
  return {blob: new Blob([JSON.stringify(file)], {type: 'application/json'}), counts}
}

export type ParsedBackup = {kind: 'full'; file: BackupFile; summary: string} | {kind: 'legacy'; customers: {name: string; phone: string}[]; summary: string}

export async function parseBackup(file: File): Promise<ParsedBackup> {
  let j: any
  try { j = JSON.parse(await file.text()) } catch { throw new Error('این فایل پشتیبان معتبر نیست (فرمت JSON خوانده نشد).') }
  if (j && j.app === APP && j.data && Array.isArray(j.images)) {
    const d = j.data
    for (const k of ['customers', 'orders', 'payments'] as const) if (!Array.isArray(d[k])) throw new Error('فایل پشتیبان ناقص یا خراب است.')
    const n = (k: string) => (Array.isArray(d[k]) ? d[k].length : 0)
    return {kind: 'full', file: j as BackupFile, summary: `${n('customers')} مشتری، ${n('orders')} سفارش، ${n('measurements')} اندازه، ${j.images.length} تصویر`}
  }
  // فایل قدیمیِ نسخهٔ آنلاین: فقط مشتریان
  if (j && Array.isArray(j.customers) && j.customers.every((c: any) => c && typeof c.name === 'string')) {
    return {kind: 'legacy', customers: j.customers.map((c: any) => ({name: c.name, phone: String(c.phone ?? '')})), summary: `${j.customers.length} مشتری از فایل نسخهٔ قدیمی`}
  }
  throw new Error('این فایل، پشتیبان «بلوجی دوزی» نیست.')
}

/** جایگزینی کامل اطلاعات فعلی با محتوای فایل پشتیبان */
export async function restoreFull(file: BackupFile): Promise<void> {
  const images = file.images.map(i => ({id: i.id, type: i.type, blob: base64ToBlob(i.data, i.type || 'image/jpeg')}))
  await openDb()
  await runTx([...STORES], s => {
    for (const name of STORES) s(name).clear()
    for (const name of STORES) {
      if (name === 'images') images.forEach(im => s('images').put(im))
      else (file.data[name] ?? []).forEach(r => s(name).put(r))
    }
  })
}

export async function restoreLegacy(customers: {name: string; phone: string}[]): Promise<void> {
  const now = new Date().toISOString()
  await runTx(['customers'], s => customers.forEach(c => s('customers').put({name: c.name, phone: c.phone, address: '', note: '', created: now})))
}

export async function wipeAll(): Promise<void> {
  await runTx([...STORES], s => STORES.forEach(n => s(n).clear()))
}
