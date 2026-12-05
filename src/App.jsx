import { useState, useRef, useEffect, useCallback } from 'react'
import { Play, Pause, Volume2, VolumeX } from 'lucide-react'
import { radioConfig } from './config/radioConfig.js'
import LyricsPanel from './components/LyricsPanel.jsx'

const { STREAM_URL, STATUS_JSON_URL, POLLING_INTERVAL, DEFAULT_COVER } = radioConfig
const STATUS_FETCH_TIMEOUT = 8000
const LOCAL_TRACK_TIMEOUT = 3000
const FALLBACK_LOOKUP_INTERVAL = 30_000

function cleanMetadataText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function parseTitle(raw, sourceArtist = '') {
  if (!raw) return { artist: sourceArtist, track: '' }
  const parts = raw.split(' - ')
  if (parts.length >= 2) return { artist: sourceArtist || parts[0].trim(), track: parts.slice(1).join(' - ').trim() }
  return { artist: sourceArtist, track: raw.trim() }
}

function getSourceTitle(source) {
  const artist = cleanMetadataText(source?.artist)
  const isGeneric = value => /^(?:radio sunset|ao vivo|live|radio sunset\s*-\s*(?:ao vivo|live))$/i.test(value)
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
      artist: item.artistName || '',
      album: item.collectionName || '',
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
  const [track, setTrack] = useState({ title: 'Ao Vivo', artist: 'Radio Sunset', album: '', hasMetadata: false })
  const [cover, setCover] = useState('')
  const [status, setStatus] = useState('offline')
  const [lyricsRefreshToken, setLyricsRefreshToken] = useState(0)
  const canvasRef = useRef(null)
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
            finalRawTitle = text.replace(/^\uFEFF/, '').trim()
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
          title: parsedTitle || 'Ao Vivo',
          artist: parsedArtist || 'Radio Sunset',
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
                  album: resolved.album || 'Radio Sunset',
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
    const themeColors = getComputedStyle(c)
    const waveStartColor = themeColors.getPropertyValue('--color-neon-cyan').trim() || '#00e436'
    const waveEndColor = themeColors.getPropertyValue('--color-magenta').trim() || '#ff2e88'
    const waveGlowColor = themeColors.getPropertyValue('--color-sunset-pink').trim() || '#ff2e88'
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
      const gradient = ctx.createLinearGradient(0, 0, c.width, 0)
      gradient.addColorStop(0, waveStartColor)
      gradient.addColorStop(1, waveEndColor)
      const points = Math.max(128, Math.ceil(c.width / 8))
      const time = Date.now() / 350

      const drawWave = (scale, phase, opacity) => {
        ctx.beginPath()
        ctx.moveTo(0, c.height)

        for (let point = 0; point <= points; point++) {
          const progress = point / points
          const position = progress * c.width
          let energy

          if (data?.length) {
            const sample = Math.min(data.length - 1, progress * (data.length - 1) + phase)
            const lower = Math.floor(sample)
            const upper = Math.min(data.length - 1, lower + 1)
            const blend = sample - lower
            energy = (data[lower] * (1 - blend) + data[upper] * blend) / 255
          } else if (playing) {
            energy = 0.2 + (Math.sin(time + progress * 12 + phase) * 0.5 + 0.5) * 0.3
          } else {
            energy = 0.015
          }

          const envelope = Math.sin(progress * Math.PI)
          const ripple = playing ? Math.sin(time + progress * 22 + phase) * 0.06 : 0
          const amplitude = c.height * Math.max(0.015, 0.06 + energy * 0.62 + ripple) * envelope * scale
          ctx.lineTo(position, c.height - amplitude)
        }

        ctx.lineTo(c.width, c.height)
        ctx.closePath()
        ctx.globalAlpha = opacity
        ctx.fillStyle = gradient
        ctx.shadowBlur = opacity > 0.5 ? 14 : 4
        ctx.shadowColor = waveGlowColor
        ctx.fill()
      }

      drawWave(0.68, 5, 0.3)
      drawWave(1, 0, 1)
      ctx.globalAlpha = 1
      ctx.shadowBlur = 0
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      cancelAnimationFrame(raf)
      resizeObserver.disconnect()
      window.removeEventListener('resize', resize)
    }
  }, [playing])

  return (
    <div className="app-shell min-h-screen flex flex-col overflow-hidden">
      <div className="cyber-bg" aria-hidden="true">
        <div className="cyber-grid" />
        <div className="cyber-smoke" />
        <div ref={ambientRef} className="cyber-audio-reactive" />
        <div className="cyber-scanlines" />
        <div className="cyber-vignette" />
      </div>

      <header className="cyber-header flex items-center justify-between px-6 py-4">
        <div className="radio-brand flex items-center gap-3">
          <span className="radio-brand__mark" aria-hidden="true" />
          <h1 className="cyber-title text-xl md:text-2xl tracking-tight" aria-label="Radio Sunset">
            RADIO SUNSET
          </h1>
          <span className="cyber-live">
            <span className="w-2 h-2 rounded-full bg-[#ffd500] box-shadow-[4px_4px_0_#000]" aria-hidden="true" /> AO VIVO
          </span>
        </div>
        <div className="radio-stats flex items-center gap-4 text-sm">
          <div className="cyber-stats flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00e436] box-shadow-[4px_4px_0_#000]" aria-hidden="true" />
            <span>{listeners.toLocaleString()} ouvintes</span>
          </div>
          {bitrate && <span className="cyber-stats">{bitrate}</span>}
          <span className={`py-0.5 px-2 rounded border border-white/20 text-[0.7rem] ${status === 'online' ? 'text-[#00e436] border-[#00e436]/50' : 'text-[#ff2e88] border-[#ff2e88]/50'}`} role="status">
            {status === 'online' ? 'Online' : 'Offline'}
          </span>
        </div>
      </header>

      <main className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-6 p-6 overflow-hidden">
        <section className="cyber-card p-6 flex flex-col items-center justify-center">
          <div className="cyber-cover-frame">
            <img
              src={cover || 'https://via.placeholder.com/600x600/14082b/ffd500?text=RADIO+SUNSET'}
              alt={track.hasMetadata ? `Capa de ${track.title} por ${track.artist}` : 'Capa padrão da Radio Sunset'}
              className="cyber-cover"
            />
          </div>
          <div className="cyber-track-info mt-6">
            <h2 className="cyber-track-title" title={track.title}>
              {track.title}
            </h2>
            <p className="cyber-track-artist">{track.artist}</p>
            <span className="cyber-track-album">
              {track.album || 'Ao Vivo'}
            </span>
          </div>
        </section>

        <div className="cyber-controls">
          <button
            onClick={() => setMuted(!muted)}
            className="cyber-btn-volume"
            aria-label={muted ? 'Ativar som' : 'Silenciar'}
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
            aria-label="Volume"
          />
          <button
            onClick={() => playing ? pause() : play()}
            disabled={loading}
            className={`cyber-btn-play ${playing ? 'playing' : ''}`}
            aria-label={loading ? 'Carregando áudio' : playing ? 'Pausar rádio' : 'Tocar rádio'}
          >
            {loading ? <span className="text-xs">…</span> : playing ? <Pause size={24} /> : <Play size={24} />}
          </button>
        </div>

        <LyricsPanel track={track} refreshToken={lyricsRefreshToken} />
      </main>

      <footer className="cyber-footer px-6 py-4">
        <div className="flex items-center justify-between">
          <canvas ref={canvasRef} className="w-full h-12" />
          <a
            href="https://www.instagram.com/igorppenha/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[0.7rem] text-[#ffd500]/80 hover:text-[#ffd500] transition-colors underline underline-offset-4"
          >
            Desenvolvido por igorppenha
          </a>
        </div>
      </footer>
    </div>
  )
}