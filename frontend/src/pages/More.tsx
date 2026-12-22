import {go} from '../router'
import {Icon, Page, type IconName} from '../ui'

const ITEMS: {to: string; label: string; text: string; icon: IconName}[] = [
  {to: '/finance', label: 'درآمد و هزینه', text: 'حساب ماهانه و سالانه، ثبت هزینه‌ها', icon: 'wallet'},
  {to: '/gallery', label: 'گالری مدل‌ها', text: 'عکس مدل‌های لباس و اتصال به سفارش', icon: 'image'},
  {to: '/settings', label: 'پشتیبان و تنظیمات', text: 'فایل پشتیبان، بازیابی، اطلاعات فاکتور', icon: 'download'}
]
export default function More() {
  return (
    <Page title="بیشتر">
      {ITEMS.map(i => (
        <button key={i.to} className="card more-item" onClick={() => go(i.to)}>
          <span className="more-icon"><Icon n={i.icon} size={26} /></span>
          <div className="grow"><b>{i.label}</b><div className="muted small">{i.text}</div></div>
          <Icon n="left" />
        </button>
      ))}
    </Page>
  )
}
