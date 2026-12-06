// Jogos de emulador (EmulatorJS, roda no navegador).
// As ROMs ficam em public/roms/<sistema>/ no PC do Igor e NAO vao para o
// GitHub (arquivos binarios). Para adicionar um jogo:
//   1) copie a ROM para public/roms/<sistema>/
//   2) adicione uma linha aqui com o core certo:
//      snes (.smc/.sfc) | nes (.nes) | gba (.gba) | gb (.gb) | gbc (.gbc)
//      genesis (.md) | n64 (.z64) | nds (.nds)
export const EMULATOR_GAMES = [
  { id: 'super-mario-world', title: 'Super Mario World', system: 'snes', systemLabel: 'SNES', core: 'snes', file: 'Super Mario World (USA).smc' },
]

export function emulatorGameUrl(game) {
  return `/roms/${game.system}/${encodeURIComponent(game.file)}`
}
