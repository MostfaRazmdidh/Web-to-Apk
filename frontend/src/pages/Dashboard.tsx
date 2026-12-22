import {fmtMoney, isActive, toFa} from '../format'
import {addDays, diffDays, fmtDateLong, isoToJalali, todayIso} from '../jalali'
import {go} from '../router'
import {useData} from '../store'
import {Empty, Icon, OrderRow, type IconName} from '../ui'

export default function Dashboard() {
  const d = useData()
  const today = todayIso()
  const [jy, jm] = isoToJalali(today)
  const inMonth = (iso: string) => { const [y, m] = isoToJalali(iso); return y === jy && m === jm }
  const active = d.orders.filter(o => isActive(o.status))
  const overdue = active.filter(o => o.due < today)
  const dueToday = active.filter(o => o.due === today)
  const dueTomorrow = active.filter(o => o.due === addDays(today, 1))
  const ready = active.filter(o => o.status === 'ready')
  const income = d.payments.filter(p => inMonth(p.date)).reduce((a, p) => a + p.amount, 0) + d.ledger.filter(l => l.type === 'income' && inMonth(l.date)).reduce((a, l) => a + l.amount, 0)
  const expense = d.ledger.filter(l => l.type === 'expense' && inMonth(l.date)).reduce((a, l) => a + l.amount, 0)
  const receivable = d.orders.reduce((a, o) => a + d.balanceOf(o), 0)
  const reminders = [...overdue, ...dueToday, ...dueTomorrow].sort((a, b) => a.due.localeCompare(b.due))
  const hasData = d.customers.length + d.orders.length > 0
  const lastBackup = d.settings.lastBackup
  const backupAge = lastBackup ? diffDays(lastBackup.slice(0, 10), today) : null
  const needBackup = hasData && (backupAge === null || backupAge >= 7)

  const quick: {label: string; icon: IconName; to: string}[] = [
    {label: 'مشتری جدید', icon: 'users', to: '/customers?new=1'},
    {label: 'ثبت اندازه', icon: 'ruler', to: '/measurements/new'},
    {label: 'سفارش جدید', icon: 'orders', to: '/orders/new'},
    {label: 'ثبت هزینه', icon: 'wallet', to: '/finance?add=expense'}
  ]
  const stats: {label: string; value: string; tone?: string; to: string}[] = [
    {label: 'سفارش فعال', value: toFa(active.length), to: '/orders'},
    {label: 'آماده تحویل', value: toFa(ready.length), tone: 'teal', to: '/orders?f=ready'},
    {label: 'تحویل امروز', value: toFa(dueToday.length), tone: dueToday.length ? 'brick' : '', to: '/calendar'},
    {label: 'عقب‌افتاده', value: toFa(overdue.length), tone: overdue.length ? 'brick' : '', to: '/orders?f=overdue'}
  ]

  return (
    <>
      <header className="hero">
        <div className="hero-in">
          <img src="./emblem.png" alt="" className="hero-logo" />
          <div>
            <h1>{d.settings.shopName}</h1>
            <p>{fmtDateLong(today)}</p>
          </div>
        </div>
        <div className="stitch" />
      </header>
      <main className="content">
        {needBackup && (
          <button className="notice" onClick={() => go('/settings')}>
            <Icon n="download" />
            <span>{backupAge === null ? 'هنوز از اطلاعات پشتیبان نگرفته‌اید.' : `${toFa(backupAge)} روز از آخرین پشتیبان‌گیری گذشته است.`} برای جلوگیری از گم شدن اطلاعات، پشتیبان بگیرید.</span>
          </button>
        )}

        <div className="quick">
          {quick.map(q => (
            <button key={q.to} className="quick-btn" onClick={() => go(q.to)}><Icon n={q.icon} size={26} />{q.label}</button>
          ))}
        </div>

        <div className="stats">
          {stats.map(s => (
            <button key={s.label} className={'stat ' + (s.tone ?? '')} onClick={() => go(s.to)}>
              <b>{s.value}</b><span>{s.label}</span>
            </button>
          ))}
        </div>

        <section className="card">
          <h2>حساب این ماه</h2>
          <div className="kv"><span>درآمد</span><b className="good">{fmtMoney(income)} تومان</b></div>
          <div className="kv"><span>هزینه</span><b className="bad">{fmtMoney(expense)} تومان</b></div>
          <div className="kv total"><span>سود</span><b className={income - expense < 0 ? 'bad' : ''}>{fmtMoney(income - expense)} تومان</b></div>
          <div className="kv"><span>طلب از مشتریان (همهٔ سفارش‌ها)</span><b>{fmtMoney(receivable)} تومان</b></div>
        </section>

        <h2 className="sec">یادآوری تحویل</h2>
        {reminders.length === 0 ? (
          <Empty title="موردی برای امروز و فردا نیست" text="سفارش‌های عقب‌افتاده و سفارش‌هایی که امروز یا فردا تحویل می‌شوند اینجا دیده می‌شوند." />
        ) : (
          reminders.map(o => <OrderRow key={o.id} o={o} />)
        )}
      </main>
    </>
  )
}
