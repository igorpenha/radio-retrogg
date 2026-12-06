# Logo e ícones da Radio GGxD

## Fonte única da logo

A logo (criada no Canva, estilo pixel retrô) vive embutida em
`src/assets/logoGgxd.js` como PNG 512x512 em base64. Ela é usada:

- no cabeçalho do site (`src/App.jsx`);
- como capa padrão quando a faixa não tem capa (`src/config/radioConfig.js`
  — `DEFAULT_COVER`);
- como favicon, via `public/favicon-ggxd.svg`.

Os arquivos PNG/ICO não ficam no GitHub (o push usado aqui só aceita
arquivos de texto). Eles são gerados no PC na hora do build.

## Gerar os arquivos de ícone

Na pasta do projeto, rode:

```powershell
node scripts/extract-app-icons.mjs
```

Ele gera:

- `public/logo-ggxd.png` — logo PNG para o site;
- `assets/icon.png` — ícone fonte do Capacitor (Android);
- `build/radio_sunset_desktop.ico` — ícone do instalador Windows
  (Electron). O `package.json` já aponta para ele (`build.icon` e NSIS),
  então o build do PC passa a usar a logo nova sem mudar nada.

## Build Android (Capacitor)

1. Rode o script acima.
2. Se ainda não tiver o gerador de ícones: `pnpm add -D @capacitor/assets`
3. Gere os ícones do Android:
   `npx @capacitor/assets generate --iconBackgroundColor "#14082b" --splashBackgroundColor "#14082b"`
4. Sincronize e builde normalmente (`npx cap sync android` e o build do
   Android Studio / Gradle).

## Build PC (Electron)

1. Rode o script acima.
2. Builde o instalador normalmente — o Electron Builder usa
   `build/radio_sunset_desktop.ico`, que agora é a logo nova.

Se o instalador reclamar do `.ico`, converta `public/logo-ggxd.png` para
`.ico` num conversor online e salve como `build/radio_sunset_desktop.ico`.
