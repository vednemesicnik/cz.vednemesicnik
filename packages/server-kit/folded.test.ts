import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { folded } from './folded.ts'

describe('folded', () => {
  it('drops the diacritics and the case, whichever way the letters were written', () => {
    assert.equal(folded('Králová'), 'kralova')
    assert.equal(folded('ŘÍHA'.normalize('NFD')), 'riha')
  })
})
