import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { flashConnectionRefusal, takeConnectionRefusal } from './connection-refusal.server.ts'

function memorySession(entries = new Map<string, unknown>()) {
  return {
    flash: (key: string, value: unknown) => void entries.set(key, value),
    get: (key: string) => entries.get(key),
    unset: (key: string) => void entries.delete(key),
  }
}

describe('the refusal left for the next page', () => {
  it('is taken once', () => {
    let session = memorySession()
    let refusal = { email: 'jan.novak@vednemesicnik.test', reason: 'wrong-account' } as const
    flashConnectionRefusal(session, refusal)
    assert.deepEqual(takeConnectionRefusal(session), refusal)
    assert.equal(takeConnectionRefusal(session), null)
  })

  it('is nothing without a session or when the session holds something else', () => {
    assert.equal(takeConnectionRefusal(undefined), null)
    for (let value of ['failed', { reason: 'wrong-account' }, { reason: 'unknown' }, null]) {
      assert.equal(takeConnectionRefusal({ ...memorySession(), get: () => value }), null)
    }
  })
})
