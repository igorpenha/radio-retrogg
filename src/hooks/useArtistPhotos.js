import { useEffect, useState } from 'react'

// Fotos do artista para o slideshow de fundo da capa.
// Fontes gratuitas, sem chave de API:
//   1) Wikimedia Commons - varias fotos de show ao vivo do artista
//   2) Deezer - retrato oficial do artista (garante ao menos 1 foto)
const cache = new Map()

function commonsPhotos(artist, signal) {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: artist,
    gsrnamespace: '6',
    gsrlimit: '8',
    prop: 'imageinfo',
    iiprop: 'url|size',
    iiurlwidth: '1200',
    format: 'json',
    origin: '*',
  })
  return fetch(`https://commons.wikimedia.org/w/api.php?${params}`, { signal })
    .then(res => {
      if (!res.ok) throw new Error(`Commons request failed: ${res.status}`)
      return res.json()
    })
    .then(data => {
      const pages = Object.values(data?.query?.pages || {})
      return pages
        .map(page => (page.imageinfo || [])[0])
        .filter(info => {
          if (!info?.thumburl) return false
          const isJpg = /\.(jpe?g)(\?|$)/i.test(info.thumburl)
          return isJpg && info.width >= 800 && info.height >= 500
        })
        .map(info => info.thumburl)
    })
}

function deezerPhoto(artist, signal) {
  return fetch(`https://api.deezer.com/search/artist?q=${encodeURIComponent(artist)}`, { signal })
    .then(res => {
      if (!res.ok) throw new Error(`Deezer request failed: ${res.status}`)
      return res.json()
    })
    .then(data => {
      const pic = data?.data?.[0]?.picture_xl
      return pic ? [pic] : []
    })
}

export async function fetchArtistPhotos(artist, signal) {
  if (!artist) return []
  const [commons, deezer] = await Promise.all([
    commonsPhotos(artist, signal).catch(() => []),
    deezerPhoto(artist, signal).catch(() => []),
  ])
  const all = [...commons, ...deezer]
  return [...new Set(all)].slice(0, 6)
}

export function useArtistPhotos(artist) {
  const [photos, setPhotos] = useState([])

  useEffect(() => {
    if (!artist || artist === 'Radio GGxD') {
      setPhotos([])
      return
    }
    const cached = cache.get(artist)
    if (cached) {
      setPhotos(cached)
      return
    }
    const controller = new AbortController()
    setPhotos([])
    fetchArtistPhotos(artist, controller.signal)
      .then(list => {
        if (controller.signal.aborted) return
        cache.set(artist, list)
        setPhotos(list)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [artist])

  return photos
}
