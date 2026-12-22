import {useEffect, useMemo, useState} from 'react'
import type {LedgerEntry} from '../db'
import {EXPENSE_CATS, fmtMoney, INCOME_CATS, toFa} from '../format'
import {fmtDate, fmtMonth, isoToJalali, jalaliMonthLength, jalaliToIso, todayIso} from '../jalali'
import {go, useRoute} from '../router'
import {useData} from '../store'
import {DateField, Empty, Field, Icon, MoneyInput, Page, Sheet, useUi} from '../ui'

interface Row {key: string; type: 'income' | 'expense'; amount: number; date: string; title: string; sub: string; ledgerId?: number; orderId?: number; ledger?: LedgerEntry}

function EntrySheet({entry, initial, onClose}: {entry?: LedgerEntry; initial?: 'income' | 'expense'; onClose: () => void}) {
  const d = useData()
  const ui = useUi()
  const [type, setType] = useState<'income' | 'expense'>(entry?.type ?? initial ?? 'expense')
  const [amount, setAmount] = useState(entry?.amount ?? 0)
  const [date, setDate] = useState(entry?.date ?? todayIso())
  const [category, setCategory] = useState(entry?.category ?? '')
  const [note, setNote] = useState(entry?.note ?? '')
  const [err, setErr] = useState('')
  const cats = type === 'expense' ? EXPENSE_CATS : INCOME_CATS
  const save = async () => {
    if (amount <= 0) return setErr('مبلغ را وارد کنید.')
    await d.saveLedger({...(entry ?? {}), type, amount, date, category: category.trim() || (type === 'expense' ? 'متفرقه' : 'سایر'), note: note.trim()} as LedgerEntry)
    ui.toast(type === 'expense' ? 'هزینه ثبت شد.' : 'درآمد ثبت شد.')
    onClose()
  }
  return (
    <Sheet title={entry ? 'ویرایش ثبت' : 'ثبت هزینه یا درآمد'} onClose={onClose}>
      <div className="seg">
        <button type="button" className={type === 'expense' ? 'on bad' : ''} onClick={() => { setType('expense'); setCategory('') }}>هزینه</button>
        <button type="button" className={type === 'income' ? 'on good' : ''} onClick={() => { setType('income'); setCategory('') }}>درآمد متفرقه</button>
      </div>
      <Field label="مبلغ (تومان)" error={err}><MoneyInput value={amount} onChange={setAmount} /></Field>
      <Field label="تاریخ"><DateField value={date} onChange={setDate} /></Field>
      <Field label="دسته">
        <input className="input" list="cats" value={category} onChange={e => setCategory(e.target.value)} placeholder={cats[0]} />
        <datalist id="cats">{cats.map(c => <option key={c} value={c} />)}</datalist>
      </Field>
      <Field label="توضیح (اختیاری)"><input className="input" value={note} onChange={e => setNote(e.target.value)} /></Field>
      <button className="btn primary block" onClick={save}>ذخیره</button>
    </Sheet>
  )
}

export default function Finance() {
  const d = useData()
  const ui = useUi()
  const {query} = useRoute()
  const today = todayIso()
  const [ty, tm] = isoToJalali(today)
  const [mode, setMode] = useState<'month' | 'year' | 'all'>('month')
  const [jy, setY] = useState(ty)
  const [jm, setM] = useState(tm)
  const [filter, setFilter] = useState<'all' | 'income' | 'expense'>('all')
  const [sheet, setSheet] = useState<{entry?: LedgerEntry; initial?: 'income' | 'expense'} | null>(
    query.get('add') ? {initial: query.get('add') === 'income' ? 'income' : 'expense'} : null)
  useEffect(() => { const a = query.get('add'); if (a) setSheet({initial: a === 'income' ? 'income' : 'expense'}) }, [query])
  const closeSheet = () => { setSheet(null); if (location.hash.includes('add=')) go('/finance', true) }

  const [from, to] = useMemo(() => {
    if (mode === 'all') return ['0000-00-00', '9999-99-99']
    if (mode === 'year') return [jalaliToIso(jy, 1, 1), jalaliToIso(jy, 12, jalaliMonthLength(jy, 12))]
    return [jalaliToIso(jy, jm, 1), jalaliToIso(jy, jm, jalaliMonthLength(jy, jm))]
  }, [mode, jy, jm])

  const rows: Row[] = useMemo(() => {
    const r: Row[] = d.payments.map(p => {
      const o = d.orderById(p.orderId)
      return {key: 'p' + p.id, type: 'income', amount: p.amount, date: p.date, title: d.customerById(o?.customerId)?.name ?? 'مشتری', sub: `${p.kind === 'advance' ? 'پیش‌پرداخت' : 'پرداخت'} سفارش ${toFa(p.orderId)}${o ? ' — ' + o.garment : ''}`, orderId: p.orderId}
    })
    for (const l of d.ledger) r.push({key: 'l' + l.id, type: l.type, amount: l.amount, date: l.date, title: l.category, sub: l.note, ledgerId: l.id, ledger: l})
    return r.filter(x => x.date >= from && x.date <= to).sort((a, b) => b.date.localeCompare(a.date))
  }, [d.payments, d.ledger, d.orders, d.customers, from, to])

  const income = rows.filter(r => r.type === 'income').reduce((a, r) => a + r.amount, 0)
  const expense = rows.filter(r => r.type === 'expense').reduce((a, r) => a + r.amount, 0)
  const byCat = new Map<string, number>()
  rows.filter(r => r.type === 'expense').forEach(r => byCat.set(r.title, (byCat.get(r.title) ?? 0) + r.amount))
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1])
  const shown = rows.filter(r => filter === 'all' || r.type === filter)

  const stepMonth = (n: number) => {
    if (mode === 'year') return setY(jy + n)
    let m = jm + n, y = jy
    if (m > 12) { m = 1; y++ } else if (m < 1) { m = 12; y-- }
    setM(m); setY(y)
  }
  const removeEntry = async (r: Row) => {
    if (!(await ui.confirm({message: 'این ثبت حذف شود؟', danger: true, okText: 'حذف'}))) return
    await d.deleteLedger(r.ledgerId as number)
    ui.toast('حذف شد.')
  }

  return (
    <Page title="درآمد و هزینه">
      <div className="seg">
        {([['month', 'ماهانه'], ['year', 'سالانه'], ['all', 'همه']] as const).map(([k, l]) => <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}
      </div>
      {mode !== 'all' && (
        <div className="cal-head">
          <button className="icon-btn" onClick={() => stepMonth(1)} aria-label="بعدی"><Icon n="back" /></button>
          <b className="cal-month">{mode === 'month' ? fmtMonth(jy, jm) : `سال ${toFa(jy)}`}</b>
          <button className="icon-btn" onClick={() => stepMonth(-1)} aria-label="قبلی"><Icon n="left" /></button>
        </div>
      )}
      <section className="card">
        <div className="kv"><span>درآمد</span><b className="good">{fmtMoney(income)} تومان</b></div>
        <div className="kv"><span>هزینه</span><b className="bad">{fmtMoney(expense)} تومان</b></div>
        <div className="kv total"><span>سود خالص</span><b className={income - expense < 0 ? 'bad' : ''}>{fmtMoney(income - expense)} تومان</b></div>
      </section>
      {cats.length > 0 && (
        <section className="card">
          <h2>هزینه‌ها بر اساس دسته</h2>
          {cats.map(([name, v]) => (
            <div key={name} className="bar"><div className="row between"><span>{name}</span><b>{fmtMoney(v)}</b></div><i style={{width: `${Math.max(4, (v / expense) * 100)}%`}} /></div>
          ))}
        </section>
      )}
      <div className="row between">
        <div className="chips">
          {([['all', 'همه'], ['income', 'درآمد'], ['expense', 'هزینه']] as const).map(([k, l]) => <button key={k} className={'chip' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{l}</button>)}
        </div>
      </div>
      {shown.length === 0 ? <Empty title="موردی در این بازه نیست" text="درآمد سفارش‌ها خودکار از پرداخت‌ها می‌آید. هزینه‌ها را با دکمهٔ «+» ثبت کنید." /> : shown.map(r => (
        <div key={r.key} className="card tx">
          <div className="grow" onClick={() => (r.orderId ? go('/orders/' + r.orderId) : undefined)}>
            <b>{r.title}</b>
            <div className="muted small">{fmtDate(r.date)}{r.sub ? ' — ' + r.sub : ''}</div>
          </div>
          <b className={r.type === 'income' ? 'good' : 'bad'}>{r.type === 'income' ? '+' : '−'}{fmtMoney(r.amount)}</b>
          {r.ledger && (
            <>
              <button className="icon-btn" onClick={() => setSheet({entry: r.ledger})} aria-label="ویرایش"><Icon n="edit" size={18} /></button>
              <button className="icon-btn" onClick={() => removeEntry(r)} aria-label="حذف"><Icon n="trash" size={18} /></button>
            </>
          )}
        </div>
      ))}
      <button className="fab" onClick={() => setSheet({})} aria-label="ثبت هزینه یا درآمد"><Icon n="plus" size={28} /></button>
      {sheet && <EntrySheet entry={sheet.entry} initial={sheet.initial} onClose={closeSheet} />}
    </Page>
  )
}
