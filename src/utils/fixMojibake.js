// Desfaz UTF-8 duplamente codificado (mojibake) vindo do Icecast.
// O Icecast decodifica o titulo UTF-8 original como Latin-1 e o
// re-codifica em UTF-8: "組曲" vira "çµæ²". Reverter e o inverso:
// cada caractere vira um byte Latin-1 e esses bytes sao lidos como UTF-8.
// Textos ja corretos em japones, coreano, chines, russo ou alemao nao
// sao tocados: qualquer caractere acima de U+00FF aborta a correcao,
// e a decodificacao UTF-8 tem que ser valida (fatal). Sem checagem de
// round-trip: o TextDecoder ISO-8859-1 do navegador mapeia os bytes
// 0x80-0x9F para Windows-1252, o que quebraria a comparacao.
export function fixMojibake(value) {
  if (typeof value !== 'string' || !value) return value
  if (!/[^\x00-\x7F]/.test(value)) return value
  for (const ch of value) {
    if (ch.charCodeAt(0) > 255) return value
  }
  try {
    const bytes = Uint8Array.from([...value], ch => ch.charCodeAt(0))
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return decoded === value ? value : decoded
  } catch {
    return value
  }
}
