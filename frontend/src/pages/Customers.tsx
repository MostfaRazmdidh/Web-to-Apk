import {useEffect, useState} from 'react'
import type {Customer} from '../db'
import {cleanPhone, fmtMoney, isActive, toEn, toFa} from '../format'
import {todayIso} from '../jalali'
import {back, go, useRoute} from '../router'
import {useData} from '../store'
import {Avatar, Empty, Field, Icon, OrderRow, Page, Sheet, useUi} from '../ui'
import {fmtDate} from '../jalali'
import {fmtNum, MEASURE_FIELDS} from '../format'

/** فرم افزودن/ویرایش مشتری (در چند صفحه استفاده می‌شود) */
export function CustomerSheet({customer, onClose, onSaved}: {customer?: Customer; onClose: () => void; onSaved?: (id: number) => void}) {
  const d = useData()
  const ui = useUi()
  const [name, setName] = useState(customer?.name ?? '')
  const [phone, setPhone] = useState(customer?.phone ?? '')
  const [address, setAddress] = useState(customer?.address ?? '')
  const [note, setNote] = useState(customer?.note ?? '')
  const [err, setErr] = useState('')
  const save = async () => {
    if (!name.trim()) return setErr('نام مشتری را بنویسید.')
    const p = cleanPhone(phone)
    if (p && !/^(\+98|0)?9\d{9}$|^0\d{10}$/.test(p) && p.length < 7) return setErr('شمارهٔ تلفن درست نیست.')
    const same = d.customers.find(c => c.id !== customer?.id && c.name.trim() === name.trim() && (c.phone === p || (!c.phone && !p)))
    if (same && !(await ui.confirm({message: `مشتری «${same.name}» با همین مشخصات قبلاً ثبت شده است. باز هم ثبت شود؟`, okText: 'ثبت شود'}))) return
    const id = await d.saveCustomer({...(customer ?? {created: new Date().toISOString()}), name: name.trim(), phone: p, address: address.trim(), note: note.trim()} as Customer)
    ui.toast(customer ? 'تغییرات ذخیره شد.' : 'مشتری ثبت شد.')
    onSaved?.(id)
    onClose()
  }
  return (
    <Sheet title={customer ? 'ویرایش مشتری' : 'مشتری جدید'} onClose={onClose}>
      <Field label="نام و نام خانوادگی" error={err && !name.trim() ? err : ''}><input className="input" value={name} onChange={e => setName(e.target.value)} autoFocus /></Field>
      <Field label="شمارهٔ تماس" error={err && name.trim() ? err : ''}><input className="input" dir="ltr" inputMode="tel" placeholder="09123456789" value={phone} onChange={e => setPhone(e.target.value)} /></Field>
      <Field label="نشانی (اختیاری)"><input className="input" value={address} onChange={e => setAddress(e.target.value)} /></Field>
      <Field label="یادداشت (اختیاری)"><textarea className="input" rows={2} value={note} onChange={e => setNote(e.target.value)} /></Field>
      <button className="btn primary block" onClick={save}>ذخیره</button>
    </Sheet>
  )
}

export function Customers() {
  const d = useData()
  const {query} = useRoute()
  const [find, setFind] = useState('')
  const [adding, setAdding] = useState(query.get('new') === '1')
  useEffect(() => { if (query.get('new') === '1') setAdding(true) }, [query])
  const q = toEn(find.trim())
  const list = d.customers
    .filter(c => !q || c.name.includes(q) || toEn(c.phone).includes(q))
    .sort((a, b) => a.name.localeCompare(b.name, 'fa'))
  const close = () => { setAdding(false); if (location.hash.includes('new=1')) go('/customers', true) }
  return (
    <Page title="مشتریان">
      <div className="search"><Icon n="search" size={20} /><input placeholder="جستجوی نام یا شماره" value={find} onChange={e => setFind(e.target.value)} /></div>
      {d.customers.length === 0 && <Empty title="هنوز مشتری ثبت نشده" text="با دکمهٔ «+» اولین مشتری را اضافه کنید." />}
      {d.customers.length > 0 && list.length === 0 && <Empty title="مشتری‌ای پیدا نشد" />}
      {list.map(c => {
        const orders = d.orders.filter(o => o.customerId === c.id)
        const owed = orders.reduce((a, o) => a + d.balanceOf(o), 0)
        const act = orders.filter(o => isActive(o.status)).length
        return (
          <button key={c.id} className="card person" onClick={() => go('/customers/' + c.id)}>
            <Avatar name={c.name} />
            <div className="grow">
              <b>{c.name}</b>
              <div className="muted small" dir="ltr" style={{textAlign: 'right'}}>{c.phone ? toFa(c.phone) : ''}</div>
            </div>
            <div className="small end">
              {act > 0 && <div>{toFa(act)} سفارش فعال</div>}
              {owed > 0 && <div className="bad">بدهکار: {fmtMoney(owed)}</div>}
            </div>
          </button>
        )
      })}
      <button className="fab" onClick={() => setAdding(true)} aria-label="مشتری جدید"><Icon n="plus" size={28} /></button>
      {adding && <CustomerSheet onClose={close} onSaved={id => go('/customers/' + id)} />}
    </Page>
  )
}

export function CustomerDetail({id}: {id: number}) {
  const d = useData()
  const ui = useUi()
  const [editing, setEditing] = useState(false)
  const c = d.customerById(id)
  if (!c) return <Page title="مشتری" back="/customers"><Empty title="این مشتری پیدا نشد" /></Page>
  const orders = d.orders.filter(o => o.customerId === id).sort((a, b) => b.created.localeCompare(a.created))
  const ms = d.measurements.filter(m => m.customerId === id).sort((a, b) => b.date.localeCompare(a.date) || (b.id as number) - (a.id as number))
  const total = orders.filter(o => o.status !== 'canceled').reduce((a, o) => a + o.qty * o.unitPrice, 0)
  const owed = orders.reduce((a, o) => a + d.balanceOf(o), 0)
  const remove = async () => {
    const ok = await ui.confirm({
      title: 'حذف مشتری', danger: true, okText: 'حذف همه',
      message: `«${c.name}» همراه با ${toFa(orders.length)} سفارش، پرداخت‌ها و ${toFa(ms.length)} ثبت اندازه برای همیشه حذف می‌شود. ادامه می‌دهید؟`
    })
    if (!ok) return
    await d.deleteCustomer(id)
    ui.toast('مشتری حذف شد.')
    back('/customers')
  }
  return (
    <Page title={c.name} back="/customers" actions={<button className="icon-btn light" onClick={() => setEditing(true)} aria-label="ویرایش"><Icon n="edit" /></button>}>
      <section className="card">
        {c.phone && <div className="kv"><span>تلفن</span><a href={'tel:' + c.phone} dir="ltr" className="link"><Icon n="phone" size={18} /> {toFa(c.phone)}</a></div>}
        {c.address && <div className="kv"><span>نشانی</span><b>{c.address}</b></div>}
        {c.note && <div className="kv"><span>یادداشت</span><b>{c.note}</b></div>}
        <div className="kv"><span>جمع سفارش‌ها</span><b>{fmtMoney(total)} تومان</b></div>
        <div className="kv total"><span>مانده بدهی</span><b className={owed > 0 ? 'bad' : 'good'}>{fmtMoney(owed)} تومان</b></div>
      </section>
      <div className="row gap">
        <button className="btn primary grow" onClick={() => go('/orders/new?customer=' + id)}>سفارش جدید</button>
        <button className="btn teal grow" onClick={() => go('/measurements/new?customer=' + id)}>ثبت اندازه</button>
      </div>

      <h2 className="sec">سفارش‌ها ({toFa(orders.length)})</h2>
      {orders.length === 0 ? <Empty title="سفارشی ثبت نشده" /> : orders.map(o => <OrderRow key={o.id} o={o} />)}

      <h2 className="sec">اندازه‌ها ({toFa(ms.length)})</h2>
      {ms.length === 0 ? <Empty title="اندازه‌ای ثبت نشده" /> : ms.map(m => (
        <button key={m.id} className="card" onClick={() => go('/measurements/' + m.id)}>
          <div className="row between"><b>{fmtDate(m.date)}</b><span className="muted small">{toFa(Object.keys(m.data).length)} اندازه</span></div>
          <div className="muted small">{MEASURE_FIELDS.filter(f => m.data[f] != null).slice(0, 4).map(f => `${f}: ${fmtNum(m.data[f])}`).join('،  ')}…</div>
        </button>
      ))}
      <button className="btn danger-ghost block mt" onClick={remove}><Icon n="trash" size={18} /> حذف مشتری</button>
      {editing && <CustomerSheet customer={c} onClose={() => setEditing(false)} />}
    </Page>
  )
}
