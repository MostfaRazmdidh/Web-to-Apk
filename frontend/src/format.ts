// اعداد فارسی، مبلغ و ثابت‌های برنامه
export const toFa = (v: string | number) => String(v).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d])
export const toEn = (s: string) =>
  s.replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))

/** هر ورودی عددی (فارسی/عربی/انگلیسی، با جداکننده) را به عدد تبدیل می‌کند */
export function parseNum(s: string | number | undefined | null): number {
  if (typeof s === 'number') return Number.isFinite(s) ? s : 0
  if (!s) return 0
  const t = toEn(s).replace(/[٬,،\s]/g, '').replace(/٫/g, '.')
  const n = parseFloat(t)
  return Number.isFinite(n) ? n : 0
}
const group = (n: number) => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '٬')
export const fmtMoney = (n: number) => (n < 0 ? '−' : '') + toFa(group(n))
export const fmtNum = (n: number) => toFa(String(n)).replace('.', '٫')
export const cleanPhone = (s: string) => toEn(s).replace(/[^\d+]/g, '')

export type Status = 'pending' | 'sewing' | 'fitting' | 'ready' | 'delivered' | 'canceled'
export const STATUSES: {key: Status; label: string}[] = [
  {key: 'pending', label: 'در انتظار شروع'},
  {key: 'sewing', label: 'در حال دوخت'},
  {key: 'fitting', label: 'پرو'},
  {key: 'ready', label: 'آماده تحویل'},
  {key: 'delivered', label: 'تحویل‌شده'},
  {key: 'canceled', label: 'لغوشده'}
]
export const statusLabel = (s: Status) => STATUSES.find(x => x.key === s)?.label ?? s
export const isActive = (s: Status) => s !== 'delivered' && s !== 'canceled'

export const MEASURE_FIELDS = [
  'سرشانه', 'کارور', 'حلقه آستین', 'فاصله سینه', 'بلندی سینه', 'دورسینه', 'دورکمر', 'دورباسن',
  'قدسینه', 'بالاتنه جلو', 'بالاتنه پشت', 'قد لباس', 'قد آستین', 'قد شلوار',
  'دور بازو', 'دور مچ', 'دور گردن', 'دور ران', 'پاچه شلوار', 'قد دامن'
]
export const GARMENTS = ['پیراهن بلوچی', 'شلوار بلوچی', 'ست پیراهن و شلوار', 'پیراهن مجلسی', 'دامن', 'روسری و چادر', 'مانتو', 'لباس بچگانه', 'تعمیر و اصلاح']
export const EXPENSE_CATS = ['پارچه', 'نخ و سوزن و ملزومات', 'اجاره', 'حقوق و دستمزد', 'حمل و نقل', 'قبض و شارژ', 'متفرقه']
export const INCOME_CATS = ['فروش پارچه و ملزومات', 'دوخت متفرقه', 'سایر']
