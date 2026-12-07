import { useState, useRef, useEffect, useCallback } from 'react'
import { Play, Pause, Volume2, VolumeX, Gamepad2, Languages } from 'lucide-react'
import { radioConfig } from './config/radioConfig.js'
import LyricsPanel from './components/LyricsPanel.jsx'
import { fixMojibake } from './utils/fixMojibake.js'
import { LOGO_GGXD } from './assets/logoGgxd.js'
import LoadingScreen from './components/LoadingScreen.jsx'
import ArtistSlideshow from './components/ArtistSlideshow.jsx'
import { useArtistPhotos } from './hooks/useArtistPhotos.js'
import GamesRoom from './components/GamesRoom.jsx'
import { LANGUAGES, getInitialLanguage, setLanguage, t } from './i18n/translations.js'

const { STREAM_URL, STATUS_JSON_URL, POLLING_INTERVAL, DEFAULT_COVER } = radioConfig
const STATUS_FETCH_TIMEOUT = 8000
const LOCAL_TRACK_TIMEOUT = 3000
const FALLBACK_LOOKUP_INTERVAL = 30_000

function cleanMetadataText(value) {
  return typeof value === 'string' ? fixMojibake(value.trim()) : ''
}

function parseTitle(raw, sourceArtist = '') {
  if (!raw) return { artist: sourceArtist, track: '' }
  const parts = raw.split(' - ')
  if (parts.length >= 2) return { artist: sourceArtist || parts[0].trim(), track: parts.slice(1).join(' - ').trim() }
  return { artist: sourceArtist, track: raw.trim() }
}

function getSourceTitle(source) {
  const artist = cleanMetadataText(source?.artist)
  const isGeneric = value => /^(?:radio ggxd|ao vivo|live|en vivo|直播|radio ggxd\s*-\s*(?:ao vivo|live|en vivo|直播))$/i.test(value)
  const withArtist = value => {
    const title = cleanMetadataText(value)
    if (!title || isGeneric(title) || !artist || title.toLowerCase().startsWith(`${artist.toLowerCase()} -`)) return title
    return `${artist} - ${title}`
  }
  const candidates = [
    withArtist(source?.title),
    withArtist(source?.yp_currently_playing),
    withArtist(source?.song),
    withArtist(source?.track),
    withArtist(source?.['icy-title']),
    cleanMetadataText(source?.['icy-description']),
    cleanMetadataText(source?.['icy-name']),
  ]

  return candidates.find(value => value && !isGeneric(value)) || ''
}

async function fetchTrackInfo(searchTerm) {
  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(searchTerm)}&media=music&limit=1`)
    if (!res.ok) return null
    const data = await res.json()
    const item = data?.results?.[0]
    if (!item) return null
    return {
      artist: fixMojibake(item.artistName || ''),
      album: fixMojibake(item.collectionName || ''),
      cover: item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '600x600bb') : DEFAULT_COVER,
    }
  } catch {
    return null
  }
}

export default function App() {
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)
  const [volume, setVolume] = useState(() => parseFloat(localStorage.getItem('rs_vol') ?? '0.7'))
  const [muted, setMuted] = useState(false)
  const [listeners, setListeners] = useState(0)
  const [bitrate, setBitrate] = useState('')
  const [track, setTrack] = useState({ title: t('liveFallback'), artist: 'Radio GGxD', album: '', hasMetadata: false })
  const [cover, setCover] = useState('')
  const [status, setStatus] = useState('offline')
  const [lyricsRefreshToken, setLyricsRefreshToken] = useState(0)
  const [gamesOpen, setGamesOpen] = useState(false)
  const [showLoading, setShowLoading] = useState(true)
  const [lang, setLang] = useState(getInitialLanguage)
  const [langOpen, setLangOpen] = useState(false)
  const changeLang = next => {
    setLanguage(next)
    setLang(next)
    setLangOpen(false)
  }
  const currentLang = LANGUAGES.find(l => l.id === lang) || LANGUAGES[0]
  const artistPhotos = useArtistPhotos(track.artist)
  const canvasRef = useRef(null)
  const starCanvasRef = useRef(null)
  const audioRef = useRef(null)
  const audioCtxRef = useRef(null)
  const analyserRef = useRef(null)
  const ambientRef = useRef(null)
  const ambientIntensityRef = useRef(0)
  const lastTitleRef = useRef('')
  const lastMetadataIdentityRef = useRef('')
  const metadataRefreshRef = useRef(null)
  const metadataRequestIdRef = useRef(0)



  useEffect(() => {
    const audio = new Audio()
    audio.crossOrigin = 'anonymous'
    audio.preload = 'none'
    audioRef.current = audio
    audio.addEventListener('play', () => { setPlaying(true); setLoading(false); setStatus('online') })
    audio.addEventListener('pause', () => setPlaying(false))
    audio.addEventListener('waiting', () => setLoading(true))
    audio.addEventListener('canplay', () => setLoading(false))
    audio.addEventListener('error', () => { setStatus('offline'); setLoading(false) })
    audio.addEventListener('stalled', () => setStatus('offline'))
    return () => { audio.pause(); audio.src = '' }
  }, [])

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = muted ? 0 : volume
    localStorage.setItem('rs_vol', String(volume))
  }, [volume, muted])

  const setupAnalyser = useCallback(() => {
    if (audioCtxRef.current) return
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)()
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      const source = ctx.createMediaElementSource(audioRef.current)
      source.connect(analyser); analyser.connect(ctx.destination)
      audioCtxRef.current = ctx; analyserRef.current = analyser
    } catch (e) { console.warn(e) }
  }, [])

  const play = useCallback(async () => {
    const audio = audioRef.current
    if (!audio) return
    setLoading(true); setupAnalyser()
    if (audioCtxRef.current?.state === 'suspended') await audioCtxRef.current.resume()
    audio.src = STREAM_URL + '?t=' + Date.now()
    try { await audio.play() } catch (e) { console.error(e); setLoading(false) }
  }, [setupAnalyser])

  const pause = useCallback(() => audioRef.current?.pause(), [])

  useEffect(() => {
    let timer
    let active = true
    let polling = false
    let activeController = null
    let retryTimer = null

    const poll = async (force = false, retry = false) => {
      if (polling && !force) return
      if (polling) activeController?.abort()

      polling = true
      const requestId = ++metadataRequestIdRef.current
      const controller = new AbortController()
      activeController = controller
      let statusTimedOut = false
      let statusRequestFailed = false
      const timeoutId = window.setTimeout(() => {
        statusTimedOut = true
        controller.abort()
      }, STATUS_FETCH_TIMEOUT)
      try {
        let data = null
        try {
          const res = await fetch(STATUS_JSON_URL, { signal: controller.signal, cache: 'no-store' })
          if (!res.ok) throw new Error(`Radio metadata request failed: HTTP ${res.status}`)
          data = await res.json()
          if (retryTimer !== null) {
            window.clearTimeout(retryTimer)
            retryTimer = null
          }
        } catch (error) {
          if (!active || requestId !== metadataRequestIdRef.current) return
          statusRequestFailed = true
          if (error.name !== 'AbortError' || statusTimedOut) {
            console.warn(
              '[radio] Icecast metadata request failed; trying local track fallback.',
              statusTimedOut ? new Error('Icecast metadata request timed out.') : error,
            )
          }
        }

        window.clearTimeout(timeoutId)
        if (!active || requestId !== metadataRequestIdRef.current) return

        const rawSource = data?.icestats?.source ?? null
        let src = rawSource
        if (Array.isArray(src)) {
          src = src.find(source => {
            const listenurl = cleanMetadataText(source?.listenurl).toLowerCase()
            return listenurl.includes('/stream') || listenurl.includes('/live')
          }) || src.find(Boolean) || null
        }

        if (src) {
          if (src.listeners !== undefined) setListeners(src.listeners)
          setBitrate(src.bitrate ? src.bitrate + 'kbps ' + (src.server_type || '').toUpperCase() : '')
        } else {
          setListeners(0)
          setBitrate('')
        }

        const rawTitle = getSourceTitle(src)
        let finalRawTitle = rawTitle
        if (!finalRawTitle) {
          const fallbackController = new AbortController()
          let fallbackTimedOut = false
          const fallbackTimeoutId = window.setTimeout(() => {
            fallbackTimedOut = true
            fallbackController.abort()
          }, LOCAL_TRACK_TIMEOUT)
          try {
            const txtRes = await fetch('/tocando.txt', {
              cache: 'no-store',
              signal: fallbackController.signal,
            })
            if (!txtRes.ok) throw new Error(`Local track metadata request failed: HTTP ${txtRes.status}`)
            const text = await txtRes.text()
            finalRawTitle = fixMojibake(text.replace(/^\uFEFF/, '').trim())
          } catch (error) {
            if (active && requestId === metadataRequestIdRef.current && (error.name !== 'AbortError' || fallbackTimedOut)) {
              console.warn(
                '[radio] Local track fallback failed.',
                fallbackTimedOut ? new Error('Local track metadata request timed out.') : error,
              )
            }
          } finally {
            window.clearTimeout(fallbackTimeoutId)
          }
        }
        if (!active || requestId !== metadataRequestIdRef.current) return

        const { artist: parsedArtist, track: parsedTitle } = parseTitle(finalRawTitle)
        const canUseCatalogArtist = Boolean(finalRawTitle && !parsedArtist)
        const metadata = {
          title: parsedTitle || t('liveFallback'),
          artist: parsedArtist || 'Radio GGxD',
          album: '',
          hasMetadata: Boolean(finalRawTitle),
        }
        const metadataIdentity = `${metadata.artist}|${metadata.title}|${metadata.album}`
        const fallbackWindow = finalRawTitle ? '' : Math.floor(Date.now() / FALLBACK_LOOKUP_INTERVAL)
        const metadataKey = `${metadataIdentity}|${fallbackWindow}`
        const metadataChanged = metadataKey !== lastTitleRef.current
        const trackChanged = metadataIdentity !== lastMetadataIdentityRef.current
        const shouldRefreshTrack = metadataChanged || (force && !retry)

        if (!finalRawTitle && metadataChanged) {
          console.info('Icecast track metadata is missing; showing the live fallback.')
        }

        if (shouldRefreshTrack) {
          lastTitleRef.current = metadataKey
          lastMetadataIdentityRef.current = metadataIdentity
          setTrack(metadata)
          if (trackChanged) setCover(DEFAULT_COVER)
          if (!finalRawTitle && 'mediaSession' in navigator) navigator.mediaSession.metadata = null
          if ((force && !retry) || (!finalRawTitle && metadataChanged)) {
            setLyricsRefreshToken(value => value + 1)
          }
          if (finalRawTitle) {
            const result = await fetchTrackInfo(finalRawTitle)
            if (!active || requestId !== metadataRequestIdRef.current || lastTitleRef.current !== metadataKey) return
            if (result) {
              const resolved = {
                ...metadata,
                artist: canUseCatalogArtist ? result.artist || metadata.artist : metadata.artist,
                album: result.album,
              }
              setTrack(resolved)
              setCover(result.cover)
              if ('mediaSession' in navigator) {
                navigator.mediaSession.metadata = new MediaMetadata({
                  title: resolved.title,
                  artist: resolved.artist,
                  album: resolved.album || 'Radio GGxD',
                  artwork: [{ src: result.cover, sizes: '600x600', type: 'image/jpeg' }],
                })
              }
            }
          }
        }
      } catch (error) {
        if (active && error.name !== 'AbortError' && requestId === metadataRequestIdRef.current) {
          console.warn('[radio] Icecast metadata poll failed; playback status unchanged.', error)
        }
      } finally {
        window.clearTimeout(timeoutId)
        if (activeController === controller) {
          activeController = null
          polling = false
        }
        if (statusRequestFailed && !force && active && requestId === metadataRequestIdRef.current && retryTimer === null) {
          retryTimer = window.setTimeout(() => {
            retryTimer = null
            if (active) poll(true, true)
          }, 2000)
        }
      }
    }
    metadataRefreshRef.current = () => poll(true)
    poll(); timer = setInterval(poll, POLLING_INTERVAL)
    return () => {
      active = false
      clearInterval(timer)
      if (retryTimer !== null) window.clearTimeout(retryTimer)
      const controller = activeController
      activeController = null
      controller?.abort()
      if (metadataRefreshRef.current) metadataRefreshRef.current = null
    }
  }, [])

  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    const dpr = window.devicePixelRatio || 1
    const PIXEL_COLORS = ['#00e436', '#ffd500', '#00e5ff', '#ff2e88', '#ff6b00', '#7b2ff7']
    let raf
    const resize = () => {
      const pixelRatio = window.devicePixelRatio || 1
      const { height } = c.getBoundingClientRect()
      c.width = Math.round(c.clientWidth * pixelRatio)
      c.height = Math.round(height * pixelRatio)
    }
    const resizeObserver = new ResizeObserver(resize)
    if (c.parentElement) resizeObserver.observe(c.parentElement)
    resize()
    window.addEventListener('resize', resize)
    const draw = () => {
      ctx.clearRect(0, 0, c.width, c.height)
      const analyser = analyserRef.current
      let data
      if (analyser && playing) { data = new Uint8Array(analyser.frequencyBinCount); analyser.getByteFrequencyData(data) }
      const average = data?.length
        ? data.reduce((sum, value) => sum + value, 0) / (data.length * 255)
        : 0
      const bassCount = data?.length ? Math.max(1, Math.floor(data.length * 0.12)) : 0
      const bass = bassCount ? data.slice(0, bassCount).reduce((sum, value) => sum + value, 0) / (bassCount * 255) : 0
      const intensity = Math.min(1, average * 0.45 + bass * 0.55)
      const smoothedIntensity = ambientIntensityRef.current += (intensity - ambientIntensityRef.current) * 0.12
      if (ambientRef.current) {
        ambientRef.current.style.setProperty('--audio-pulse', smoothedIntensity.toFixed(3))
        ambientRef.current.style.setProperty('--audio-scale', (1.1 + smoothedIntensity * 0.05).toFixed(3))
        ambientRef.current.style.setProperty('--audio-blur', `${80 - smoothedIntensity * 14}px`)
        ambientRef.current.style.setProperty('--audio-opacity', (0.62 + smoothedIntensity * 0.16).toFixed(3))
        ambientRef.current.style.setProperty('--smoke-opacity', (0.16 + smoothedIntensity * 0.22).toFixed(3))
      }
      // Retro gamer equalizer: discrete LED bars, stepped heights, no smooth waves.
      const time = Date.now() / 350
      const barCount = 48
      const step = c.width / barCount
      const barW = Math.max(2 * dpr, step - 3 * dpr)
      const segH = 6 * dpr
      const segGap = 2 * dpr
      const maxH = c.height - 6 * dpr
      for (let i = 0; i < barCount; i++) {
        let energy
        if (data?.length) {
          const bin = Math.min(data.length - 1, Math.floor((i / barCount) * data.length * 0.7))
          energy = data[bin] / 255
        } else if (playing) {
          energy = 0.25 + (Math.sin(time + i * 0.9) * 0.5 + 0.5) * 0.35
        } else {
          energy = 0.05 + (Math.sin(time * 0.4 + i * 0.7) * 0.5 + 0.5) * 0.08
        }
        // Quantize to 10 steps so bars jump like 8-bit, never glide.
        const level = Math.round(energy * 10) / 10
        const barH = Math.max(segH, Math.round((level * maxH) / segH) * segH)
        const x = i * step
        const top = c.height - 3 * dpr - barH
        const color = level < 0.4 ? PIXEL_COLORS[i % 2 === 0 ? 0 : 2] : level < 0.7 ? PIXEL_COLORS[1] : PIXEL_COLORS[3]
        // LED segments, bottom-up, with a black outline block behind.
        ctx.fillStyle = '#000'
        ctx.fillRect(x, top - 2 * dpr, barW, barH + 2 * dpr)
        for (let y = c.height - 3 * dpr - segH; y >= top; y -= segH + segGap) {
          ctx.fillStyle = color
          ctx.fillRect(x + 1 * dpr, y, barW - 2 * dpr, segH)
        }
      }
      // Pixel baseline.
      ctx.fillStyle = '#ffd500'
      ctx.fillRect(0, c.height - 3 * dpr, c.width, 3 * dpr)
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      cancelAnimationFrame(raf)
      resizeObserver.disconnect()
      window.removeEventListener('resize', resize)
    }
  }, [playing])

  // Viagem astral: campo de estrelas em warp, so anda quando a musica toca.
  useEffect(() => {
    const c = starCanvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    const dpr = window.devicePixelRatio || 1
    let w = 0
    let h = 0
    let raf
    const resize = () => {
      w = c.clientWidth
      h = c.clientHeight
      c.width = Math.round(w * dpr)
      c.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)
    const STAR_COLORS = ['#ffffff', '#ffffff', '#ffffff', '#ffd500', '#00e5ff', '#ff2e88', '#00e436']
    const stars = Array.from({ length: 220 }, () => ({
      x: Math.random() * 2 - 1,
      y: Math.random() * 2 - 1,
      z: Math.random() * 0.9 + 0.1,
      color: STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)],
    }))
    const draw = () => {
      ctx.clearRect(0, 0, w, h)
      const analyser = analyserRef.current
      let intensity = 0
      if (analyser && playing) {
        const data = new Uint8Array(analyser.frequencyBinCount)
        analyser.getByteFrequencyData(data)
        intensity = data.reduce((sum, value) => sum + value, 0) / (data.length * 255)
      }
      // Parado = velocidade zero: as estrelas congelam, a viagem para.
      const speed = playing ? 0.012 + intensity * 0.05 : 0
      c.style.opacity = playing ? '1' : '0.5'
      const cx = w / 2
      const cy = h / 2
      for (const star of stars) {
        const prevZ = star.z
        star.z -= speed * (0.6 + (1 - star.z))
        let respawned = false
        if (star.z <= 0.05) {
          star.x = Math.random() * 2 - 1
          star.y = Math.random() * 2 - 1
          star.z = 1
          respawned = true
        }
        const px = cx + (star.x / star.z) * cx * 0.9
        const py = cy + (star.y / star.z) * cy * 0.9
        const size = (1 - star.z) * 3 + 0.6
        ctx.globalAlpha = Math.min(1, (1 - star.z) * 1.4)
        ctx.strokeStyle = star.color
        ctx.fillStyle = star.color
        if (speed > 0 && !respawned) {
          const prevPx = cx + (star.x / prevZ) * cx * 0.9
          const prevPy = cy + (star.y / prevZ) * cy * 0.9
          ctx.lineWidth = size
          ctx.beginPath()
          ctx.moveTo(prevPx, prevPy)
          ctx.lineTo(px, py)
          ctx.stroke()
        } else {
          ctx.fillRect(px - size / 2, py - size / 2, size, size)
        }
      }
      ctx.globalAlpha = 1
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [playing])

  return (
    <div className="app-shell min-h-screen flex flex-col overflow-hidden">
      {showLoading && <LoadingScreen onDone={() => setShowLoading(false)} />}
      <div className="cyber-bg" aria-hidden="true">
        <div className="cyber-grid" />
        <div className="cyber-smoke" />
        <canvas ref={starCanvasRef} className="cyber-stars" aria-hidden="true" />
        <div ref={ambientRef} className="cyber-audio-reactive" />
        <div className="cyber-scanlines" />
        <div className="cyber-vignette" />
      </div>

      <header className="cyber-header flex items-center justify-between px-6 py-4">
        <div className="radio-brand flex items-center gap-3">
          <img src={LOGO_GGXD} alt="Logo Radio GGxD" className="radio-brand__logo" />
          <h1 className="cyber-title text-xl md:text-2xl tracking-tight" aria-label="Radio GGxD">
            RADIO GGXD
          </h1>
          <span className="cyber-live">
            <span className="w-2 h-2 rounded-full bg-[#ffd500] box-shadow-[4px_4px_0_#000]" aria-hidden="true" /> {t('live')}
          </span>
        </div>
        <div className="radio-stats flex items-center gap-4 text-sm">
          <div className="cyber-stats flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00e436] box-shadow-[4px_4px_0_#000]" aria-hidden="true" />
            <span>{listeners.toLocaleString()} {t('listeners')}</span>
          </div>
          {bitrate && <span className="cyber-stats">{bitrate}</span>}
          <div className="lang-selector">
            <button type="button" onClick={() => setLangOpen(v => !v)} className="lang-btn" aria-label={t('changeLang')} aria-expanded={langOpen} aria-haspopup="listbox">
              <Languages size={14} /> {currentLang.short}
            </button>
            {langOpen && (
              <>
                <button type="button" className="lang-backdrop" aria-label={t('changeLang')} onClick={() => setLangOpen(false)} />
                <ul className="lang-menu" role="listbox">
                  {LANGUAGES.map(l => (
                    <li key={l.id}>
                      <button type="button" role="option" aria-selected={l.id === lang} className={`lang-option${l.id === lang ? ' lang-option--active' : ''}`} onClick={() => changeLang(l.id)}>
                        {l.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <button onClick={() => setGamesOpen(true)} className="games-header-btn" aria-label={t('openGames')}>
            <Gamepad2 size={14} /> {t('games')}
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-4 md:gap-5 p-4 md:p-5 overflow-hidden">
        <section className="cyber-card p-6 flex flex-col items-center justify-between">
          <ArtistSlideshow photos={artistPhotos} />
          <div className="cyber-cover-frame">
            <img
              src={cover || LOGO_GGXD}
              alt={track.hasMetadata ? t('coverAlt', { title: track.title, artist: track.artist }) : t('defaultCoverAlt')}
              className="cyber-cover"
            />
          </div>
          <div className="cyber-track-info mt-4">
            <h2 className="cyber-track-title" title={track.title}>
              {track.title}
            </h2>
            <p className="cyber-track-artist">{track.artist}</p>
            <span className="cyber-track-album">
              {track.album || t('liveFallback')}
            </span>
          </div>
        </section>

        <div className="cyber-controls">
          <button
            onClick={() => setMuted(!muted)}
            className="cyber-btn-volume"
            aria-label={muted ? t('unmute') : t('mute')}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={muted ? 0 : volume}
            onChange={e => { setVolume(+e.target.value); setMuted(false) }}
            className="cyber-volume-slider"
            aria-label={t('volume')}
          />
          <button
            onClick={() => playing ? pause() : play()}
            disabled={loading}
            className={`cyber-btn-play ${playing ? 'playing' : ''}`}
            aria-label={loading ? t('loadingAudio') : playing ? t('pauseRadio') : t('playRadio')}
          >
            {loading ? <span className="text-xs">…</span> : playing ? <Pause size={24} /> : <Play size={24} />}
          </button>
        </div>

        <LyricsPanel track={track} refreshToken={lyricsRefreshToken} />
      </main>

      <footer className="cyber-footer px-6 py-4">
        <div className="flex items-center justify-between">
          <canvas ref={canvasRef} className="w-full h-16 flex-1 min-w-0" />
          <a
            href="https://www.instagram.com/igorppenha/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex-none whitespace-nowrap ml-4 text-[0.7rem] text-[#ffd500]/80 hover:text-[#ffd500] transition-colors underline underline-offset-4"
          >
            {t('developedBy')}
          </a>
        </div>
      </footer>
      <GamesRoom open={gamesOpen} onClose={() => setGamesOpen(false)} />
    </div>
  )
}