import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import { ACTIVITY_ANSWERS } from '../domain/activity-answer.ts'
import { readActivityLink, signActivityLink } from './activity-link.server.ts'

const SECRET = 'the-activity-secret-of-the-test-0000'
const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

describe('the signed link of the activity question', () => {
  it('reads back the round and the answer it was signed for', () => {
    for (let answer of ACTIVITY_ANSWERS) {
      let link = { answer, roundId: newRowId() }
      assert.deepEqual(readActivityLink(SECRET, signActivityLink(SECRET, link)), link)
    }
  })

  it('refuses another answer or another round under the same signature', () => {
    let roundId = newRowId()
    let signed = signActivityLink(SECRET, { answer: 'stay', roundId }).slice(-43)
    assert.equal(readActivityLink(SECRET, `${roundId}-leave-${signed}`), null)
    assert.equal(readActivityLink(SECRET, `${newRowId()}-stay-${signed}`), null)
  })

  it('refuses a token altered in any one character, the last one of the signature included', () => {
    let token = signActivityLink(SECRET, { answer: 'stay', roundId: newRowId() })
    for (let index of token.split('').keys()) {
      let other = token[index] === 'a' ? 'b' : 'a'
      assert.equal(
        readActivityLink(SECRET, token.slice(0, index) + other + token.slice(index + 1)),
        null,
      )
    }
    /* Sixty-four last characters, four of which decode to the same bytes. */
    let accepted = [...BASE64URL].filter(
      (last) => readActivityLink(SECRET, token.slice(0, -1) + last) !== null,
    )
    assert.deepEqual(accepted, [token.at(-1)])
  })

  it('refuses a cut, a longer and an empty token, and one signed with another secret', () => {
    let link = { answer: 'leave', roundId: newRowId() } as const
    let token = signActivityLink(SECRET, link)
    let forged = signActivityLink('another-secret-the-app-never-had-000', link)
    for (let bad of ['', token.slice(0, -1), `${token}a`, `${token}\n`, forged, link.roundId]) {
      assert.equal(readActivityLink(SECRET, bad), null)
    }
  })
})
