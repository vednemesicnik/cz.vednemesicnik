import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { decryptToken, encryptToken } from './token-cipher.server.ts'

const KEY = Buffer.alloc(32, 1)

describe('the token cipher', () => {
  it('reads back what it wrote, and never writes the token itself', () => {
    let stored = encryptToken('1//test-refresh-token', KEY)
    assert.ok(!stored.includes('test-refresh-token'))
    assert.notEqual(stored, encryptToken('1//test-refresh-token', KEY), 'a fresh IV every time')
    assert.equal(decryptToken(stored, KEY), '1//test-refresh-token')
  })

  /* The databases hold values of this form, so a change of the format has to fail here. */
  it('reads a value stored in the form the databases hold', () => {
    let stored = '4y41AteSdkHClXuO1BJ7Oekqn3gpeJxVRS4sJvtTcW1xOzJTqcVr6z3HCWn/skZH+8SB'
    assert.equal(decryptToken(stored, KEY), '1//token-stored-earlier')
  })

  it('refuses a value that was altered or written under another key', () => {
    let stored = encryptToken('1//test-refresh-token', KEY)
    let bytes = Buffer.from(stored, 'base64')
    bytes[bytes.length - 1] = (bytes[bytes.length - 1] ?? 0) ^ 1

    assert.throws(() => decryptToken(bytes.toString('base64'), KEY))
    assert.throws(() => decryptToken(stored, Buffer.alloc(32, 2)))
    assert.throws(() => decryptToken('', KEY))
  })
})
