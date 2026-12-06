import { fixMojibake } from './fixMojibake.js'

// Capa do album da faixa tocando.
// Antes era so uma busca no iTunes: se ele nao tinha a faixa (ex. Atreyu -
// "Heartbeats And Flatlines" retorna 0 resultados la), a capa caia para a
// logo da radio. Agora a busca tem varias tentativas: iTunes e, se nao
// achar, Deezer (que tem a faixa do Atreyu com capa 1000x1000). So aceita
// um resultado quando artista e titulo batem com a faixa, para nao mostrar
// a capa de outra musica com nome parecido.
const FETCH_TIMEOUT_MS = 6000

function normalize(value) {
  return (value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanTitle(title) {
  return (title || '')
    .replace(/\s*[[(].*?[\])]/g, '')
    .replace(/\s*(feat\.?|ft\.?)\s+.*$/i, '')
    .trim()
}

function searchTerms(artist, title) {
  const base = cleanTitle(title)
  const firstPart = base.split(/\s+-\s+/)[0].trim()
  const terms = [`${artist} ${title}`, `${artist} ${base}`, base, firstPart, title]
  return [...new Set(terms.map(t => t.trim()).filter(Boolean))]
}

function matchScore(wantArtist, wantTitle, gotArtist, gotTitle) {
  const a = normalize(wantArtist)
  const t = normalize(wantTitle)
  const ga = normalize(gotArtist)
  const gt = normalize(gotTitle)
  if (!a || !t || !ga || !gt) return 0
  let score = 0
  if (gt === t || gt.includes(t) || t.includes(gt)) score += 50
  if (ga === a || ga.includes(a) || a.includes(ga)) score += 50
  return score
}

async function fetchJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
  if (!res.ok) return null
  return res.json()
}

function pickBest(results, artist, title) {
  let best = null
  let bestScore = 0
  for (const item of results || []) {
    const score = matchScore(artist, title, item.artist, item.title)
    if (score > bestScore) {
      bestScore = score
      best = item
    }
  }
  // Exige artista e titulo batendo (70+): senao e outra musica parecida.
  return bestScore >= 70 ? best : null
}

async function fetchItunes(term, artist, title) {
  try {
    const data = await fetchJson(
      `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=5`,
    )
    const results = (data?.results || []).map(item => ({
      artist: fixMojibake(item.artistName || ''),
      album: fixMojibake(item.collectionName || ''),
      title: fixMojibake(item.trackName || ''),
      cover: item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '600x600bb') : '',
    }))
    const best = pickBest(results, artist, title)
    if (!best || !best.cover) return null
    return { artist: best.artist, album: best.album, cover: best.cover }
  } catch {
    return null
  }
}

async function fetchDeezer(term, artist, title) {
  try {
    const data = await fetchJson(`https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=5`)
    const results = (data?.data || []).map(item => ({
      artist: fixMojibake(item?.artist?.name || ''),
      album: fixMojibake(item?.album?.title || ''),
      title: fixMojibake(item?.title || ''),
      cover: item?.album?.cover_xl || item?.album?.cover_big || '',
    }))
    const best = pickBest(results, artist, title)
    if (!best || !best.cover) return null
    return { artist: best.artist, album: best.album, cover: best.cover }
  } catch {
    return null
  }
}

export async function fetchCover(artist, title) {
  if (!artist || !title) return null
  const terms = searchTerms(artist, title)
  for (const term of terms) {
    const hit = await fetchItunes(term, artist, title)
    if (hit) return hit
  }
  for (const term of terms) {
    const hit = await fetchDeezer(term, artist, title)
    if (hit) return hit
  }
  return null
}
