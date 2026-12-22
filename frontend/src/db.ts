// ذخیره‌سازی پایدار روی دستگاه با IndexedDB (بدون وابستگی به سرور)
import type {Status} from './format'

export interface Customer {id?: number; name: string; phone: string; address: string; note: string; created: string}
export interface Measurement {id?: number; customerId: number; date: string; data: Record<string, number>; note: string; created: string}
export interface Order {
  id?: number; customerId: number; garment: string; modelText: string; modelId?: number
  qty: number; unitPrice: number; due: string; status: Status; note: string
  measurementId?: number; created: string; deliveredAt?: string
}
export interface Payment {id?: number; orderId: number; amount: number; date: string; kind: 'advance' | 'payment'; note: string}
export interface LedgerEntry {id?: number; type: 'income' | 'expense'; amount: number; date: string; category: string; note: string}
export interface Model {id?: number; title: string; category: string; note: string; imageId: number; thumbId: number; created: string}
export interface ImageRec {id?: number; type: string; blob: Blob}
export interface SettingRow {key: string; value: unknown}

export const STORES = ['customers', 'measurements', 'orders', 'payments', 'ledger', 'models', 'images', 'settings'] as const
export type StoreName = (typeof STORES)[number]

const DB_NAME = 'baloji-dozi'
let dbPromise: Promise<IDBDatabase> | null = null

export function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('این مرورگر ذخیره‌سازی محلی را پشتیبانی نمی‌کند.'))
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        for (const s of STORES) {
          if (!db.objectStoreNames.contains(s)) {
            db.createObjectStore(s, s === 'settings' ? {keyPath: 'key'} : {keyPath: 'id', autoIncrement: true})
          }
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error ?? new Error('باز کردن پایگاه داده ممکن نشد.'))
      req.onblocked = () => reject(new Error('پایگاه داده توسط تب دیگری قفل شده است.'))
    })
    dbPromise.catch(() => (dbPromise = null))
  }
  return dbPromise
}

const wrap = <T,>(r: IDBRequest<T>) =>
  new Promise<T>((res, rej) => {
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })

export async function getAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDb()
  return wrap<T[]>(db.transaction(store).objectStore(store).getAll())
}
export async function getOne<T>(store: StoreName, id: IDBValidKey): Promise<T | undefined> {
  const db = await openDb()
  return wrap<T | undefined>(db.transaction(store).objectStore(store).get(id))
}
export async function put(store: StoreName, value: object): Promise<number> {
  const db = await openDb()
  return (await wrap(db.transaction(store, 'readwrite').objectStore(store).put(value))) as number
}
export async function remove(store: StoreName, id: IDBValidKey): Promise<void> {
  const db = await openDb()
  await wrap(db.transaction(store, 'readwrite').objectStore(store).delete(id))
}

/** چند عملیات در یک تراکنش: یا همه انجام می‌شوند یا هیچ‌کدام */
export async function runTx(names: StoreName[], fn: (s: (n: StoreName) => IDBObjectStore) => void): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, 'readwrite')
    fn(n => tx.objectStore(n))
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error ?? new Error('ذخیره انجام نشد.'))
  })
}
