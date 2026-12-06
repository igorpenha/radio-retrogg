// Player de emulador via WebRetro (RetroArch em WebAssembly, core snes9x).
// Substitui o EmulatorJS: o player dele travava na tela preta nos testes.
// O WebRetro roda num iframe da instancia oficial e busca a ROM na URL do
// proprio site (por isso o servidor dev libera CORS para os arquivos).
const WEBRETRO_URL = 'https://binbashbanana.github.io/webretro/'

const WEBRETRO_CORES = {
  snes: 'snes9x',
  nes: 'nestopia',
  gba: 'mgba',
  gb: 'gambatte',
  gbc: 'gambatte',
  genesis: 'genesis_plus_gx',
  n64: 'mupen64plus_next',
  nds: 'melonds',
}

export default function EmulatorPlayer({ game, onClose }) {
  const core = WEBRETRO_CORES[game.core] || 'snes9x'
  const romUrl = `${window.location.origin}/roms/${game.system}/${encodeURIComponent(game.file)}`
  const src = `${WEBRETRO_URL}?core=${core}&rom=${encodeURIComponent(romUrl)}&forcestartbutton`

  return (
    <div>
      <p className="games-status">{game.title} — {game.systemLabel}</p>
      <iframe title={`${game.title} (${game.systemLabel})`} src={src} className="emulator-player" allowFullScreen />
      <p className="games-score">Carregando o jogo... quando aparecer, clique em Start dentro do emulador para comecar.</p>
      <div className="tetris-buttons">
        <button className="games-btn" onClick={onClose}>Voltar aos jogos</button>
      </div>
      <p className="games-score">Teclado: setas + Z/X/A/S · Joystick: conecte o controle e aperte qualquer botao</p>
    </div>
  )
}
