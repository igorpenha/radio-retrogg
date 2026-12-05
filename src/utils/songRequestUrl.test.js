import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createSongRequestUrl } from './songRequestUrl.js'

describe('createSongRequestUrl', () => {
  it('creates a direct WhatsApp link with the request text and configured number', () => {
    const url = new URL(createSongRequestUrl('  Cartão Postal — Apanhador Só  '))

    assert.equal(url.origin, 'https://wa.me')
    assert.equal(url.pathname, '/5586998322715')
    assert.equal(
      url.searchParams.get('text'),
      [
        'Olá! Gostaria de pedir uma música na Radio Sunset.',
        'Pedido: Cartão Postal — Apanhador Só',
      ].join('\n'),
    )
  })

  it('rejects an empty request', () => {
    assert.throws(() => createSongRequestUrl('  '), {
      name: 'TypeError',
      message: 'A music request is required.',
    })
  })
})
