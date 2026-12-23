import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { plainText } from './plain-text.ts'

describe('a plain text', () => {
  it('has composed letters and single spaces', () => {
    assert.equal(plainText(' Hana\u00a0 Dvor\u030ca\u0301kova\u0301\n'), 'Hana Dvořáková')
  })

  it('has no invisible character, which leaves no space behind', () => {
    let invisible = ['\u200b', '\u00ad', '\u200e', '\u202a', '\u2060', '\u2069', '\ufeff']
    for (let character of invisible) {
      let name = `${character}Hana Dvo${character}řáková${character}`
      assert.equal(plainText(name), 'Hana Dvořáková', character.codePointAt(0)?.toString(16))
    }
    assert.equal(plainText(' \u200b '), '')
  })

  it('composes a letter an invisible character parted from its accent', () => {
    assert.equal(plainText('Dvor\u200b\u030cák'), 'Dvořák')
  })

  it('keeps the characters some scripts spell a name with', () => {
    for (let name of ['علی\u200cرضا', 'ක්\u200dරිස්', 'ᠠᠨ\u180eᠠ']) {
      assert.equal(plainText(name), name.normalize('NFC'))
    }
  })
})
