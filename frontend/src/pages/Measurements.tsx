import {useMemo, useState} from 'react'
import type {Measurement} from '../db'
import {fmtNum, MEASURE_FIELDS, parseNum, toEn, toFa} from '../format'
import {fmtDate, todayIso} from '../jalali'
import {back, go} from '../router'
import {useData} from '../store'
import {DateField, DecimalInput, Empty, Field, Icon, Page, useUi} from '../ui'
import {CustomerSheet} from './Customers'

export function MeasurementList() {
  const d = useData()
  const [find, setFind] = useState('')
  const q = toEn(find.trim())
  const rows = d.measurements
    .map(m => ({m, c: d.customerById(m.customerId)}))
    .filter(({c}) => !q || (c && (c.name.includes(q) || toEn(c.phone).includes(q))))
    .sort((a, b) => b.m.date.localeCompare(a.m.date) || (b.m.id as number) - (a.m.id as number))
  return (
    <Page title="اندازه‌ها">
      <div className="search"><Icon n="search" size={20} /><input placeholder="جستجوی نام مشتری" value={find} onChange={e => setFind(e.target.value)} /></div>
      {d.measurements.length === 0 && <Empty title="هنوز اندازه‌ای ثبت نشده" text="با دکمهٔ «+» اندازهٔ اولین مشتری را ثبت کنید." />}
      {rows.map(({m, c}) => (
        <button key={m.id} className="card" onClick={() => go('/measurements/' + m.id)}>
          <div className="row between"><b>{c?.name ?? 'مشتری حذف‌شده'}</b><span className="muted small">{fmtDate(m.date)}</span></div>
          <div className="muted small">{MEASURE_FIELDS.filter(f => m.data[f] != null).slice(0, 5).map(f => `${f}: ${fmtNum(m.data[f])}`).join('،  ')}</div>
        </button>
      ))}
      <button className="fab" onClick={() => go('/measurements/new')} aria-label="ثبت اندازهٔ جدید"><Icon n="plus" size={28} /></button>
    </Page>
  )
}

export function MeasurementView({id}: {id: number}) {
  const d = useData()
  const ui = useUi()
  const m = d.measurements.find(x => x.id === id)
  if (!m) return <Page title="اندازه" back="/measurements"><Empty title="این ثبت پیدا نشد" /></Page>
  const c = d.customerById(m.customerId)
  const remove = async () => {
    if (!(await ui.confirm({title: 'حذف اندازه', message: 'این ثبت اندازه حذف شود؟', danger: true, okText: 'حذف'}))) return
    await d.deleteMeasurement(id)
    ui.toast('اندازه حذف شد.')
    back('/measurements')
  }
  const used = d.orders.filter(o => o.measurementId === id)
  return (
    <Page title={c?.name ?? 'اندازه'} back="/measurements" actions={<button className="icon-btn light" onClick={() => go(`/measurements/${id}/edit`)} aria-label="ویرایش"><Icon n="edit" /></button>}>
      <section className="card">
        <div className="kv"><span>تاریخ</span><b>{fmtDate(m.date)}</b></div>
        {c && <div className="kv"><span>مشتری</span><button className="link" onClick={() => go('/customers/' + c.id)}>{c.name}</button></div>}
        {m.note && <div className="kv"><span>یادداشت</span><b>{m.note}</b></div>}
        {used.length > 0 && <div className="kv"><span>استفاده‌شده در</span><b>{toFa(used.length)} سفارش</b></div>}
      </section>
      <section className="card">
        <h2>اندازه‌ها (سانتی‌متر)</h2>
        <div className="mgrid">
          {MEASURE_FIELDS.filter(f => m.data[f] != null).map(f => <div key={f} className="mcell"><span>{f}</span><b>{fmtNum(m.data[f])}</b></div>)}
        </div>
      </section>
      <div className="row gap">
        <button className="btn primary grow" onClick={() => go('/orders/new?customer=' + m.customerId + '&measurement=' + id)}>سفارش با این اندازه</button>
        <button className="btn teal grow" onClick={() => go('/measurements/new?customer=' + m.customerId)}>اندازهٔ جدید</button>
      </div>
      <button className="btn danger-ghost block mt" onClick={remove}><Icon n="trash" size={18} /> حذف این ثبت</button>
    </Page>
  )
}

export function MeasurementForm({id, customerId}: {id?: number; customerId?: number}) {
  const d = useData()
  const ui = useUi()
  const existing = id ? d.measurements.find(m => m.id === id) : undefined
  const [cid, setCid] = useState<number | ''>(existing?.customerId ?? customerId ?? '')
  const [date, setDate] = useState(existing?.date ?? todayIso())
  const [note, setNote] = useState(existing?.note ?? '')
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(MEASURE_FIELDS.map(f => [f, existing?.data[f] != null ? String(existing.data[f]) : ''])))
  const [err, setErr] = useState('')
  const [newCustomer, setNewCustomer] = useState(false)
  const customers = useMemo(() => d.customers.slice().sort((a, b) => a.name.localeCompare(b.name, 'fa')), [d.customers])
  const last = cid ? d.measurements.filter(m => m.customerId === cid && m.id !== id).sort((a, b) => b.date.localeCompare(a.date) || (b.id as number) - (a.id as number))[0] : undefined

  const copyLast = () => {
    if (!last) return
    setVals(Object.fromEntries(MEASURE_FIELDS.map(f => [f, last.data[f] != null ? String(last.data[f]) : ''])))
    ui.toast('اندازه‌های قبلی کپی شد؛ فقط موارد تغییرکرده را اصلاح کنید.')
  }
  const save = async () => {
    if (!cid) return setErr('مشتری را انتخاب کنید.')
    const data: Record<string, number> = {}
    for (const f of MEASURE_FIELDS) {
      if (vals[f].trim() === '') continue
      const n = parseNum(vals[f])
      if (n <= 0 || n > 400) return setErr(`مقدار «${f}» درست نیست.`)
      data[f] = n
    }
    if (Object.keys(data).length === 0) return setErr('دست‌کم یک اندازه وارد کنید.')
    const rec: Measurement = {...(existing ?? {created: new Date().toISOString()}), customerId: cid, date, data, note: note.trim()}
    const newId = await d.saveMeasurement(rec)
    ui.toast('اندازه ذخیره شد.')
    go('/measurements/' + newId, true)
  }
  return (
    <Page title={existing ? 'ویرایش اندازه' : 'ثبت اندازه'} back="/measurements">
      <Field label="مشتری" error={err && !cid ? err : ''}>
        <div className="row gap">
          <select className="input grow" value={cid} onChange={e => setCid(e.target.value ? +e.target.value : '')}>
            <option value="">انتخاب مشتری…</option>
            {customers.map(c => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` (${toFa(c.phone)})` : ''}</option>)}
          </select>
          <button type="button" className="btn ghost" onClick={() => setNewCustomer(true)}>مشتری جدید</button>
        </div>
      </Field>
      <Field label="تاریخ ثبت"><DateField value={date} onChange={setDate} /></Field>
      {last && !existing && <button type="button" className="btn ghost block" onClick={copyLast}>پر کردن از آخرین اندازه ({fmtDate(last.date)})</button>}
      <h2 className="sec">اندازه‌ها (سانتی‌متر)</h2>
      <div className="mform">
        {MEASURE_FIELDS.map(f => (
          <Field key={f} label={f}><DecimalInput value={vals[f]} onChange={v => setVals({...vals, [f]: v})} /></Field>
        ))}
      </div>
      <Field label="یادداشت (اختیاری)"><textarea className="input" rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="مثلاً: آستین کمی گشاد" /></Field>
      {err && cid && <p className="error">{err}</p>}
      <button className="btn primary block" onClick={save}>ذخیره اندازه</button>
      {newCustomer && <CustomerSheet onClose={() => setNewCustomer(false)} onSaved={id => setCid(id)} />}
    </Page>
  )
}
