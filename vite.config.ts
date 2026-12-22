import react from '@vitejs/plugin-react'
import {defineConfig, type Plugin} from 'vite'

/**
 * یک Service Worker ساده برای کار کردن کامل بدون اینترنت.
 * پس از build، فهرست همه فایل‌های برنامه را داخل sw.js می‌گذارد تا
 * در اولین اجرا همه‌چیز در حافظهٔ گوشی ذخیره شود.
 */
function offlineWorker(): Plugin {
  return {
    name: 'baloji-offline-worker',
    apply: 'build',
    generateBundle(_o, bundle) {
      const files = Object.keys(bundle).map(f => './' + f)
      const extra = ['./', './manifest.json', './icon.svg', './icon-192.png', './icon-512.png',
        './icon-maskable-512.png', './apple-touch-icon.png', './emblem.png', './logo.png']
      const list = Array.from(new Set([...files, ...extra]))
      const version = Date.now().toString(36)
      this.emitFile({
        type: 'asset', fileName: 'sw.js',
        source: `const CACHE='baloji-${version}';
const FILES=${JSON.stringify(list)};
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return;
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>hit||fetch(e.request).catch(()=>e.request.mode==='navigate'?caches.match('./'):Response.error())));
});
`
      })
    }
  }
}

export default defineConfig({
  root: 'frontend',
  base: './',
  publicDir: '../public',
  build: {outDir: '../dist', emptyOutDir: true, target: 'es2020'},
  plugins: [react(), offlineWorker()]
})
