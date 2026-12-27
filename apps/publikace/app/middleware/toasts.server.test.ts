import { createSession, Session } from 'remix/session'
import { describe, it } from 'remix/test'
import * as assert from '@vednemesicnik/server-kit/assert.ts'

import { flashToast, keepToasts, keptToasts } from './toasts.server.ts'

/** What a request left in the session for the page after it. */
function flashed(message: string) {
  let session = createSession()
  flashToast({ get: (key) => (key === Session ? session : undefined) }, message)
  return createSession(session.id, session.data).get('toast')
}

describe('a toast’s id', () => {
  it('tells the same words said twice apart', () => {
    let [first, second] = [flashed('Uloženo.'), flashed('Uloženo.')] as { id: string }[]
    assert.notEqual(first!.id, second!.id)
  })

  it('stays with a toast kept for the page’s own reload, which draws it where it stands', () => {
    let session = createSession()
    let toast = flashed('Uloženo.') as { id: string; message: string; tone: 'neutral' }
    keepToasts(session, 'load', [toast])
    assert.deepEqual(keptToasts(session, 'load'), [toast])
  })
})
