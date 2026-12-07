import { Music2 } from 'lucide-react'
import { t } from '../i18n/translations.js'
import { useLyrics } from '../hooks/useLyrics.js'

export default function LyricsPanel({ track, refreshToken }) {
  const { text, status } = useLyrics(track.hasMetadata ? track : null, refreshToken)

  return (
    <section
      className="lyrics-panel glass rounded-none flex flex-1 min-h-0 flex-col overflow-hidden relative"
      aria-label={t('lyrics')}
    >
      <header className="lyrics-header flex items-center justify-between px-5 py-4 border-b border-white/10">
        <div>
          <div className="lyrics-heading flex items-center gap-2 text-sm font-semibold tracking-wide">
            <Music2 size={16} aria-hidden="true" />
            <h3>{t('lyrics')}</h3>
          </div>
          <p className="lyrics-track text-xs text-white/55 mt-1 truncate">{track.title} · {track.artist}</p>
        </div>
      </header>

      <div className="lyrics-scroll flex-1 overflow-y-auto overscroll-contain px-5 py-6" aria-live="polite">
        {status === 'loading' ? (
          <p className="lyrics-message">{t('searchingLyrics')}</p>
        ) : !text ? (
          <div className="lyrics-message">
            <Music2 size={28} className="lyrics-empty-icon mx-auto mb-3" aria-hidden="true" />
            <p>{t('lyricsUnavailable')}</p>
          </div>
        ) : (
          <p className="lyrics-text">{text}</p>
        )}
      </div>
    </section>
  )
}
