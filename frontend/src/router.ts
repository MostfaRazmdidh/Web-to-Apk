import {useEffect, useState} from 'react'

function parse() {
  const h = location.hash.replace(/^#/, '') || '/'
  const [path, q] = h.split('?')
  return {path: path || '/', query: new URLSearchParams(q ?? '')}
}
export function useRoute() {
  const [r, setR] = useState(parse)
  useEffect(() => {
    const f = () => setR(parse())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return r
}
export const go = (path: string, replace = false) => {
  if (replace) location.replace('#' + path)
  else location.hash = path
}
export const back = (fallback = '/') => {
  if (history.length > 1) history.back()
  else go(fallback, true)
}
