import { useEffect, useState } from 'react'
import { fixMojibake } from '../utils/fixMojibake.js'

// Cache em memoria para nao buscar a mesma faixa varias vezes.
const cache = new Map()

function cleanSyncedLyrics(lyrics) {
  return lyrics
    .split(/\r?\n/)
    .map(line => line.replace(/\[\d{1,}:\d{2}(?:[.,]\d+)?\]/g, '').trim())
    .filter(Boolean)
    .join('\n')
}

function normalize(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff]+/g, ' ')
    .trim()
}

// Variacoes do titulo para tentar na busca: titulo cheio, sem parenteses,
// cada parte separada por " - ", " / ", " ~ " etc. (cobre o caso de faixas
// com titulo japones + romanizado, "feat.", remaster, etc.)
export function titleVariants(title) {
  const out = []
  const push = v => {
    const t = (v || '').trim()
    if (t && !out.includes(t)) out.push(t)
  }
  push(title)
  push(title.replace(/\s*[\(\[][^\)\]]*[\)\]]/g, '').trim())
  push(title.replace(/\s*(feat\.?|ft\.?|with)\s+.*$/i, '').trim())
  for (const part of title.split(/\s*[-–~～\/|]\s*/)) push(part)
  return out
}

function scoreResult(item, artist, title) {
  const a = normalize(item.artistName || '')
  const t = normalize(item.trackName || '')
  const wantA = normalize(artist)
  const wantT = normalize(title)
  let score = 0
  if (wantA && (a.includes(wantA) || wantA.includes(a))) score += 2
  if (wantT && (t.includes(wantT) || wantT.includes(t))) score += 2
  return score
}

function pickLyrics(results, artist, title) {
  const withLyrics = (results || []).filter(
    r => (r.plainLyrics && r.plainLyrics.trim()) || (r.syncedLyrics && cleanSyncedLyrics(r.syncedLyrics)),
  )
  if (!withLyrics.length) return null
  withLyrics.sort((x, y) => scoreResult(y, artist, title) - scoreResult(x, artist, title))
  const best = withLyrics[0]
  if (best.plainLyrics && best.plainLyrics.trim()) return best.plainLyrics.trim()
  return cleanSyncedLyrics(best.syncedLyrics)
}

async function fetchJson(url, signal, timeoutMs = 6000) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  const onAbort = () => ctrl.abort()
  if (signal) signal.addEventListener('abort', onAbort, { once: true })
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(timer)
    if (signal) signal.removeEventListener('abort', onAbort)
  }
}

async function tryLrclib(artist, title, signal) {
  const params = new URLSearchParams()
  if (artist) params.set('artist', artist)
  if (title) params.set('track_name', title)
  const results = await fetchJson(`https://lrclib.net/api/search?${params}`, signal)
  if (!Array.isArray(results)) return null
  return pickLyrics(results, artist, title)
}

async function tryLyricsOvh(artist, title, signal) {
  if (!artist || !title) return null
  const data = await fetchJson(
    `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`,
    signal,
  )
  return typeof data?.lyrics === 'string' && data.lyrics.trim() ? data.lyrics.trim() : null
}

async function tryLyrist(artist, title, signal) {
  if (!artist || !title) return null
  const data = await fetchJson(
    `https://lyrist.vercel.app/api/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`,
    signal,
  )
  return typeof data?.lyrics === 'string' && data.lyrics.trim() ? data.lyrics.trim() : null
}

// Cadeia de tentativas: LRCLIB com artista + cada variacao do titulo,
// depois LRCLIB so com o titulo, depois Lyrics.ovh e Lyrist.
export async function findLyrics(artist, title, signal) {
  const variants = titleVariants(title)
  for (const v of variants) {
    const text = await tryLrclib(artist, v, signal).catch(() => null)
    if (text) return text
  }
  for (const v of variants) {
    const text = await tryLrclib('', v, signal).catch(() => null)
    if (text) return text
  }
  for (const v of variants) {
    const text = await tryLyricsOvh(artist, v, signal).catch(() => null)
    if (text) return text
  }
  for (const v of variants) {
    const text = await tryLyrist(artist, v, signal).catch(() => null)
    if (text) return text
  }
  return null
}

export function useLyrics(track, refreshToken = 0) {
  const [loadedLyrics, setLoadedLyrics] = useState(null)
  const title = track?.title?.trim() || ''
  const artist = track?.artist?.trim() || ''
  const lookupKey = `${artist}|${title}|${refreshToken}`
  const hasLookupTerms = Boolean(title || artist)

  useEffect(() => {
    const controller = new AbortController()

    if (!hasLookupTerms) return () => controller.abort()

    const cached = cache.get(lookupKey)
    if (cached) {
      setLoadedLyrics({ key: lookupKey, ...cached })
      return () => controller.abort()
    }

    findLyrics(artist, title, controller.signal)
      .then(text => {
        if (controller.signal.aborted) return
        const result = text
          ? { text: fixMojibake(text), status: 'ready' }
          : { text: '', status: 'unavailable' }
        cache.set(lookupKey, result)
        setLoadedLyrics({ key: lookupKey, ...result })
      })
      .catch(error => {
        if (error.name === 'AbortError') return
        console.error('Unable to load lyrics:', error)
        const result = { text: '', status: 'unavailable' }
        cache.set(lookupKey, result)
        setLoadedLyrics({ key: lookupKey, ...result })
      })

    return () => controller.abort()
  }, [lookupKey, title, artist, hasLookupTerms])

  const lyrics = !hasLookupTerms
    ? { text: '', status: 'unavailable' }
    : loadedLyrics?.key === lookupKey
      ? loadedLyrics
      : { text: '', status: 'loading' }

  return lyrics
}
