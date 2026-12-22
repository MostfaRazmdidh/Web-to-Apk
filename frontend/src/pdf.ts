// ساخت فایل PDF واقعی از فاکتور، کاملاً آفلاین و بدون کتابخانهٔ خارجی
import {fmtMoney, toFa} from './format'
import {fmtDate} from './jalali'

export interface InvoiceData {
  shopName: string; shopPhone: string; shopAddress: string; note: string
  number: string; date: string
  customerName: string; customerPhone: string
  garment: string; model: string; qty: number; unitPrice: number; total: number
  payments: {date: string; label: string; amount: number}[]
  paid: number; balance: number; due: string; canceled: boolean
}

const W = 1240, H = 1754 // A4 با ۱۵۰ نقطه در اینچ
const INK = '#3a2018', BRICK = '#b3472a', TEAL = '#1f7a78', SAND = '#d8c19a', DARK = '#331408', CREAM = '#f5e1c0'

export async function renderInvoiceCanvas(inv: InvoiceData): Promise<HTMLCanvasElement> {
  try { await Promise.all([document.fonts.load('400 24px Vazirmatn'), document.fonts.load('700 24px Vazirmatn')]) } catch { /* فونت جایگزین */ }
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')!
  g.direction = 'rtl'
  g.textBaseline = 'alphabetic'
  const R = W - 90, L = 90
  const font = (w: number, s: number) => (g.font = `${w} ${s}px Vazirmatn, Tahoma, sans-serif`)
  const text = (t: string, x: number, y: number, o: {w?: number; s?: number; color?: string; align?: CanvasTextAlign} = {}) => {
    font(o.w ?? 400, o.s ?? 28); g.fillStyle = o.color ?? INK; g.textAlign = o.align ?? 'right'; g.fillText(t, x, y)
  }
  const wrap = (t: string, maxW: number, s: number, w = 400): string[] => {
    font(w, s)
    const words = t.split(/\s+/); const lines: string[] = []; let cur = ''
    for (const word of words) {
      const next = cur ? cur + ' ' + word : word
      if (g.measureText(next).width > maxW && cur) { lines.push(cur); cur = word } else cur = next
    }
    if (cur) lines.push(cur)
    return lines.length ? lines : ['']
  }

  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H)
  // سربرگ
  g.fillStyle = DARK; g.fillRect(0, 0, W, 190)
  const sq = 10, rows = [1, 3, 5, 3, 1]
  for (let x = 0; x < W; x += 70) {
    rows.forEach((n, r) => { for (let i = 0; i < n; i++) { g.fillStyle = r === 2 && i === 2 ? CREAM : (r + i) % 2 ? TEAL : BRICK; g.fillRect(x + 25 + (i - (n - 1) / 2) * sq * 2, 170 + r * sq - 10, sq, sq) } })
  }
  text(inv.shopName, R, 85, {w: 700, s: 52, color: CREAM})
  const sub = [inv.shopPhone && `تلفن: ${toFa(inv.shopPhone)}`, inv.shopAddress].filter(Boolean).join('   |   ')
  if (sub) text(sub, R, 135, {s: 26, color: SAND})
  text(inv.canceled ? 'فاکتور (لغوشده)' : 'فاکتور', L, 85, {w: 700, s: 44, color: CREAM, align: 'left'})
  text(`شمارهٔ ${inv.number}`, L, 135, {s: 28, color: SAND, align: 'left'})

  // مشخصات
  let y = 270
  text('مشتری', R, y, {s: 24, color: BRICK, w: 700}); text('تاریخ فاکتور', 620, y, {s: 24, color: BRICK, w: 700})
  y += 46
  text(inv.customerName, R, y, {w: 700, s: 34}); text(fmtDate(inv.date), 620, y, {w: 700, s: 34})
  y += 44
  if (inv.customerPhone) text(toFa(inv.customerPhone), R, y, {s: 28}); text(`تحویل: ${fmtDate(inv.due)}`, 620, y, {s: 28})
  y += 40
  g.strokeStyle = SAND; g.lineWidth = 2; g.beginPath(); g.moveTo(L, y); g.lineTo(R, y); g.stroke()

  // جدول اقلام
  y += 40
  const cols = {desc: R - 10, qty: 640, unit: 500, sum: 330} // لبهٔ راست هر ستون
  g.fillStyle = DARK; g.fillRect(L, y, R - L, 60)
  text('شرح', cols.desc, y + 41, {w: 700, s: 28, color: CREAM}); text('تعداد', cols.qty, y + 41, {w: 700, s: 28, color: CREAM})
  text('قیمت واحد', cols.unit, y + 41, {w: 700, s: 28, color: CREAM}); text('مبلغ (تومان)', cols.sum, y + 41, {w: 700, s: 28, color: CREAM})
  y += 60
  const desc = [inv.garment, inv.model].filter(Boolean).join(' — ')
  const lines = wrap(desc, cols.desc - 660, 30, 700)
  const rowH = Math.max(84, lines.length * 42 + 34)
  g.fillStyle = '#faf3e4'; g.fillRect(L, y, R - L, rowH)
  lines.forEach((ln, i) => text(ln, cols.desc, y + 52 + i * 42, {w: 700, s: 30}))
  text(toFa(inv.qty), cols.qty, y + 52, {s: 30}); text(fmtMoney(inv.unitPrice), cols.unit, y + 52, {s: 30}); text(fmtMoney(inv.total), cols.sum, y + 52, {w: 700, s: 30})
  y += rowH + 40

  // خلاصهٔ حساب
  const box = (label: string, val: string, color: string, bold = false) => {
    text(label, R, y, {s: 30, w: bold ? 700 : 400}); text(`${val} تومان`, L, y, {s: 32, w: 700, color, align: 'left'}); y += 58
  }
  g.strokeStyle = SAND; g.beginPath(); g.moveTo(L, y - 36); g.lineTo(R, y - 36); g.stroke()
  box('جمع کل', fmtMoney(inv.total), INK, true)
  box('پرداخت‌شده', fmtMoney(inv.paid), TEAL)
  box(inv.balance > 0 ? 'مانده حساب' : 'تسویه‌شده', fmtMoney(inv.balance), inv.balance > 0 ? BRICK : TEAL, true)

  // پرداخت‌ها
  if (inv.payments.length) {
    y += 20
    text('پرداخت‌ها', R, y, {w: 700, s: 30, color: BRICK}); y += 20
    const max = 12
    inv.payments.slice(0, max).forEach(p => {
      y += 48
      text(fmtDate(p.date), R, y, {s: 28}); text(p.label, R - 230, y, {s: 28}); text(`${fmtMoney(p.amount)} تومان`, L, y, {s: 28, w: 700, align: 'left'})
      g.strokeStyle = '#eadfc8'; g.lineWidth = 1; g.beginPath(); g.moveTo(L, y + 16); g.lineTo(R, y + 16); g.stroke()
    })
    if (inv.payments.length > max) { y += 48; text(`و ${toFa(inv.payments.length - max)} پرداخت دیگر`, R, y, {s: 26, color: SAND}) }
  }

  if (inv.note) { y = Math.max(y + 70, 1380); wrap(inv.note, R - L, 28).forEach((ln, i) => text(ln, R, y + i * 40, {s: 28, color: '#7a5a48'})) }
  // امضا
  g.strokeStyle = INK; g.lineWidth = 2
  g.beginPath(); g.moveTo(R - 320, 1620); g.lineTo(R, 1620); g.moveTo(L, 1620); g.lineTo(L + 320, 1620); g.stroke()
  text('امضای مشتری', R - 160, 1660, {s: 24, align: 'center', color: '#7a5a48'}); text('مهر و امضای کارگاه', L + 160, 1660, {s: 24, align: 'center', color: '#7a5a48'})
  return c
}

function jpegToPdf(jpeg: Uint8Array, w: number, h: number): Blob {
  const PW = 595.28, PH = 841.89
  const enc = new TextEncoder()
  const parts: BlobPart[] = []
  const off: number[] = []
  let len = 0
  const push = (b: string | Uint8Array) => { const u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u as BlobPart); len += u.length }
  push('%PDF-1.4\n')
  off[1] = len; push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  off[2] = len; push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n')
  off[3] = len; push(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`)
  off[4] = len; push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`)
  push(jpeg); push('\nendstream\nendobj\n')
  const content = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`
  off[5] = len; push(`5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`)
  const xref = len
  push('xref\n0 6\n0000000000 65535 f \n' + [1, 2, 3, 4, 5].map(i => String(off[i]).padStart(10, '0') + ' 00000 n \n').join(''))
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`)
  return new Blob(parts, {type: 'application/pdf'})
}

export async function makeInvoicePdf(inv: InvoiceData): Promise<Blob> {
  const canvas = await renderInvoiceCanvas(inv)
  const jpg = await new Promise<Blob>((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('ساخت PDF ممکن نشد.'))), 'image/jpeg', 0.92))
  return jpegToPdf(new Uint8Array(await jpg.arrayBuffer()), canvas.width, canvas.height)
}
