import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createKeySuggestion, hasKeyCharacters, KEY_MAX_LENGTH, suggestedKey } from './board-key.ts'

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

describe('the key while the name is typed', () => {
  const NOTHING_SENT = { isKeyRefused: false, key: '', name: '' }

  it('follows the name until a key of one’s own, and again once that is cleared', () => {
    let suggestion = createKeySuggestion(NOTHING_SENT)
    suggestion.follow('Výbor', '')
    assert.equal(suggestion.key(), 'vybor')
    suggestion.write('rada')
    suggestion.follow('Výbor spolku', 'rada')
    assert.equal(suggestion.key(), 'rada')
    suggestion.write('')
    suggestion.follow('Výbor', '')
    assert.equal(suggestion.key(), 'vybor')
  })

  it('keeps a key written before the script came', () => {
    let suggestion = createKeySuggestion(NOTHING_SENT)
    suggestion.follow('Výbor', 'rada')
    suggestion.follow('Výbor spolku', 'rada')
    assert.equal(suggestion.key(), 'rada')
  })

  it('goes on after a refusal elsewhere, never over a refused key', () => {
    let sent = { isKeyRefused: false, key: 'vybor', name: 'Výbor' }
    let elsewhere = createKeySuggestion(sent)
    elsewhere.follow('Rada', 'vybor')
    assert.equal(elsewhere.key(), 'rada')
    let refused = createKeySuggestion({ ...sent, isKeyRefused: true })
    refused.follow('Rada', 'vybor')
    assert.equal(refused.key(), 'vybor')
    refused.follow('Rada spolku', 'nova-rada')
    assert.equal(refused.key(), 'nova-rada', 'corrected before the script came')
  })
})
