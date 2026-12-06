import { useEffect, useRef, useState } from 'react'
import { emulatorGameUrl } from '../config/emulatorGames.js'

const LOADER_URL = 'https://cdn.emulatorjs.org/stable/data/loader.js'

// Player de emulador (EmulatorJS via CDN). Suporta teclado e joystick
// (conecte o controle e aperte qualquer botao que ele assume).
export default function EmulatorPlayer({ game, onClose }) {
  const containerRef = useRef(null)
  const [status, setStatus] = useState('loading')

  useEffect(() => {
    const container = containerRef.current
    if (!container) return undefined
    let cancelled = false

    let numericId = 1
    for (const ch of game.id) numericId = ((numericId * 31 + ch.charCodeAt(0)) >>> 0) || 1

    window.EJS_player = `#${container.id}`
    window.EJS_core = game.core
    window.EJS_gameUrl = emulatorGameUrl(game)
    window.EJS_gameName = game.title
    window.EJS_gameID = numericId
    window.EJS_pathtodata = 'https://cdn.emulatorjs.org/stable/data/'
    // startOnLoaded precisa de um clique DEPOIS do carregamento; como o
    // clique no menu acontece antes, o emulador travava na tela preta.
    // Com false, o proprio player mostra o botao Jogar para comecar.
    window.EJS_startOnLoaded = false
    window.EJS_ready = () => { if (!cancelled) setStatus('ready') }
    window.EJS_onGameStart = () => { if (!cancelled) setStatus('ready') }

    try { window.EJS_emulator?.gameManager?.toggleMainLoop?.(false) } catch { /* sem emulador ativo */ }
    delete window.EJS_emulator
    container.innerHTML = ''

    const script = document.createElement('script')
    script.src = LOADER_URL
    script.async = true
    script.onerror = () => { if (!cancelled) setStatus('error') }
    document.body.appendChild(script)

    return () => {
      cancelled = true
      try { window.EJS_emulator?.gameManager?.toggleMainLoop?.(false) } catch { /* sem emulador ativo */ }
      delete window.EJS_emulator
      if (container) container.innerHTML = ''
      script.remove()
    }
  }, [game])

  return (
    <div>
      <p className="games-status">{game.title} — {game.systemLabel}</p>
      <div id={`emulator-${game.id}`} ref={containerRef} className="emulator-player" />
      {status === 'loading' && <p className="games-score">Carregando emulador...</p>}
      {status === 'ready' && <p className="games-score">Emulador pronto — clique em Jogar dentro da tela para comecar.</p>}
      {status === 'error' && <p className="games-score">Nao foi possivel carregar o emulador. Verifique a internet e se a ROM esta em public/roms/{game.system}/</p>}
      <div className="tetris-buttons">
        <button className="games-btn" onClick={onClose}>Voltar aos jogos</button>
      </div>
      <p className="games-score">Teclado: setas + Z/X/A/S · Joystick: conecte o controle e aperte qualquer botao</p>
    </div>
  )
}
