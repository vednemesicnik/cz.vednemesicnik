import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { hasKeyCharacters, KEY_MAX_LENGTH, suggestedKey } from './board-key.ts'

describe('the key a name suggests', () => {
  it('drops diacritics and joins words with one hyphen', () => {
    assert.equal(suggestedKey('Výbor'), 'vybor')
    assert.equal(suggestedKey('Ples 2026'), 'ples-2026')
    assert.equal(suggestedKey('  Šéfredakce & grafika!  '), 'sefredakce-grafika')
    assert.equal(suggestedKey('???'), '')
  })

  it('always fits and never ends with a hyphen', () => {
    let name = 'Mediální partnerství a akce spolku a2027'
    assert.equal([...name].length, KEY_MAX_LENGTH)
    assert.equal(suggestedKey(name), 'medialni-partnerstvi-a-akce-spolku-a2027')
    assert.equal(suggestedKey(`${'a'.repeat(39)} b`), 'a'.repeat(39))
    assert.equal(suggestedKey(`(${'a'.repeat(50)}`), 'a'.repeat(KEY_MAX_LENGTH))
  })
})

describe('hasKeyCharacters', () => {
  it('takes lower-case letters without diacritics, digits and a hyphen alone', () => {
    assert.equal(hasKeyCharacters('ples-2026'), true)
    for (let text of ['', 'Vybor', 'výbor', 'ples 2026', 'ples/2026', 'ples_2026']) {
      assert.equal(hasKeyCharacters(text), false, text)
    }
  })
})
