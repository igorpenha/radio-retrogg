import { useEffect, useRef, useState } from 'react'
import { LOGO_GGXD } from '../assets/logoGgxd.js'
import { t } from '../i18n/translations.js'

// Som retro 8-bit (WebAudio, sem arquivo): arpejo C-E-G-C-E.
// O navegador pode silenciar o audio no primeiro acesso sem interacao;
// nesse caso o loading continua visual e o som fica para a proxima visita.
function playRetroJingle() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    const master = ctx.createGain()
    master.gain.value = 0.12
    master.connect(ctx.destination)
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]
    notes.forEach((freq, i) => {
      const start = ctx.currentTime + i * 0.13
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'square'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(1, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + (i === notes.length - 1 ? 0.3 : 0.12))
      osc.connect(gain)
      gain.connect(master)
      osc.start(start)
      osc.stop(start + 0.35)
    })
    setTimeout(() => ctx.close().catch(() => {}), 2500)
  } catch { /* audio indisponivel */ }
}

const EQ_COLORS = ['#00e436', '#ff2e88', '#ffd500', '#00e5ff']

export default function LoadingScreen({ onDone }) {
  const [progress, setProgress] = useState(0)
  const [fading, setFading] = useState(false)
  const doneRef = useRef(false)

  useEffect(() => {
    playRetroJingle()
    const id = setInterval(() => {
      setProgress(p => Math.min(100, p + 2.5))
    }, 60)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (progress < 100 || doneRef.current) return
    doneRef.current = true
    setFading(true)
    const t = setTimeout(() => onDone?.(), 450)
    return () => clearTimeout(t)
  }, [progress, onDone])

  return (
    <div className={`loading-screen ${fading ? 'loading-fade' : ''}`} role="status" aria-label={`${t('loading')} Radio GGxD`}>
      <div className="loading-stars" aria-hidden="true">
        {Array.from({ length: 24 }, (_, i) => (
          <span key={i} className="loading-star" style={{ left: `${(i * 41) % 100}%`, top: `${(i * 29) % 100}%`, animationDelay: `${(i % 8) * 0.25}s` }} />
        ))}
      </div>

      <svg className="loading-waves" viewBox="0 0 200 60" aria-hidden="true">
        <circle cx="100" cy="30" r="12" fill="none" stroke="#ff2e88" strokeWidth="3" strokeDasharray="4 4" className="loading-ring" />
        <circle cx="100" cy="30" r="22" fill="none" stroke="#ffd500" strokeWidth="3" strokeDasharray="4 4" className="loading-ring loading-ring-slow" />
      </svg>

      <img src={LOGO_GGXD} alt="Logo Radio GGxD" className="loading-logo" />

      <svg className="loading-eq" viewBox="0 0 120 36" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <rect
            key={i}
            x={i * 10}
            y="6"
            width="6"
            height="24"
            fill={EQ_COLORS[i % EQ_COLORS.length]}
            className="loading-eq-bar"
            style={{ animationDelay: `${(i % 6) * 0.12}s` }}
          />
        ))}
      </svg>

      <p className="loading-text">{t('loading')}<span className="loading-dots">...</span></p>

      <div className="loading-bar" aria-hidden="true">
        <div className="loading-bar-fill" style={{ width: `${progress}%` }} />
      </div>
      <p className="loading-percent">{Math.floor(progress)}%</p>
    </div>
  )
}
