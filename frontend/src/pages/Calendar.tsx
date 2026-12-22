import {useState} from 'react'
import {isActive, toFa} from '../format'
import {WEEKDAYS_SHORT, addDays, fmtDateLong, fmtMonth, isoToJalali, jalaliMonthLength, jalaliToIso, todayIso, weekdayIndex} from '../jalali'
import {go} from '../router'
import {useData} from '../store'
import {Empty, Icon, OrderRow, Page} from '../ui'

export default function Calendar() {
  const d = useData()
  const today = todayIso()
  const [ty, tm] = isoToJalali(today)
  const [jy, setY] = useState(ty)
  const [jm, setM] = useState(tm)
  const [sel, setSel] = useState(today)
  const step = (n: number) => {
    let m = jm + n, y = jy
    if (m > 12) { m = 1; y++ } else if (m < 1) { m = 12; y-- }
    setM(m); setY(y)
  }
  const len = jalaliMonthLength(jy, jm)
  const start = weekdayIndex(jalaliToIso(jy, jm, 1))
  const cells: (number | null)[] = [...Array(start).fill(null), ...Array.from({length: len}, (_, i) => i + 1)]
  const byDay = new Map<string, number>()
  for (const o of d.orders) if (o.status !== 'canceled') byDay.set(o.due, (byDay.get(o.due) ?? 0) + (isActive(o.status) ? 1 : 0))
  const dayOrders = d.orders.filter(o => o.due === sel && o.status !== 'canceled')
  const active = d.orders.filter(o => isActive(o.status))
  const groups = [
    {title: 'عقب‌افتاده', list: active.filter(o => o.due < today)},
    {title: 'امروز', list: active.filter(o => o.due === today)},
    {title: 'فردا', list: active.filter(o => o.due === addDays(today, 1))},
    {title: 'تا ۷ روز آینده', list: active.filter(o => o.due > addDays(today, 1) && o.due <= addDays(today, 7))}
  ].filter(g => g.list.length)

  return (
    <Page title="تقویم تحویل">
      <section className="card">
        <div className="cal-head">
          <button className="icon-btn" onClick={() => step(1)} aria-label="ماه بعد"><Icon n="back" /></button>
          <b className="cal-month">{fmtMonth(jy, jm)}</b>
          <button className="icon-btn" onClick={() => step(-1)} aria-label="ماه قبل"><Icon n="left" /></button>
        </div>
        <div className="cal-grid">
          {WEEKDAYS_SHORT.map((w, i) => <div key={w} className={'cal-wd' + (i === 6 ? ' fri' : '')}>{w}</div>)}
          {cells.map((n, i) => {
            if (!n) return <div key={'e' + i} />
            const iso = jalaliToIso(jy, jm, n)
            const cnt = byDay.get(iso) ?? 0
            const late = cnt > 0 && iso < today
            return (
              <button key={iso} className={'cal-day' + (iso === sel ? ' sel' : '') + (iso === today ? ' today' : '') + ((start + n - 1) % 7 === 6 ? ' fri' : '')} onClick={() => setSel(iso)}>
                {toFa(n)}
                {cnt > 0 && <i className={'dot' + (late ? ' late' : '')}>{toFa(cnt)}</i>}
              </button>
            )
          })}
        </div>
        <button className="btn ghost block mt" onClick={() => { setY(ty); setM(tm); setSel(today) }}>برگشت به امروز</button>
      </section>

      <div className="row between">
        <h2 className="sec">{fmtDateLong(sel)}</h2>
        <button className="btn teal" onClick={() => go('/orders/new?due=' + sel)}>سفارش برای این روز</button>
      </div>
      {dayOrders.length === 0 ? <Empty title="تحویلی در این روز نیست" /> : dayOrders.map(o => <OrderRow key={o.id} o={o} />)}

      <h2 className="sec">یادآوری‌ها</h2>
      {groups.length === 0 ? <Empty title="تحویل نزدیکی ندارید" /> : groups.map(g => (
        <div key={g.title}>
          <h3 className="sub">{g.title} ({toFa(g.list.length)})</h3>
          {g.list.map(o => <OrderRow key={o.id} o={o} />)}
        </div>
      ))}
    </Page>
  )
}
