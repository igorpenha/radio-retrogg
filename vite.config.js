import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: ['radiosunset.igorfucknsystem.com.br', 'radioggxd.igorfucknsystem.com.br'],
    // O player WebRetro (iframe de outro dominio) busca a ROM aqui.
    headers: { 'Access-Control-Allow-Origin': '*' },
  },
  server: {
    host: '0.0.0.0',
    port: 5180,
    strictPort: false,
    allowedHosts: ['radiosunset.igorfucknsystem.com.br', 'radioggxd.igorfucknsystem.com.br'],
    // O player WebRetro (iframe de outro dominio) busca a ROM aqui.
    headers: { 'Access-Control-Allow-Origin': '*' },
    watch: {
      ignored: [
        '**/tocando.txt',
        '**/tocando.txt.*.tmp',
        '**/*now-playing*.{txt,json}',
        '**/*telemetry*.{txt,json}',
      ],
    },
    proxy: {
      '/stream.mp3': 'http://127.0.0.1:8000',
      '/status-json.xsl': 'http://127.0.0.1:8000',
    },
  },
})