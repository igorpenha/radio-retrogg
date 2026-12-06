// Gera os arquivos de icone da Radio GGxD a partir da logo embutida em
// src/assets/logoGgxd.js (unica fonte da logo no repo).
// Rode antes de buildar para Android ou PC:
//   node scripts/extract-app-icons.mjs
// Arquivos gerados (binarios, nao vao para o GitHub):
//   public/logo-ggxd.png          - logo PNG 512x512 para o site
//   assets/icon.png               - icone fonte do Capacitor (Android)
//   build/radio_sunset_desktop.ico - icone do instalador Windows (Electron)
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LOGO_GGXD } from '../src/assets/logoGgxd.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const png = Buffer.from(LOGO_GGXD.replace(/^data:image\/png;base64,/, ''), 'base64')

function write(rel, data) {
  const path = join(root, rel)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data)
  console.log('gerado:', rel)
}

write('public/logo-ggxd.png', png)
write('assets/icon.png', png)

// ICO do Windows com o PNG embutido (formato aceito desde o Windows Vista).
const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(1, 4)
const entry = Buffer.alloc(16)
entry[0] = 0 // 0 = 256px
entry[1] = 0
entry[2] = 0
entry[3] = 0
entry.writeUInt16LE(1, 4)
entry.writeUInt16LE(32, 6)
entry.writeUInt32LE(png.length, 8)
entry.writeUInt32LE(22, 12)
write('build/radio_sunset_desktop.ico', Buffer.concat([header, entry, png]))

console.log('Pronto! Veja docs/LOGO_E_ICONES.md para os passos de cada build.')
