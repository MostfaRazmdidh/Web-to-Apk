import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from 'react'
import {
  getAll, getOne, put, remove, runTx,
  type Customer, type LedgerEntry, type Measurement, type Model, type Order, type Payment, type ImageRec
} from './db'
import {resizeImage} from './files'

export interface Settings {
  shopName: string; phone: string; address: string; invoiceNote: string
  lastBackup?: string; notify?: boolean; lastNotify?: string
}
const DEFAULTS: Settings = {shopName: 'بلوجی دوزی', phone: '', address: '', invoiceNote: 'از اعتماد شما سپاسگزاریم.'}

interface Data {
  customers: Customer[]; measurements: Measurement[]; orders: Order[]; payments: Payment[]
  ledger: LedgerEntry[]; models: Model[]; settings: Settings
}
export const orderTotal = (o: Order) => o.qty * o.unitPrice

interface Api extends Data {
  customerById: (id?: number) => Customer | undefined
  orderById: (id?: number) => Order | undefined
  modelById: (id?: number) => Model | undefined
  paymentsOf: (orderId: number) => Payment[]
  paidOf: (orderId: number) => number
  /** مانده حساب سفارش (برای سفارش لغوشده صفر) */
  balanceOf: (o: Order) => number
  reload: () => Promise<void>
  saveCustomer: (c: Customer) => Promise<number>
  deleteCustomer: (id: number) => Promise<void>
  saveMeasurement: (m: Measurement) => Promise<number>
  deleteMeasurement: (id: number) => Promise<void>
  saveOrder: (o: Order, advance?: {amount: number; date: string}) => Promise<number>
  deleteOrder: (id: number) => Promise<void>
  savePayment: (p: Payment) => Promise<void>
  deletePayment: (id: number) => Promise<void>
  saveLedger: (e: LedgerEntry) => Promise<void>
  deleteLedger: (id: number) => Promise<void>
  saveModel: (m: Omit<Model, 'imageId' | 'thumbId'> & Partial<Pick<Model, 'imageId' | 'thumbId'>>, file?: Blob) => Promise<number>
  deleteModel: (id: number) => Promise<void>
  saveSettings: (s: Partial<Settings>) => Promise<void>
}
const Ctx = createContext<Api | null>(null)
export const useData = () => {
  const c = useContext(Ctx)
  if (!c) throw new Error('DataProvider missing')
  return c
}

export function DataProvider({children}: {children: ReactNode}) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const ref = useRef<Data | null>(null)

  const load = useCallback(async () => {
    const [customers, measurements, orders, payments, ledger, models, rows] = await Promise.all([
      getAll<Customer>('customers'), getAll<Measurement>('measurements'), getAll<Order>('orders'),
      getAll<Payment>('payments'), getAll<LedgerEntry>('ledger'), getAll<Model>('models'),
      getAll<{key: string; value: unknown}>('settings')
    ])
    const settings: Record<string, unknown> = {...DEFAULTS}
    for (const r of rows) settings[r.key] = r.value
    const d: Data = {customers, measurements, orders, payments, ledger, models, settings: settings as unknown as Settings}
    ref.current = d
    setData(d)
  }, [])

  useEffect(() => {
    load().catch(e => setError(e?.message ?? String(e)))
    // درخواست حافظهٔ پایدار تا مرورگر اطلاعات را خودکار پاک نکند
    navigator.storage?.persist?.().catch(() => {})
  }, [load])

  const api = useMemo<Api | null>(() => {
    if (!data) return null
    const cMap = new Map(data.customers.map(c => [c.id, c]))
    const oMap = new Map(data.orders.map(o => [o.id, o]))
    const mMap = new Map(data.models.map(m => [m.id, m]))
    const pMap = new Map<number, Payment[]>()
    for (const p of data.payments) pMap.set(p.orderId, [...(pMap.get(p.orderId) ?? []), p])
    const paidOf = (id: number) => (pMap.get(id) ?? []).reduce((a, p) => a + p.amount, 0)
    const act = async <T,>(fn: () => Promise<T>) => { const r = await fn(); await load(); return r }
    const cur = () => ref.current as Data

    return {
      ...data,
      customerById: id => cMap.get(id),
      orderById: id => oMap.get(id),
      modelById: id => mMap.get(id),
      paymentsOf: id => (pMap.get(id) ?? []).slice().sort((a, b) => a.date.localeCompare(b.date) || (a.id as number) - (b.id as number)),
      paidOf,
      balanceOf: o => (o.status === 'canceled' ? 0 : orderTotal(o) - paidOf(o.id as number)),
      reload: load,

      saveCustomer: c => act(() => put('customers', c)),
      deleteCustomer: id => act(() => {
        const d = cur()
        const orders = d.orders.filter(o => o.customerId === id)
        const orderIds = new Set(orders.map(o => o.id))
        return runTx(['customers', 'orders', 'payments', 'measurements'], s => {
          s('customers').delete(id)
          orders.forEach(o => s('orders').delete(o.id as number))
          d.payments.filter(p => orderIds.has(p.orderId)).forEach(p => s('payments').delete(p.id as number))
          d.measurements.filter(m => m.customerId === id).forEach(m => s('measurements').delete(m.id as number))
        })
      }),

      saveMeasurement: m => act(() => put('measurements', m)),
      deleteMeasurement: id => act(() => {
        const linked = cur().orders.filter(o => o.measurementId === id)
        return runTx(['measurements', 'orders'], s => {
          s('measurements').delete(id)
          linked.forEach(o => s('orders').put({...o, measurementId: undefined}))
        })
      }),

      saveOrder: (o, advance) => act(() => new Promise<number>((resolve, reject) => {
        runTx(['orders', 'payments'], s => {
          const req = s('orders').put(o)
          req.onsuccess = () => {
            const id = req.result as number
            resolve(id)
            if (!o.id && advance && advance.amount > 0) s('payments').put({orderId: id, amount: advance.amount, date: advance.date, kind: 'advance', note: ''})
          }
        }).catch(reject)
      })),
      deleteOrder: id => act(() => {
        const pays = cur().payments.filter(p => p.orderId === id)
        return runTx(['orders', 'payments'], s => {
          s('orders').delete(id)
          pays.forEach(p => s('payments').delete(p.id as number))
        })
      }),

      savePayment: p => act(() => put('payments', p).then(() => undefined)),
      deletePayment: id => act(() => remove('payments', id)),
      saveLedger: e => act(() => put('ledger', e).then(() => undefined)),
      deleteLedger: id => act(() => remove('ledger', id)),

      saveModel: (m, file) => act(async () => {
        let {imageId, thumbId} = m
        const oldImages = [imageId, thumbId]
        if (file) {
          const [full, thumb] = await Promise.all([resizeImage(file, 1400, 0.85), resizeImage(file, 360, 0.8)])
          imageId = await put('images', {type: 'image/jpeg', blob: full} satisfies ImageRec)
          thumbId = await put('images', {type: 'image/jpeg', blob: thumb} satisfies ImageRec)
          for (const old of oldImages) if (old) await remove('images', old)
        }
        if (!imageId || !thumbId) throw new Error('برای مدل، تصویر انتخاب کنید.')
        return put('models', {...m, imageId, thumbId})
      }),
      deleteModel: id => act(async () => {
        const d = cur()
        const m = d.models.find(x => x.id === id)
        const linked = d.orders.filter(o => o.modelId === id)
        await runTx(['models', 'orders', 'images'], s => {
          s('models').delete(id)
          linked.forEach(o => s('orders').put({...o, modelId: undefined}))
          if (m) { s('images').delete(m.imageId); s('images').delete(m.thumbId) }
        })
      }),

      saveSettings: s => act(async () => {
        await runTx(['settings'], st => {
          for (const [key, value] of Object.entries(s)) st('settings').put({key, value})
        })
      })
    }
  }, [data, load])

  if (error) {
    return (
      <div className="fatal">
        <h1>ذخیره‌سازی در دسترس نیست</h1>
        <p>{error}</p>
        <p>اگر از حالت ناشناس مرورگر استفاده می‌کنید، برنامه را در حالت عادی باز کنید.</p>
      </div>
    )
  }
  if (!api) return <div className="fatal"><p>در حال بارگذاری…</p></div>
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

/** آدرس موقتی تصویر ذخیره‌شده در IndexedDB */
export function useImageUrl(id?: number): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    let alive = true
    let made: string | undefined
    setUrl(undefined)
    if (id) {
      getOne<ImageRec>('images', id).then(r => {
        if (!alive || !r) return
        made = URL.createObjectURL(r.blob)
        setUrl(made)
      })
    }
    return () => { alive = false; if (made) URL.revokeObjectURL(made) }
  }, [id])
  return url
}
