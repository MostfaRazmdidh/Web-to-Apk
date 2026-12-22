import {useRef, useState} from 'react'
import {createBackup, parseBackup, restoreFull, restoreLegacy, wipeAll, type ParsedBackup} from '../backup'
import {saveFile, isNative} from '../files'
import {toFa} from '../format'
import {fmtDate, todayIso} from '../jalali'
import {useData} from '../store'
import {Field, Icon, Page, useUi} from '../ui'

declare global { interface Window { __bip?: {prompt: () => Promise<void>} } }

export default function Settings() {
  const d = useData()
  const ui = useUi()
  const s = d.settings
  const [shop, setShop] = useState(s.shopName)
  const [phone, setPhone] = useState(s.phone)
  const [address, setAddress] = useState(s.address)
  const [note, setNote] = useState(s.invoiceNote)
  const [busy, setBusy] = useState(false)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const standalone = isNative() || window.matchMedia('(display-mode: standalone)').matches

  const saveShop = async () => {
    await d.saveSettings({shopName: shop.trim() || 'بلوجی دوزی', phone: phone.trim(), address: address.trim(), invoiceNote: note.trim()})
    ui.toast('اطلاعات کارگاه ذخیره شد.')
  }

  const backup = async () => {
    setBusy(true)
    try {
      const {blob, counts} = await createBackup()
      const stamp = todayIso().replace(/-/g, '')
      await saveFile(blob, `baloji-dozi-backup-${stamp}.json`)
      await d.saveSettings({lastBackup: new Date().toISOString()})
      ui.toast(`پشتیبان ساخته شد (${toFa(counts.customers)} مشتری، ${toFa(counts.orders)} سفارش، ${toFa(counts.images)} تصویر).`)
    } catch (e) {
      ui.toast('پشتیبان‌گیری انجام نشد: ' + (e as Error).message, 'err')
    } finally { setBusy(false) }
  }

  const restore = async (file?: File) => {
    if (input.current) input.current.value = ''
    if (!file) return
    setBusy(true)
    try {
      const p: ParsedBackup = await parseBackup(file)
      const ok = p.kind === 'full'
        ? await ui.confirm({title: 'بازیابی پشتیبان', danger: true, okText: 'جایگزین شود', message: `این فایل شامل ${p.summary} است. با بازیابی، همهٔ اطلاعات فعلی این گوشی پاک و با اطلاعات فایل جایگزین می‌شود. ادامه می‌دهید؟`})
        : await ui.confirm({title: 'انتقال از نسخهٔ قدیمی', okText: 'اضافه شود', message: `${p.summary} به مشتریان فعلی اضافه می‌شود (اطلاعات فعلی پاک نمی‌شود).`})
      if (!ok) return
      if (p.kind === 'full') await restoreFull(p.file)
      else await restoreLegacy(p.customers)
      await d.reload()
      ui.toast('اطلاعات با موفقیت بازیابی شد.')
    } catch (e) {
      ui.toast((e as Error).message, 'err')
    } finally { setBusy(false) }
  }

  const wipe = async () => {
    if (!(await ui.confirm({title: 'پاک کردن همه‌چیز', danger: true, okText: 'ادامه', message: 'همهٔ مشتریان، اندازه‌ها، سفارش‌ها، حساب‌ها و تصاویر پاک می‌شود. ابتدا پشتیبان بگیرید.'}))) return
    if (!(await ui.confirm({title: 'تأیید نهایی', danger: true, okText: 'پاک شود', message: 'این کار برگشت‌پذیر نیست. مطمئن هستید؟'}))) return
    await wipeAll()
    await d.reload()
    ui.toast('همهٔ اطلاعات پاک شد.')
  }

  const askPersist = async () => {
    const ok = (await navigator.storage?.persist?.()) ?? false
    setPersisted(ok)
    ui.toast(ok ? 'ذخیره‌سازی پایدار فعال است.' : 'مرورگر اجازه نداد؛ برای امنیت بیشتر پشتیبان بگیرید.', ok ? 'ok' : 'err')
  }
  const install = async () => {
    if (window.__bip) { await window.__bip.prompt(); window.__bip = undefined }
    else ui.toast('در منوی مرورگر (⋮) گزینهٔ «نصب برنامه» یا «افزودن به صفحهٔ اصلی» را بزنید.')
  }
  const notifySupported = 'Notification' in window && 'serviceWorker' in navigator && !isNative()
  const toggleNotify = async () => {
    if (!s.notify) {
      const perm = await Notification.requestPermission()
      if (perm !== 'granted') return ui.toast('اجازهٔ اعلان داده نشد.', 'err')
    }
    await d.saveSettings({notify: !s.notify})
  }

  return (
    <Page title="پشتیبان و تنظیمات" back="/more">
      <section className="card">
        <h2>پشتیبان‌گیری</h2>
        <p className="muted">همهٔ اطلاعات و عکس‌ها فقط روی همین گوشی ذخیره می‌شوند. با پاک شدن برنامه یا اطلاعات مرورگر از بین می‌روند؛ پس مرتب پشتیبان بگیرید و فایل را در جای امن (مثلاً پیام‌رسان یا حافظهٔ ابری) نگه دارید.</p>
        <div className="kv"><span>آخرین پشتیبان</span><b>{s.lastBackup ? fmtDate(s.lastBackup.slice(0, 10)) : 'هرگز'}</b></div>
        <button className="btn primary block" disabled={busy} onClick={backup}><Icon n="download" size={20} /> گرفتن فایل پشتیبان</button>
        <button className="btn ghost block" disabled={busy} onClick={() => input.current?.click()}><Icon n="upload" size={20} /> بازیابی از فایل پشتیبان</button>
        <input ref={input} type="file" accept=".json,application/json" hidden onChange={e => restore(e.target.files?.[0])} />
      </section>

      <section className="card">
        <h2>اطلاعات کارگاه (برای فاکتور)</h2>
        <Field label="نام کارگاه"><input className="input" value={shop} onChange={e => setShop(e.target.value)} /></Field>
        <Field label="تلفن"><input className="input" dir="ltr" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} /></Field>
        <Field label="نشانی"><input className="input" value={address} onChange={e => setAddress(e.target.value)} /></Field>
        <Field label="متن پایین فاکتور"><input className="input" value={note} onChange={e => setNote(e.target.value)} /></Field>
        <button className="btn teal block" onClick={saveShop}>ذخیرهٔ اطلاعات کارگاه</button>
      </section>

      <section className="card">
        <h2>برنامه</h2>
        {!standalone && <button className="btn ghost block" onClick={install}>نصب روی صفحهٔ اصلی گوشی</button>}
        <button className="btn ghost block" onClick={askPersist}>درخواست ذخیره‌سازی پایدار{persisted === null ? '' : persisted ? ' ✓' : ''}</button>
        {notifySupported && (
          <label className="switch">
            <input type="checkbox" checked={!!s.notify} onChange={toggleNotify} />
            <span>اعلان تحویل‌های امروز هنگام باز کردن برنامه</span>
          </label>
        )}
      </section>

      <section className="card about">
        <img src="./logo.png" alt="بلوجی دوزی" />
        <p className="muted small">بلوجی دوزی — نسخهٔ ۱٫۰ • کاملاً آفلاین</p>
      </section>
      <button className="btn danger-ghost block" onClick={wipe}><Icon n="trash" size={18} /> پاک کردن همهٔ اطلاعات</button>
    </Page>
  )
}
