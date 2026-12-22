import {useRef, useState} from 'react'
import type {Model} from '../db'
import {toFa} from '../format'
import {back, go} from '../router'
import {useData, useImageUrl} from '../store'
import {Empty, Field, Icon, OrderRow, Page, Sheet, useUi} from '../ui'

const CATS = ['پیراهن', 'شلوار', 'دامن', 'مجلسی', 'سوزن‌دوزی', 'بچگانه', 'سایر']

function Thumb({id}: {id: number}) {
  const url = useImageUrl(id)
  return url ? <img src={url} alt="" /> : <div className="ph" />
}

function ModelSheet({model, onClose, onSaved}: {model?: Model; onClose: () => void; onSaved?: (id: number) => void}) {
  const d = useData()
  const ui = useUi()
  const [title, setTitle] = useState(model?.title ?? '')
  const [category, setCategory] = useState(model?.category ?? '')
  const [note, setNote] = useState(model?.note ?? '')
  const [file, setFile] = useState<File | undefined>()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const preview = useImageUrl(model?.imageId)
  const [localUrl, setLocalUrl] = useState<string>()
  const input = useRef<HTMLInputElement>(null)
  const pick = (f?: File) => {
    if (!f) return
    if (!f.type.startsWith('image/')) return setErr('فقط فایل تصویر قابل انتخاب است.')
    setErr(''); setFile(f)
    if (localUrl) URL.revokeObjectURL(localUrl)
    setLocalUrl(URL.createObjectURL(f))
  }
  const save = async () => {
    if (!title.trim()) return setErr('یک نام برای مدل بنویسید.')
    if (!file && !model) return setErr('عکس مدل را انتخاب کنید.')
    setBusy(true)
    try {
      const id = await d.saveModel({...(model ?? {created: new Date().toISOString()}), title: title.trim(), category: category.trim() || 'سایر', note: note.trim()} as Model, file)
      ui.toast('مدل ذخیره شد.')
      onSaved?.(id)
      onClose()
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }
  const shownUrl = localUrl ?? preview
  return (
    <Sheet title={model ? 'ویرایش مدل' : 'مدل جدید'} onClose={onClose}>
      <button type="button" className="photo-pick" onClick={() => input.current?.click()}>
        {shownUrl ? <img src={shownUrl} alt="" /> : <span><Icon n="image" size={36} /><br />انتخاب یا گرفتن عکس</span>}
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={e => pick(e.target.files?.[0])} />
      <Field label="نام مدل" error={err && !title.trim() ? err : ''}><input className="input" value={title} onChange={e => setTitle(e.target.value)} placeholder="مثلاً پیراهن گل‌دوزی یقه گرد" /></Field>
      <Field label="دسته">
        <input className="input" list="mcats" value={category} onChange={e => setCategory(e.target.value)} />
        <datalist id="mcats">{CATS.map(c => <option key={c} value={c} />)}</datalist>
      </Field>
      <Field label="توضیح (اختیاری)"><textarea className="input" rows={2} value={note} onChange={e => setNote(e.target.value)} /></Field>
      {err && title.trim() && <p className="error">{err}</p>}
      <button className="btn primary block" disabled={busy} onClick={save}>{busy ? 'در حال ذخیره…' : 'ذخیره مدل'}</button>
    </Sheet>
  )
}

export function Gallery() {
  const d = useData()
  const [cat, setCat] = useState('')
  const [adding, setAdding] = useState(false)
  const cats = [...new Set(d.models.map(m => m.category))]
  const list = d.models.filter(m => !cat || m.category === cat).sort((a, b) => b.created.localeCompare(a.created))
  return (
    <Page title="گالری مدل‌ها" back="/more">
      {cats.length > 1 && (
        <div className="chips">
          <button className={'chip' + (!cat ? ' on' : '')} onClick={() => setCat('')}>همه</button>
          {cats.map(c => <button key={c} className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}>{c}</button>)}
        </div>
      )}
      {d.models.length === 0 && <Empty title="گالری خالی است" text="عکس مدل‌های لباس را اضافه کنید تا هنگام ثبت سفارش به آن‌ها وصل کنید." />}
      <div className="gallery">
        {list.map(m => (
          <button key={m.id} className="gitem" onClick={() => go('/gallery/' + m.id)}>
            <Thumb id={m.thumbId} /><span>{m.title}</span>
          </button>
        ))}
      </div>
      <button className="fab" onClick={() => setAdding(true)} aria-label="مدل جدید"><Icon n="plus" size={28} /></button>
      {adding && <ModelSheet onClose={() => setAdding(false)} />}
    </Page>
  )
}

export function ModelView({id}: {id: number}) {
  const d = useData()
  const ui = useUi()
  const [editing, setEditing] = useState(false)
  const m = d.modelById(id)
  const url = useImageUrl(m?.imageId)
  if (!m) return <Page title="مدل" back="/gallery"><Empty title="این مدل پیدا نشد" /></Page>
  const linked = d.orders.filter(o => o.modelId === id)
  const remove = async () => {
    if (!(await ui.confirm({title: 'حذف مدل', danger: true, okText: 'حذف', message: linked.length ? `این مدل به ${toFa(linked.length)} سفارش وصل است. سفارش‌ها می‌مانند ولی اتصال مدل برداشته می‌شود.` : 'این مدل حذف شود؟'}))) return
    await d.deleteModel(id)
    ui.toast('مدل حذف شد.')
    back('/gallery')
  }
  return (
    <Page title={m.title} back="/gallery" actions={<button className="icon-btn light" onClick={() => setEditing(true)} aria-label="ویرایش"><Icon n="edit" /></button>}>
      {url && <img className="model-big" src={url} alt={m.title} />}
      <section className="card">
        <div className="kv"><span>دسته</span><b>{m.category}</b></div>
        {m.note && <div className="kv"><span>توضیح</span><b>{m.note}</b></div>}
      </section>
      <button className="btn primary block" onClick={() => go('/orders/new?model=' + id)}>ثبت سفارش با این مدل</button>
      <h2 className="sec">سفارش‌های این مدل ({toFa(linked.length)})</h2>
      {linked.length === 0 ? <Empty title="هنوز سفارشی به این مدل وصل نشده" /> : linked.map(o => <OrderRow key={o.id} o={o} />)}
      <button className="btn danger-ghost block mt" onClick={remove}><Icon n="trash" size={18} /> حذف مدل</button>
      {editing && <ModelSheet model={m} onClose={() => setEditing(false)} />}
    </Page>
  )
}
