import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeMetadataText } from './normalizeMetadataText.js'

describe('normalizeMetadataText', () => {
  it('repairs Portuguese accents in Icecast titles', () => {
    assert.equal(
      normalizeMetadataText('Apanhador SÃ³ - CartÃ£o Postal'),
      'Apanhador Só - Cartão Postal',
    )
  })

  it('repairs UTF-8 symbols decoded as Windows-1252', () => {
    assert.equal(
      normalizeMetadataText('Banda â€“ Ao vivo â€™'),
      'Banda – Ao vivo ’',
    )
  })

  it('repairs text that was incorrectly decoded twice', () => {
    assert.equal(normalizeMetadataText('CartÃƒÂ£o Postal'), 'Cartão Postal')
  })

  it('leaves already-correct metadata unchanged', () => {
    assert.equal(normalizeMetadataText('Apanhador Só - Cartão Postal'), 'Apanhador Só - Cartão Postal')
  })
})
