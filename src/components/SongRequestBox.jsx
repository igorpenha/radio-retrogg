import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MessageCircle, Phone, X } from 'lucide-react'
import { createSongRequestUrl } from '../utils/songRequestUrl.js'
import { t } from '../i18n/translations.js'

export default function SongRequestBox() {
  const [request, setRequest] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = event => {
      if (event.key === 'Escape') setIsOpen(false)
    }

    window.addEventListener('keydown', handleKeyDown)
    inputRef.current?.focus()
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen])

  const handleSubmit = event => {
    event.preventDefault()
    const url = createSongRequestUrl(request)
    window.open(url, '_blank', 'noopener,noreferrer')
    setRequest('')
    setIsOpen(false)
  }

  return (
    <>
      <button
        type="button"
        className="song-request-trigger inline-flex shrink-0 items-center gap-2 rounded-none border-4 border-black bg-[#00e436]/25 px-3 py-2 text-xs font-bold text-white transition hover:bg-[#00e436]/40 hover:shadow-[4px_4px_0_#000] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls="radio-song-request-dialog"
      >
        <span className="relative flex h-5 w-5 items-center justify-center text-[#00e436]" aria-hidden="true">
          <MessageCircle size={20} strokeWidth={2.2} />
          <Phone size={9} strokeWidth={3} className="absolute" />
        </span>
        <span className="whitespace-nowrap">{t('requestMusic')}</span>
      </button>

      {isOpen && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setIsOpen(false)
          }}
        >
          <section
            id="radio-song-request-dialog"
            className="w-full max-w-md rounded-none border-4 border-black bg-[#1b0f33] p-5 shadow-2xl shadow-black/60 backdrop-blur-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="radio-song-request-title"
          >
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 id="radio-song-request-title" className="text-base font-semibold text-white">
                {t('requestTitle')}
              </h2>
              <button
                type="button"
                className="rounded-none p-2 text-white/60 transition hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                onClick={() => setIsOpen(false)}
                aria-label={t('closeRequest')}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <label className="sr-only" htmlFor="radio-song-request">
                {t('requestPlaceholder')}
              </label>
              <input
                ref={inputRef}
                id="radio-song-request"
                required
                maxLength={180}
                value={request}
                onChange={event => setRequest(event.target.value)}
                placeholder={t('requestPlaceholder')}
                className="min-w-0 flex-1 rounded-none border-[3px] border-black bg-black/50 px-4 py-3 text-sm text-white placeholder:text-white/40 focus:border-[#ffd500] focus:outline-none focus:ring-2 focus:ring-[#ffd500]"
              />
              <button
                type="submit"
                aria-label={t('sendRequest')}
                title={t('sendRequest')}
                className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-none border-[3px] border-black bg-[#00e436] px-4 text-sm font-bold text-black shadow-[4px_4px_0_#000] transition hover:bg-[#ffd500] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span className="relative flex h-6 w-6 items-center justify-center" aria-hidden="true">
                  <MessageCircle size={23} strokeWidth={2.2} />
                  <Phone size={10} strokeWidth={3} className="absolute" />
                </span>
                <span className="whitespace-nowrap">{t('requestMusicUpper')}</span>
              </button>
            </form>
          </section>
        </div>,
        document.body,
      )}
    </>
  )
}
