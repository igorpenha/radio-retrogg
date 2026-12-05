const WHATSAPP_NUMBER = '5586998322715'

export function createSongRequestUrl(request) {
  const cleanRequest = request.trim()
  if (!cleanRequest) throw new TypeError('A music request is required.')

  const message = [
    'Olá! Gostaria de pedir uma música na Radio Sunset.',
    `Pedido: ${cleanRequest}`,
  ].join('\n')
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`
}
