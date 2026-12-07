import { useEffect, useRef, useState } from 'react'
import { emulatorGameUrl } from '../config/emulatorGames.js'
import { t } from '../i18n/translations.js'

const LOADER_URL = 'https://cdn.emulatorjs.org/stable/data/loader.js'

// Player de emulador (EmulatorJS via CDN). Suporta teclado e joystick
// (conecte o controle e aperte qualquer botao que ele assume).
export default function EmulatorPlayer({ game, onClose }) {
  const containerRef = useRef(null)
  const [status, setStatus] = useState('loading')
  // Guarda qual jogo ja esta com o loader a caminho. O modo dev do React
  // (StrictMode) roda este efeito 2 vezes seguidas: sem o guarda, o loader
  // executava duas vezes e as duas instancias brigavam pelo mesmo
  // container, deixando a tela preta sem o botao Jogar.
  const bootedGameRef = useRef(null)
  const scriptRef = useRef(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return undefined

    let numericId = 1
    for (const ch of game.id) numericId = ((numericId * 31 + ch.charCodeAt(0)) >>> 0) || 1

    window.EJS_player = `#${container.id}`
    window.EJS_core = game.core
    window.EJS_gameUrl = emulatorGameUrl(game)
    window.EJS_gameName = game.title
    window.EJS_gameID = numericId
    window.EJS_pathtodata = 'https://cdn.emulatorjs.org/stable/data/'
    // O proprio player mostra o botao Jogar quando termina de carregar.
    window.EJS_startOnLoaded = false
    window.EJS_ready = () => setStatus('ready')
    window.EJS_onGameStart = () => setStatus('ready')

    if (bootedGameRef.current !== game.id) {
      // Derruba o emulador anterior (troca de jogo) antes de subir o novo.
      try { window.EJS_emulator?.gameManager?.toggleMainLoop?.(false) } catch { /* sem emulador ativo */ }
      delete window.EJS_emulator
      container.innerHTML = ''
      if (scriptRef.current) { scriptRef.current.remove(); scriptRef.current = null }

      const script = document.createElement('script')
      script.src = LOADER_URL
      script.async = true
      script.onerror = () => setStatus('error')
      scriptRef.current = script
      bootedGameRef.current = game.id
      document.body.appendChild(script)
    }

    return () => {
      try { window.EJS_emulator?.gameManager?.toggleMainLoop?.(false) } catch { /* sem emulador ativo */ }
      delete window.EJS_emulator
      if (container) container.innerHTML = ''
      // Nao remove o script nem zera bootedGameRef aqui: no StrictMode o
      // segundo mount precisa saber que o loader ja esta a caminho.
      // Quando o componente desmonta de verdade (sair do emulador), a
      // instancia some junto e as refs nascem zeradas na proxima vez.
    }
  }, [game])

  return (
    <div>
      <p className="games-status">{game.title} — {game.systemLabel}</p>
      <div id={`emulator-${game.id}`} ref={containerRef} className="emulator-player" />
      {status === 'loading' && <p className="games-score">{t('emuLoading')}</p>}
      {status === 'ready' && <p className="games-score">{t('emuReady')}</p>}
      {status === 'error' && <p className="games-score">{t('emuError', { system: game.system })}</p>}
      <div className="tetris-buttons">
        <button className="games-btn" onClick={onClose}>{t('backToGames')}</button>
      </div>
      <p className="games-score">{t('emuKeys')}</p>
    </div>
  )
}
