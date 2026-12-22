import {useEffect, type ReactElement} from 'react'
import {isActive, toFa} from './format'
import {todayIso} from './jalali'
import {go, useRoute} from './router'
import {useData} from './store'
import {Icon, type IconName} from './ui'
import Calendar from './pages/Calendar'
import Dashboard from './pages/Dashboard'
import Finance from './pages/Finance'
import Invoice from './pages/Invoice'
import More from './pages/More'
import Settings from './pages/Settings'
import {CustomerDetail, Customers} from './pages/Customers'
import {Gallery, ModelView} from './pages/Gallery'
import {MeasurementForm, MeasurementList, MeasurementView} from './pages/Measurements'
import {OrderDetail, OrderForm, OrderList} from './pages/Orders'

const NAV: {to: string; label: string; icon: IconName; match: RegExp}[] = [
  {to: '/', label: 'خانه', icon: 'home', match: /^\/$/},
  {to: '/customers', label: 'مشتریان', icon: 'users', match: /^\/customers/},
  {to: '/measurements', label: 'اندازه‌ها', icon: 'ruler', match: /^\/measurements/},
  {to: '/orders', label: 'سفارش‌ها', icon: 'orders', match: /^\/orders/},
  {to: '/calendar', label: 'تقویم', icon: 'calendar', match: /^\/calendar/},
  {to: '/more', label: 'بیشتر', icon: 'menu', match: /^\/(more|finance|gallery|settings)/}
]

function NotFound() {
  useEffect(() => go('/', true), [])
  return null
}

function renderRoute(path: string): ReactElement {
  const m = (re: RegExp) => path.match(re)
  let r: RegExpMatchArray | null
  if (path === '/') return <Dashboard />
  if (path === '/customers') return <Customers />
  if ((r = m(/^\/customers\/(\d+)$/))) return <CustomerDetail key={r[1]} id={+r[1]} />
  if (path === '/measurements') return <MeasurementList />
  if (path === '/measurements/new') return <MeasurementFormRoute />
  if ((r = m(/^\/measurements\/(\d+)$/))) return <MeasurementView key={r[1]} id={+r[1]} />
  if ((r = m(/^\/measurements\/(\d+)\/edit$/))) return <MeasurementForm key={'e' + r[1]} id={+r[1]} />
  if (path === '/orders') return <OrderList />
  if (path === '/orders/new') return <OrderForm key="new" />
  if ((r = m(/^\/orders\/(\d+)$/))) return <OrderDetail key={r[1]} id={+r[1]} />
  if ((r = m(/^\/orders\/(\d+)\/edit$/))) return <OrderForm key={'e' + r[1]} id={+r[1]} />
  if ((r = m(/^\/orders\/(\d+)\/invoice$/))) return <Invoice key={r[1]} id={+r[1]} />
  if (path === '/calendar') return <Calendar />
  if (path === '/finance') return <Finance />
  if (path === '/gallery') return <Gallery />
  if ((r = m(/^\/gallery\/(\d+)$/))) return <ModelView key={r[1]} id={+r[1]} />
  if (path === '/more') return <More />
  if (path === '/settings') return <Settings />
  return <NotFound />
}

function MeasurementFormRoute() {
  const {query} = useRoute()
  const c = Number(query.get('customer')) || undefined
  return <MeasurementForm key={'n' + c} customerId={c} />
}

export default function App() {
  const {path} = useRoute()
  const d = useData()

  useEffect(() => { window.scrollTo(0, 0) }, [path])

  // اعلان تحویل‌های امروز (روزی یک‌بار، هنگام باز شدن برنامه)
  const {notify, lastNotify} = d.settings
  useEffect(() => {
    const today = todayIso()
    if (!notify || lastNotify === today || !('Notification' in window) || Notification.permission !== 'granted') return
    const due = d.orders.filter(o => isActive(o.status) && o.due <= today)
    if (due.length === 0) return
    const late = due.filter(o => o.due < today).length
    const body = `${toFa(due.length - late)} سفارش امروز تحویل است` + (late ? ` و ${toFa(late)} سفارش عقب‌افتاده دارید.` : '.')
    navigator.serviceWorker?.ready.then(reg => reg.showNotification('بلوجی دوزی', {body, icon: './icon-192.png', lang: 'fa', dir: 'rtl'})).catch(() => {})
    d.saveSettings({lastNotify: today})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notify, lastNotify])

  return (
    <div className="app">
      <div className="screen">{renderRoute(path)}</div>
      <nav className="tabbar no-print" aria-label="منوی اصلی">
        {NAV.map(n => (
          <button key={n.to} className={n.match.test(path) ? 'on' : ''} onClick={() => go(n.to)} aria-current={n.match.test(path) ? 'page' : undefined}>
            <Icon n={n.icon} size={24} />
            <span>{n.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
