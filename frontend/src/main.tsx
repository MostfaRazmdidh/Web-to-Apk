import {createRoot} from 'react-dom/client'
import 'vazirmatn/Vazirmatn-font-face.css'
import './style.css'
import App from './App'
import {isNative} from './files'
import {DataProvider} from './store'
import {UiProvider} from './ui'

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault()
  window.__bip = e as unknown as Window['__bip']
})

createRoot(document.getElementById('root')!).render(
  <UiProvider>
    <DataProvider>
      <App />
    </DataProvider>
  </UiProvider>
)

if ('serviceWorker' in navigator && import.meta.env.PROD && !isNative()) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}) })
}
