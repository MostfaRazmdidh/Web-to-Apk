import {useMemo, useState} from 'react'
import type {Order} from '../db'
import {fmtMoney, GARMENTS, isActive, parseNum, STATUSES, toEn, toFa, type Status} from '../format'
import {dueText, fmtDate, fmtDateLong, todayIso} from '../jalali'
import {back, go, useRoute} from '../router'
import {orderTotal, useData, useImageUrl} from '../store'
import {DateField, Empty, Field, Icon, MoneyInput, OrderRow, Page, Sheet, StatusBadge, useUi} from '../ui'
import {fmtNum, MEASURE_FIELDS} from '../format'
import {CustomerSheet} from './Customers'

const FILTERS = [
  {key: 'active', label: 'فعال'},
  {key: 'all', label: 'همه'},
  {key: 'overdue', label: 'عقب‌افتاده'},
  ...STATUSES.map(s => ({key: s.key as string, label: s.label}))
]

export function OrderList() {
  const d = useData()
  const {query} = useRoute()
  const [filter, setFilter] = useState(query.get('f') ?? 'active')
  const [find, setFind] = useState('')
  const today = todayIso()
  const q = toEn(find.trim())
  const list = d.orders
    .filter(o => {
      if (filter === 'active') return isActive(o.status)
      if (filter === 'overdue') return isActive(o.status) && o.due < today
      if (filter !== 'all') return o.status === filter
      return true
    })
    .filter(o => {
      if (!q) return true
      const c = d.customerById(o.customerId)
      return (c?.name ?? '').includes(q) || o.garment.includes(q) || o.modelText.includes(q) || String(o.id) === q
    })
    .sort((a, b) => (isActive(a.status) ? a.due.localeCompare(b.due) : b.due.localeCompare(a.due)))
  return (
    <Page title="سفارش‌ها">
      <div className="search"><Icon n="search" size={20} /><input placeholder="جستجوی مشتری، لباس یا شمارهٔ سفارش" value={find} onChange={e => setFind(e.target.value)} /></div>
      <div className="chips">
        {FILTERS.map(f => <button key={f.key} className={'chip' + (filter === f.key ? ' on' : '')} onClick={() => setFilter(f.key)}>{f.label}</button>)}
      </div>
      {d.orders.length === 0 && <Empty title="هنوز سفارشی ثبت نشده" text="با دکمهٔ «+» اولین سفارش را ثبت کنید." />}
      {d.orders.length > 0 && list.length === 0 && <Empty title="سفارشی با این فیلتر نیست" />}
      {list.map(o => <OrderRow key={o.id} o={o} />)}
      <button className="fab" onClick={() => go('/orders/new')} aria-label="سفارش جدید"><Icon n="plus" size={28} /></button>
    </Page>
  )
}

/* ---------- انتخاب مدل از گالری ---------- */
function ModelThumb({id}: {id: number}) {
  const url = useImageUrl(id)
  return url ? <img src={url} alt="" /> : <div className="ph" />
}
function ModelPicker({onPick, onClose}: {onPick: (id: number) => void; onClose: () => void}) {
  const d = useData()
  return (
    <Sheet title="انتخاب مدل از گالری" onClose={onClose}>
      {d.models.length === 0 ? <Empty title="گالری خالی است" text="ابتدا از بخش «گالری مدل‌ها» عکس مدل اضافه کنید." /> : (
        <div className="gallery">
          {d.models.map(m => (
            <button key={m.id} className="gitem" onClick={() => onPick(m.id as number)}>
              <ModelThumb id={m.thumbId} /><span>{m.title}</span>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  )
}

/* ---------- فرم سفارش ---------- */
export function OrderForm({id}: {id?: number}) {
  const d = useData()
  const ui = useUi()
  const {query} = useRoute()
  const existing = id ? d.orderById(id) : undefined
  const qCustomer = Number(query.get('customer')) || undefined
  const qModel = Number(query.get('model')) || undefined
  const [cid, setCid] = useState<number | ''>(existing?.customerId ?? qCustomer ?? '')
  const [garment, setGarment] = useState(existing?.garment ?? '')
  const [modelText, setModelText] = useState(existing?.modelText ?? (qModel ? d.modelById(qModel)?.title ?? '' : ''))
  const [modelId, setModelId] = useState<number | undefined>(existing?.modelId ?? qModel)
  const [qty, setQty] = useState(String(existing?.qty ?? 1))
  const [unit, setUnit] = useState(existing?.unitPrice ?? 0)
  const [due, setDue] = useState(existing?.due ?? query.get('due') ?? '')
  const [mid, setMid] = useState<number | ''>(existing?.measurementId ?? (Number(query.get('measurement')) || ''))
  const [status, setStatus] = useState<Status>(existing?.status ?? 'pending')
  const [note, setNote] = useState(existing?.note ?? '')
  const [advance, setAdvance] = useState(0)
  const [advDate, setAdvDate] = useState(todayIso())
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [picker, setPicker] = useState(false)
  const [newCustomer, setNewCustomer] = useState(false)
  const customers = useMemo(() => d.customers.slice().sort((a, b) => a.name.localeCompare(b.name, 'fa')), [d.customers])
  const mList = cid ? d.measurements.filter(m => m.customerId === cid).sort((a, b) => b.date.localeCompare(a.date)) : []
  const q = Math.max(0, Math.floor(parseNum(qty)))
  const total = q * unit
  const model = d.modelById(modelId)
  const paidAlready = existing ? d.paidOf(existing.id as number) : 0

  const save = async () => {
    const e: Record<string, string> = {}
    if (!cid) e.cid = 'مشتری را انتخاب کنید.'
    if (!garment.trim()) e.garment = 'نوع لباس را بنویسید.'
    if (q < 1) e.qty = 'تعداد باید حداقل ۱ باشد.'
    if (!due) e.due = 'تاریخ تحویل را انتخاب کنید.'
    if (!existing && advance > total) e.advance = 'پیش‌پرداخت بیشتر از مبلغ کل سفارش است.'
    if (existing && total < paidAlready) e.unit = `مبلغ کل نمی‌تواند کمتر از پرداخت‌های انجام‌شده (${fmtMoney(paidAlready)} تومان) باشد.`
    setErrs(e)
    if (Object.keys(e).length) return
    const o: Order = {
      ...(existing ?? {created: new Date().toISOString()}),
      customerId: cid as number, garment: garment.trim(), modelText: modelText.trim(), modelId,
      qty: q, unitPrice: unit, due, status, note: note.trim(), measurementId: mid || undefined
    }
    if (status === 'delivered' && !o.deliveredAt) o.deliveredAt = todayIso()
    if (status !== 'delivered') o.deliveredAt = undefined
    const newId = await d.saveOrder(o, existing ? undefined : {amount: advance, date: advDate})
    ui.toast(existing ? 'تغییرات سفارش ذخیره شد.' : 'سفارش ثبت شد.')
    go('/orders/' + newId, true)
  }

  return (
    <Page title={existing ? `ویرایش سفارش ${toFa(existing.id as number)}` : 'سفارش جدید'} back="/orders">
      <Field label="مشتری" error={errs.cid}>
        <div className="row gap">
          <select className="input grow" value={cid} onChange={e => { setCid(e.target.value ? +e.target.value : ''); setMid('') }}>
            <option value="">انتخاب مشتری…</option>
            {customers.map(c => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` (${toFa(c.phone)})` : ''}</option>)}
          </select>
          <button type="button" className="btn ghost" onClick={() => setNewCustomer(true)}>مشتری جدید</button>
        </div>
      </Field>
      <Field label="نوع لباس" error={errs.garment}>
        <input className="input" list="garments" value={garment} onChange={e => setGarment(e.target.value)} placeholder="مثلاً پیراهن بلوچی" />
        <datalist id="garments">{GARMENTS.map(g => <option key={g} value={g} />)}</datalist>
      </Field>
      <Field label="مدل و توضیح دوخت">
        <input className="input" value={modelText} onChange={e => setModelText(e.target.value)} placeholder="مثلاً سوزن‌دوزی یقه، آستین پهن" />
      </Field>
      <div className="card model-link">
        {model ? (
          <div className="row gap">
            <div className="mini"><ModelThumb id={model.thumbId} /></div>
            <div className="grow"><b>{model.title}</b><div className="muted small">{model.category}</div></div>
            <button type="button" className="btn ghost" onClick={() => setModelId(undefined)}>جدا کردن</button>
          </div>
        ) : (
          <button type="button" className="btn ghost block" onClick={() => setPicker(true)}><Icon n="image" size={20} /> اتصال مدل از گالری</button>
        )}
      </div>
      <div className="grid2">
        <Field label="تعداد" error={errs.qty}><input className="input num" dir="ltr" inputMode="numeric" value={toFa(qty)} onChange={e => setQty(toEn(e.target.value).replace(/\D/g, ''))} /></Field>
        <Field label="قیمت هر عدد (تومان)" error={errs.unit}><MoneyInput value={unit} onChange={setUnit} /></Field>
      </div>
      <div className="kv total card"><span>مبلغ کل</span><b>{fmtMoney(total)} تومان</b></div>
      <Field label="تاریخ تحویل" error={errs.due}><DateField value={due} onChange={setDue} /></Field>
      {cid !== '' && (
        <Field label="اندازهٔ مورد استفاده" hint={mList.length === 0 ? 'برای این مشتری اندازه‌ای ثبت نشده است.' : undefined}>
          <div className="row gap">
            <select className="input grow" value={mid} onChange={e => setMid(e.target.value ? +e.target.value : '')}>
              <option value="">بدون اتصال</option>
              {mList.map(m => <option key={m.id} value={m.id}>{fmtDate(m.date)}</option>)}
            </select>
            <button type="button" className="btn ghost" onClick={() => go('/measurements/new?customer=' + cid)}>اندازهٔ جدید</button>
          </div>
        </Field>
      )}
      <Field label="وضعیت">
        <select className="input" value={status} onChange={e => setStatus(e.target.value as Status)}>
          {STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </Field>
      {!existing && (
        <div className="card">
          <h2>پیش‌پرداخت (اختیاری)</h2>
          <Field label="مبلغ دریافتی (تومان)" error={errs.advance}><MoneyInput value={advance} onChange={setAdvance} /></Field>
          {advance > 0 && <Field label="تاریخ دریافت"><DateField value={advDate} onChange={setAdvDate} /></Field>}
        </div>
      )}
      <Field label="یادداشت (اختیاری)"><textarea className="input" rows={2} value={note} onChange={e => setNote(e.target.value)} /></Field>
      <button className="btn primary block" onClick={save}>{existing ? 'ذخیرهٔ تغییرات' : 'ثبت سفارش'}</button>
      {picker && <ModelPicker onClose={() => setPicker(false)} onPick={mId => { setModelId(mId); const m = d.modelById(mId); if (m && !modelText) setModelText(m.title); setPicker(false) }} />}
      {newCustomer && <CustomerSheet onClose={() => setNewCustomer(false)} onSaved={nid => { setCid(nid); setMid('') }} />}
    </Page>
  )
}

/* ---------- جزئیات سفارش ---------- */
function PaymentSheet({orderId, balance, onClose}: {orderId: number; balance: number; onClose: () => void}) {
  const d = useData()
  const ui = useUi()
  const [amount, setAmount] = useState(0)
  const [date, setDate] = useState(todayIso())
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const save = async () => {
    if (amount <= 0) return setErr('مبلغ را وارد کنید.')
    if (amount > balance) return setErr(`مبلغ از مانده حساب (${fmtMoney(balance)} تومان) بیشتر است.`)
    await d.savePayment({orderId, amount, date, kind: 'payment', note: note.trim()})
    ui.toast('پرداخت ثبت شد.')
    onClose()
  }
  return (
    <Sheet title="ثبت پرداخت" onClose={onClose}>
      <p className="muted">مانده حساب: <b>{fmtMoney(balance)} تومان</b></p>
      <Field label="مبلغ (تومان)" error={err}><MoneyInput value={amount} onChange={setAmount} /></Field>
      <button type="button" className="btn ghost block" onClick={() => setAmount(balance)}>پرداخت کل مانده</button>
      <Field label="تاریخ پرداخت"><DateField value={date} onChange={setDate} /></Field>
      <Field label="توضیح (اختیاری)"><input className="input" value={note} onChange={e => setNote(e.target.value)} placeholder="مثلاً نقد، کارت به کارت" /></Field>
      <button className="btn primary block" onClick={save}>ثبت پرداخت</button>
    </Sheet>
  )
}

export function OrderDetail({id}: {id: number}) {
  const d = useData()
  const ui = useUi()
  const [paying, setPaying] = useState(false)
  const o = d.orderById(id)
  const imgUrl = useImageUrl(d.modelById(o?.modelId)?.imageId)
  if (!o) return <Page title="سفارش" back="/orders"><Empty title="این سفارش پیدا نشد" /></Page>
  const c = d.customerById(o.customerId)
  const total = orderTotal(o)
  const paid = d.paidOf(id)
  const bal = d.balanceOf(o)
  const pays = d.paymentsOf(id)
  const model = d.modelById(o.modelId)
  const m = d.measurements.find(x => x.id === o.measurementId)
  const active = isActive(o.status)

  const setStatus = async (s: Status) => {
    if (s === o.status) return
    if (s === 'canceled' && !(await ui.confirm({title: 'لغو سفارش', message: 'سفارش لغو شود؟ مانده حساب این سفارش از طلب‌ها حذف می‌شود، ولی پرداخت‌های انجام‌شده در درآمد باقی می‌ماند.', okText: 'لغو سفارش', danger: true}))) return
    if (s === 'delivered' && total - paid > 0 && !(await ui.confirm({message: `هنوز ${fmtMoney(total - paid)} تومان از این سفارش پرداخت نشده است. با این حال تحویل ثبت شود؟`, okText: 'تحویل شد'}))) return
    await d.saveOrder({...o, status: s, deliveredAt: s === 'delivered' ? todayIso() : undefined})
    ui.toast('وضعیت: ' + STATUSES.find(x => x.key === s)?.label)
  }
  const removePayment = async (pid: number) => {
    if (!(await ui.confirm({message: 'این پرداخت حذف شود؟', danger: true, okText: 'حذف'}))) return
    await d.deletePayment(pid)
    ui.toast('پرداخت حذف شد.')
  }
  const remove = async () => {
    if (!(await ui.confirm({title: 'حذف سفارش', danger: true, okText: 'حذف', message: `سفارش ${toFa(id)} و ${toFa(pays.length)} پرداخت آن برای همیشه حذف می‌شود. (برای نگه داشتن سابقه، به‌جای حذف آن را «لغو» کنید.)`}))) return
    await d.deleteOrder(id)
    ui.toast('سفارش حذف شد.')
    back('/orders')
  }

  return (
    <Page title={`سفارش ${toFa(id)}`} back="/orders" actions={<button className="icon-btn light" onClick={() => go(`/orders/${id}/edit`)} aria-label="ویرایش"><Icon n="edit" /></button>}>
      <section className="card">
        <div className="row between"><b className="big">{c?.name ?? 'مشتری حذف‌شده'}</b><StatusBadge status={o.status} /></div>
        {c?.phone && <a className="link" href={'tel:' + c.phone} dir="ltr"><Icon n="phone" size={18} /> {toFa(c.phone)}</a>}
        <div className="kv"><span>لباس</span><b>{o.garment}{o.qty > 1 ? ` × ${toFa(o.qty)}` : ''}</b></div>
        {o.modelText && <div className="kv"><span>مدل</span><b>{o.modelText}</b></div>}
        <div className="kv"><span>تاریخ تحویل</span><b className={active && o.due < todayIso() ? 'bad' : ''}>{fmtDateLong(o.due)}{active ? ` (${dueText(o.due)})` : ''}</b></div>
        {o.deliveredAt && <div className="kv"><span>تحویل داده شد</span><b>{fmtDate(o.deliveredAt)}</b></div>}
        {o.note && <div className="kv"><span>یادداشت</span><b>{o.note}</b></div>}
        {c && <button className="link" onClick={() => go('/customers/' + c.id)}>مشاهدهٔ پروندهٔ مشتری</button>}
      </section>

      <h2 className="sec">وضعیت سفارش</h2>
      <div className="chips wrap">
        {STATUSES.map(s => <button key={s.key} className={'chip st-' + s.key + (o.status === s.key ? ' on' : '')} onClick={() => setStatus(s.key)}>{s.label}</button>)}
      </div>

      <h2 className="sec">حساب</h2>
      <section className="card">
        <div className="kv"><span>مبلغ کل</span><b>{fmtMoney(total)} تومان</b></div>
        <div className="kv"><span>پرداخت‌شده</span><b className="good">{fmtMoney(paid)} تومان</b></div>
        <div className="kv total"><span>مانده</span><b className={bal > 0 ? 'bad' : 'good'}>{o.status === 'canceled' ? 'لغو شده' : `${fmtMoney(bal)} تومان`}</b></div>
        {pays.map(p => (
          <div key={p.id} className="pay">
            <div className="grow"><b>{fmtMoney(p.amount)}</b> <span className="muted small">{p.kind === 'advance' ? 'پیش‌پرداخت' : 'پرداخت'} — {fmtDate(p.date)}{p.note ? ` — ${p.note}` : ''}</span></div>
            <button className="icon-btn" onClick={() => removePayment(p.id as number)} aria-label="حذف پرداخت"><Icon n="trash" size={18} /></button>
          </div>
        ))}
        {bal > 0 && <button className="btn primary block" onClick={() => setPaying(true)}>ثبت پرداخت جدید</button>}
      </section>

      {model && (
        <button className="card model-card" onClick={() => go('/gallery/' + model.id)}>
          {imgUrl && <img src={imgUrl} alt={model.title} />}
          <b>{model.title}</b><span className="muted small">{model.category}</span>
        </button>
      )}
      {m && (
        <button className="card" onClick={() => go('/measurements/' + m.id)}>
          <b>اندازهٔ مورد استفاده — {fmtDate(m.date)}</b>
          <div className="muted small">{MEASURE_FIELDS.filter(f => m.data[f] != null).slice(0, 6).map(f => `${f}: ${fmtNum(m.data[f])}`).join('،  ')}</div>
        </button>
      )}

      <div className="row gap mt">
        <button className="btn teal grow" onClick={() => go(`/orders/${id}/invoice`)}><Icon n="print" size={20} /> فاکتور</button>
      </div>
      <button className="btn danger-ghost block mt" onClick={remove}><Icon n="trash" size={18} /> حذف سفارش</button>
      {paying && <PaymentSheet orderId={id} balance={bal} onClose={() => setPaying(false)} />}
    </Page>
  )
}
