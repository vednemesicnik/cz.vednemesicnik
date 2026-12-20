import { createHash } from 'node:crypto'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  CODE_ALPHABET,
  CODE_LENGTH,
  codeMatches,
  hashSecret,
  newCode,
  normalizeCodeInput,
} from './code.ts'

describe('the code', () => {
  it('is eight characters from the alphabet without look-alikes', () => {
    for (let index = 0; index < 200; index += 1) {
      let code = newCode()
      assert.equal(code.length, CODE_LENGTH)
      for (let character of code) assert.ok(CODE_ALPHABET.includes(character), code)
    }
    for (let lookalike of ['0', 'O', '1', 'I', 'L']) {
      assert.equal(CODE_ALPHABET.includes(lookalike), false, lookalike)
    }
  })

  it('is stored as SHA-256 only', () => {
    assert.equal(hashSecret('K7M29XQP'), createHash('sha256').update('K7M29XQP').digest('hex'))
    assert.match(hashSecret('K7M29XQP'), /^[0-9a-f]{64}$/)
    assert.notEqual(hashSecret('K7M29XQP'), hashSecret('K7M29XQR'))
  })

  it('matches as typed in parts and in lower case', () => {
    let stored = hashSecret('K7M29XQP')
    assert.equal(normalizeCodeInput(' k7m2-9xqp '), 'K7M29XQP')
    assert.equal(codeMatches('k7m2 9xqp', stored), true)
    assert.equal(codeMatches('K7M29XQR', stored), false)
    assert.equal(codeMatches('', stored), false)
  })
})
