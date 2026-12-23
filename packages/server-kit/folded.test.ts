import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { folded } from './folded.ts'

describe('folded', () => {
  it('drops the diacritics and the case, whichever way the letters were written', () => {
    assert.equal(folded('Králová'), 'kralova')
    assert.equal(folded('ŘÍHA'.normalize('NFD')), 'riha')
  })

  it('drops the characters nobody sees, the joiners too', () => {
    for (let character of ['\u200b', '\u00ad', '\u200c', '\u200d', '\u200e', '\ufeff']) {
      assert.equal(folded(`Krá${character}lová`), 'kralova', character.codePointAt(0)?.toString(16))
    }
  })
})
