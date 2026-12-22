import {createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode} from 'react'
import {back, go} from './router'
import {fmtMoney, isActive, parseNum, statusLabel, toFa, type Status} from './format'
import {
  MONTHS, WEEKDAYS_SHORT, addDays, dueText, fmtDate, fmtDateLong, isoToJalali, jalaliMonthLength, jalaliToIso, todayIso, weekdayIndex
} from './jalali'
import {useData} from './store'
import type {Order} from './db'
import {orderTotal} from './store'

/* ---------- آیکن‌ها ---------- */
const PATHS = {
  home: 'M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1z',
  users: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21c0-4 3.6-6 8-6s8 2 8 6',
  ruler: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2',
  orders: 'M9 4h6v3H9zM6 5.5V21h12V5.5M9 12h6M9 16h6',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  menu: 'M4 6h16M4 12h16M4 18h16',
  plus: 'M12 5v14M5 12h14',
  back: 'M9 6l6 6-6 6',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5h.01',
  wallet: 'M4 7h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 7l12-3v3M16 13h2',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 9l5-5 5 5M5 20h14',
  print: 'M7 8V4h10v4M6 17H4v-7h16v7h-2M7 14h10v6H7z',
  check: 'M5 12l5 5 9-10',
  share: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 10.5l6.8-3.9M8.6 13.5l6.8 3.9',
  x: 'M6 6l12 12M18 6L6 18',
  left: 'M15 6l-6 6 6 6',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1'
} as const
export type IconName = keyof typeof PATHS
export function Icon({n, size = 22}: {n: IconName; size?: number}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[n]} />
    </svg>
  )
}

/* ---------- پیام و تأیید ---------- */
interface ConfirmOpts {title?: string; message: string; okText?: string; danger?: boolean}
interface UiApi {confirm: (o: ConfirmOpts) => Promise<boolean>; toast: (m: string, kind?: 'ok' | 'err') => void}
const UiCtx = createContext<UiApi | null>(null)
export const useUi = () => {
  const c = useContext(UiCtx)
  if (!c) throw new Error('UiProvider missing')
  return c
}

export function UiProvider({children}: {children: ReactNode}) {
  const [dlg, setDlg] = useState<(ConfirmOpts & {resolve: (v: boolean) => void}) | null>(null)
  const [toast, setToast] = useState<{m: string; kind: 'ok' | 'err'} | null>(null)
  const timer = useRef<number>()
  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>(resolve => setDlg({...o, resolve})), [])
  const showToast = useCallback((m: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({m, kind})
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(null), kind === 'err' ? 4500 : 2500)
  }, [])
  const close = (v: boolean) => { dlg?.resolve(v); setDlg(null) }
  return (
    <UiCtx.Provider value={{confirm, toast: showToast}}>
      {children}
      {dlg && (
        <div className="overlay center" role="alertdialog" aria-modal="true">
          <div className="dialog">
            {dlg.title && <h3>{dlg.title}</h3>}
            <p>{dlg.message}</p>
            <div className="row gap">
              <button className={'btn ' + (dlg.danger ? 'danger' : 'primary')} onClick={() => close(true)} autoFocus>{dlg.okText ?? 'تأیید'}</button>
              <button className="btn ghost" onClick={() => close(false)}>انصراف</button>
            </div>
          </div>
        </div>
      )}
      {toast && <div className={'toast ' + toast.kind} role="status">{toast.m}</div>}
    </UiCtx.Provider>
  )
}

/* ---------- پنجرهٔ پایین‌صفحه ---------- */
export function Sheet({title, onClose, children}: {title: string; onClose: () => void; children: ReactNode}) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="بستن"><Icon n="x" /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  )
}

/* ---------- فرم‌ها ---------- */
export function Field({label, error, hint, children}: {label: string; error?: string; hint?: string; children: ReactNode}) {
  return (
    <label className={'field' + (error ? ' has-error' : '')}>
      <span className="label">{label}</span>
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span className="error">{error}</span>}
    </label>
  )
}

/** ورودی مبلغ با جداکنندهٔ هزارگان و اعداد فارسی */
export function MoneyInput({value, onChange, placeholder}: {value: number; onChange: (n: number) => void; placeholder?: string}) {
  return (
    <input className="input num" inputMode="numeric" dir="ltr" placeholder={placeholder ?? '۰'} value={value ? fmtMoney(value) : ''}
      onChange={e => onChange(Math.max(0, Math.round(parseNum(e.target.value.replace(/[^\d۰-۹٠-٩٬,،]/g, '')))))} />
  )
}
/** ورودی عدد اعشاری (اندازه‌ها) */
export function DecimalInput({value, onChange, placeholder}: {value: string; onChange: (s: string) => void; placeholder?: string}) {
  return <input className="input num" inputMode="decimal" dir="ltr" placeholder={placeholder} value={value} onChange={e => onChange(e.target.value.replace(/[^\d۰-۹٠-٩.٫,]/g, ''))} />
}

/* ---------- انتخاب تاریخ شمسی ---------- */
export function DateField({value, onChange, allowClear}: {value: string; onChange: (iso: string) => void; allowClear?: boolean}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="input date-btn" onClick={() => setOpen(true)}>
        <span>{value ? fmtDateLong(value) : 'انتخاب تاریخ'}</span>
        <Icon n="calendar" size={20} />
      </button>
      {open && <DatePicker value={value} allowClear={allowClear} onClose={() => setOpen(false)} onPick={v => { onChange(v); setOpen(false) }} />}
    </>
  )
}
function DatePicker({value, onPick, onClose, allowClear}: {value: string; onPick: (iso: string) => void; onClose: () => void; allowClear?: boolean}) {
  const today = todayIso()
  const [jy0, jm0] = isoToJalali(value || today)
  const [jy, setY] = useState(jy0)
  const [jm, setM] = useState(jm0)
  const step = (d: number) => {
    let m = jm + d, y = jy
    if (m > 12) { m = 1; y++ } else if (m < 1) { m = 12; y-- }
    setM(m); setY(y)
  }
  const len = jalaliMonthLength(jy, jm)
  const start = weekdayIndex(jalaliToIso(jy, jm, 1))
  const cells: (number | null)[] = [...Array(start).fill(null), ...Array.from({length: len}, (_, i) => i + 1)]
  return (
    <Sheet title="انتخاب تاریخ" onClose={onClose}>
      <div className="cal-head">
        <button type="button" className="icon-btn" onClick={() => step(1)} aria-label="ماه بعد"><Icon n="back" /></button>
        <div className="cal-title">
          <select className="plain" value={jm} onChange={e => setM(+e.target.value)} aria-label="ماه">
            {MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
          </select>
          <button type="button" className="icon-btn sm" onClick={() => setY(jy - 1)} aria-label="سال قبل">−</button>
          <b>{toFa(jy)}</b>
          <button type="button" className="icon-btn sm" onClick={() => setY(jy + 1)} aria-label="سال بعد">+</button>
        </div>
        <button type="button" className="icon-btn" onClick={() => step(-1)} aria-label="ماه قبل"><Icon n="left" /></button>
      </div>
      <div className="cal-grid">
        {WEEKDAYS_SHORT.map((w, i) => <div key={w} className={'cal-wd' + (i === 6 ? ' fri' : '')}>{w}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={'e' + i} />
          const iso = jalaliToIso(jy, jm, d)
          return (
            <button type="button" key={iso} className={'cal-day' + (iso === value ? ' sel' : '') + (iso === today ? ' today' : '') + ((start + d - 1) % 7 === 6 ? ' fri' : '')} onClick={() => onPick(iso)}>
              {toFa(d)}
            </button>
          )
        })}
      </div>
      <div className="row gap mt">
        <button type="button" className="btn ghost" onClick={() => onPick(today)}>امروز</button>
        <button type="button" className="btn ghost" onClick={() => onPick(addDays(today, 1))}>فردا</button>
        <button type="button" className="btn ghost" onClick={() => onPick(addDays(today, 7))}>یک هفته بعد</button>
        {allowClear && <button type="button" className="btn ghost" onClick={() => onPick('')}>حذف تاریخ</button>}
      </div>
    </Sheet>
  )
}

/* ---------- اجزای نمایشی ---------- */
export function StatusBadge({status}: {status: Status}) {
  return <span className={'badge st-' + status}>{statusLabel(status)}</span>
}
export function Empty({title, text, action}: {title: string; text?: string; action?: ReactNode}) {
  return (
    <div className="empty">
      <b>{title}</b>
      {text && <p>{text}</p>}
      {action}
    </div>
  )
}

export function Page({title, back: backTo, actions, children}: {title: string; back?: string | boolean; actions?: ReactNode; children: ReactNode}) {
  return (
    <>
      <header className="top">
        <div className="top-in">
          {backTo ? (
            <button className="icon-btn light" onClick={() => back(typeof backTo === 'string' ? backTo : '/')} aria-label="بازگشت"><Icon n="back" /></button>
          ) : (
            <img src="./emblem.png" alt="" className="top-logo" />
          )}
          <h1>{title}</h1>
          <div className="top-actions">{actions}</div>
        </div>
        <div className="stitch" />
      </header>
      <main className="content">{children}</main>
    </>
  )
}

export function OrderRow({o}: {o: Order}) {
  const d = useData()
  const c = d.customerById(o.customerId)
  const bal = d.balanceOf(o)
  const active = isActive(o.status)
  const late = active && o.due < todayIso()
  return (
    <button className="card order-row" onClick={() => go('/orders/' + o.id)}>
      <div className="row between">
        <b>{c?.name ?? 'مشتری حذف‌شده'}</b>
        <StatusBadge status={o.status} />
      </div>
      <div className="muted">{o.garment}{o.qty > 1 ? ` × ${toFa(o.qty)}` : ''}{o.modelText ? ` — ${o.modelText}` : ''}</div>
      <div className="row between small">
        <span className={late ? 'bad' : ''}>تحویل: {fmtDate(o.due)}{active ? ` (${dueText(o.due)})` : ''}</span>
        <span className={bal > 0 ? 'bad' : 'good'}>{o.status === 'canceled' ? 'لغو شده' : bal > 0 ? `مانده ${fmtMoney(bal)}` : orderTotal(o) > 0 ? 'تسویه' : ''}</span>
      </div>
    </button>
  )
}

export function Avatar({name}: {name: string}) {
  return <span className="avatar" aria-hidden="true">{name.trim().charAt(0) || '؟'}</span>
}
