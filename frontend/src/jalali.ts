// تبدیل تاریخ شمسی/میلادی و ابزارهای کار با تاریخ (همهٔ تاریخ‌ها در دیتابیس به‌صورت YYYY-MM-DD میلادی ذخیره می‌شوند)
import {toFa} from './format'

export const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
// هفته از شنبه شروع می‌شود
export const WEEKDAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']
export const WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج']

export function gregorianToJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
  const gy2 = gm > 2 ? gy + 1 : gy
  let days = 355666 + 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) + gd + gdm[gm - 1]
  let jy = -1595 + 33 * Math.floor(days / 12053)
  days %= 12053
  jy += 4 * Math.floor(days / 1461)
  days %= 1461
  if (days > 365) {
    jy += Math.floor((days - 1) / 365)
    days = (days - 1) % 365
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30)
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30)
  return [jy, jm, jd]
}

export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  jy += 1595
  let days = -355668 + 365 * jy + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186)
  let gy = 400 * Math.floor(days / 146097)
  days %= 146097
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524)
    days %= 36524
    if (days >= 365) days++
  }
  gy += 4 * Math.floor(days / 1461)
  days %= 1461
  if (days > 365) {
    gy += Math.floor((days - 1) / 365)
    days = (days - 1) % 365
  }
  let gd = days + 1
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0
  const sal = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  let gm = 0
  for (; gm < 13; gm++) {
    if (gd <= sal[gm]) break
    gd -= sal[gm]
  }
  return [gy, gm, gd]
}

const p2 = (n: number) => String(n).padStart(2, '0')
export const isoOf = (y: number, m: number, d: number) => `${y}-${p2(m)}-${p2(d)}`

export function isoToJalali(iso: string): [number, number, number] {
  const [y, m, d] = iso.split('-').map(Number)
  return gregorianToJalali(y, m, d)
}
export function jalaliToIso(jy: number, jm: number, jd: number): string {
  const [y, m, d] = jalaliToGregorian(jy, jm, jd)
  return isoOf(y, m, d)
}
export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31
  if (jm <= 11) return 30
  // اسفند: ۳۰ روز فقط در سال کبیسه
  const [, m2] = gregorianToJalali(...jalaliToGregorian(jy, 12, 30))
  return m2 === 12 ? 30 : 29
}

export function todayIso(): string {
  const n = new Date()
  return isoOf(n.getFullYear(), n.getMonth() + 1, n.getDate())
}
const utc = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
export function addDays(iso: string, n: number): string {
  const t = new Date(utc(iso) + n * 86400000)
  return isoOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}
export const diffDays = (from: string, to: string) => Math.round((utc(to) - utc(from)) / 86400000)

/** شمارهٔ روز هفته با شروع از شنبه = ۰ */
export function weekdayIndex(iso: string): number {
  return (new Date(utc(iso)).getUTCDay() + 1) % 7
}

export function fmtDate(iso?: string): string {
  if (!iso) return '—'
  const [y, m, d] = isoToJalali(iso)
  return toFa(`${y}/${p2(m)}/${p2(d)}`)
}
export function fmtDateLong(iso?: string): string {
  if (!iso) return '—'
  const [y, m, d] = isoToJalali(iso)
  return `${WEEKDAYS[weekdayIndex(iso)]} ${toFa(d)} ${MONTHS[m - 1]} ${toFa(y)}`
}
export function fmtMonth(jy: number, jm: number) {
  return `${MONTHS[jm - 1]} ${toFa(jy)}`
}
/** «امروز»، «فردا»، «۳ روز دیگر»، «۲ روز تأخیر» */
export function dueText(iso: string, today = todayIso()): string {
  const n = diffDays(today, iso)
  if (n === 0) return 'امروز'
  if (n === 1) return 'فردا'
  if (n === -1) return 'دیروز'
  return n > 0 ? `${toFa(n)} روز دیگر` : `${toFa(-n)} روز تأخیر`
}
