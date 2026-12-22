import {useMemo, useState} from 'react'
import {fmtMoney, toFa} from '../format'
import {fmtDate, todayIso} from '../jalali'
import {makeInvoicePdf, type InvoiceData} from '../pdf'
import {saveFile, shareFile} from '../files'
import {orderTotal, useData} from '../store'
import {Empty, Icon, Page, useUi} from '../ui'

export default function Invoice({id}: {id: number}) {
  const d = useData()
  const ui = useUi()
  const [busy, setBusy] = useState(false)
  const o = d.orderById(id)
  const c = d.customerById(o?.customerId)

  const inv: InvoiceData | null = useMemo(() => {
    if (!o) return null
    const total = orderTotal(o)
    const paid = d.paidOf(id)
    return {
      shopName: d.settings.shopName, shopPhone: d.settings.phone, shopAddress: d.settings.address, note: d.settings.invoiceNote,
      number: 'BD-' + toFa(String(id).padStart(4, '0')), date: todayIso(),
      customerName: c?.name ?? 'مشتری', customerPhone: c?.phone ?? '',
      garment: o.garment, model: o.modelText, qty: o.qty, unitPrice: o.unitPrice, total,
      payments: d.paymentsOf(id).map(p => ({date: p.date, label: p.kind === 'advance' ? 'پیش‌پرداخت' : 'پرداخت' + (p.note ? ' — ' + p.note : ''), amount: p.amount})),
      paid, balance: d.balanceOf(o), due: o.due, canceled: o.status === 'canceled'
    }
  }, [o, c, d, id])

  if (!o || !inv) return <Page title="فاکتور" back="/orders"><Empty title="سفارش پیدا نشد" /></Page>
  const fileName = `factor-${String(id).padStart(4, '0')}.pdf`
  const pdf = async (mode: 'save' | 'share') => {
    setBusy(true)
    try {
      const blob = await makeInvoicePdf(inv)
      if (mode === 'share') {
        if (!(await shareFile(blob, fileName))) { await saveFile(blob, fileName); ui.toast('اشتراک‌گذاری در این دستگاه نیست؛ فایل دانلود شد.') }
      } else {
        await saveFile(blob, fileName)
        ui.toast('فایل PDF آماده شد.')
      }
    } catch (e) {
      ui.toast((e as Error).message || 'ساخت PDF انجام نشد.', 'err')
    } finally { setBusy(false) }
  }

  return (
    <Page title={`فاکتور ${inv.number}`} back={'/orders/' + id}>
      <div className="row gap no-print">
        <button className="btn primary grow" disabled={busy} onClick={() => pdf('save')}><Icon n="download" size={20} /> دریافت PDF</button>
        <button className="btn teal grow" disabled={busy} onClick={() => pdf('share')}><Icon n="share" size={20} /> ارسال</button>
        <button className="btn ghost" onClick={() => window.print()} aria-label="چاپ"><Icon n="print" size={20} /></button>
      </div>
      <article className="invoice">
        <header>
          <div>
            <h2>{inv.shopName}</h2>
            {inv.shopPhone && <div>تلفن: <span dir="ltr">{toFa(inv.shopPhone)}</span></div>}
            {inv.shopAddress && <div>{inv.shopAddress}</div>}
          </div>
          <div className="inv-no"><b>{inv.canceled ? 'فاکتور (لغوشده)' : 'فاکتور'}</b><div>شمارهٔ {inv.number}</div></div>
        </header>
        <div className="inv-meta">
          <div><span>مشتری</span><b>{inv.customerName}</b>{inv.customerPhone && <div dir="ltr" className="r">{toFa(inv.customerPhone)}</div>}</div>
          <div><span>تاریخ فاکتور</span><b>{fmtDate(inv.date)}</b><div>تحویل: {fmtDate(inv.due)}</div></div>
        </div>
        <div className="tablewrap">
          <table>
            <thead><tr><th>شرح</th><th>تعداد</th><th>قیمت واحد</th><th>مبلغ</th></tr></thead>
            <tbody><tr><td><b>{inv.garment}</b>{inv.model && <div>{inv.model}</div>}</td><td>{toFa(inv.qty)}</td><td>{fmtMoney(inv.unitPrice)}</td><td><b>{fmtMoney(inv.total)}</b></td></tr></tbody>
          </table>
        </div>
        <div className="inv-sum">
          <div><span>جمع کل</span><b>{fmtMoney(inv.total)} تومان</b></div>
          <div><span>پرداخت‌شده</span><b className="good">{fmtMoney(inv.paid)} تومان</b></div>
          <div className="total"><span>{inv.balance > 0 ? 'مانده حساب' : 'تسویه‌شده'}</span><b className={inv.balance > 0 ? 'bad' : 'good'}>{fmtMoney(inv.balance)} تومان</b></div>
        </div>
        {inv.payments.length > 0 && (
          <div className="inv-pays">
            <b>پرداخت‌ها</b>
            {inv.payments.map((p, i) => <div key={i}><span>{fmtDate(p.date)} — {p.label}</span><b>{fmtMoney(p.amount)}</b></div>)}
          </div>
        )}
        {inv.note && <p className="inv-note">{inv.note}</p>}
        <footer><div>امضای مشتری</div><div>مهر و امضای کارگاه</div></footer>
      </article>
    </Page>
  )
}
