# Radio Sunset: Icecast via Cloudflare Tunnel

## Arquitetura atual

- O frontend continua hospedado na Vercel.
- O Icecast roda no PC na porta `8000`.
- O túnel nomeado `project-sirius-tunnel` publica o Icecast em `https://sunset.igorfucknsystem.com.br`.
- Stream: `https://sunset.igorfucknsystem.com.br/stream.mp3`
- Status/metadados: `https://sunset.igorfucknsystem.com.br/status-json.xsl`

Mantenha o PC, o Icecast e o Cloudflare Tunnel ativos. DuckDNS, Caddy e hostnames temporários `trycloudflare.com` não fazem parte da configuração atual da rádio.

## Variáveis de ambiente

Use estes valores em `.env.local`, `.env.example` e nas variáveis Production da Vercel:

```env
VITE_STREAM_URL=https://sunset.igorfucknsystem.com.br/stream.mp3
VITE_STATUS_JSON_URL=https://sunset.igorfucknsystem.com.br/status-json.xsl
```

Em desenvolvimento, `radioConfig.js` converte essas URLs em caminhos relativos. O proxy do Vite encaminha `/stream.mp3` e `/status-json.xsl` para `http://127.0.0.1:8000`, permitindo testar contra o Icecast local sem mudar as URLs oficiais.

## Inicialização local

1. Inicie o Icecast e o encaminhamento local para WSL, se aplicável:

   ```powershell
   .\start-icecast-proxy.ps1
   ```

2. Inicie o túnel Cloudflare configurado, se ainda não estiver rodando:

   ```powershell
   cloudflared tunnel run project-sirius-tunnel
   ```

3. Inicie a sincronização do fallback de metadados em outro terminal:

   ```powershell
   .\sync-track.ps1
   ```

4. Inicie o frontend:

   ```powershell
   pnpm dev
   ```

## Testes antes de publicar

Verifique primeiro o Icecast local:

```powershell
curl.exe -i http://127.0.0.1:8000/status-json.xsl
curl.exe -i --max-time 5 http://127.0.0.1:8000/stream.mp3
```

O status deve responder `200`. O stream pode responder `404` enquanto nenhum encoder estiver conectado ao mountpoint `/stream.mp3`.

Verifique também o hostname público e CORS:

```powershell
curl.exe -i -H "Origin: http://localhost:5173" https://sunset.igorfucknsystem.com.br/status-json.xsl
curl.exe -i -H "Origin: https://radio-sunset.vercel.app" https://sunset.igorfucknsystem.com.br/status-json.xsl
curl.exe -sS -D - -o NUL --max-time 5 https://sunset.igorfucknsystem.com.br/stream.mp3
```

Confirme que as respostas do status incluem `Access-Control-Allow-Origin`. O teste do stream pode encerrar por timeout porque a transmissão permanece aberta; verifique os headers e que uma fonte esteja conectada.

Por fim, abra `http://localhost:5173` e confirme o áudio e os metadados. O app consulta o Icecast a cada 3 segundos, usa `/tocando.txt` quando não há título no Icecast e tenta novamente uma vez após uma falha de rede.

Nenhum deploy é feito por estes passos. Quando a validação local e do hostname público estiver concluída, publique as variáveis Production na Vercel e faça o deploy separadamente.
