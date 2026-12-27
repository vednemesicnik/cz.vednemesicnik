import { createSession, Session } from 'remix/session'
import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { isKey } from './key.server.ts'
import { flashToast, takeToast } from './page-toast.server.ts'

/** A context holding `session`, as `session()` leaves it. */
function contextOf(session: Session) {
  return { get: (key: unknown) => (key === Session ? session : undefined) }
}

/** The session as the request after a redirect reads it back. */
function nextRequest(session: Session) {
  return contextOf(createSession(session.id, session.data))
}

/** The report the page takes, without the `id` that is new every time. */
function reportOf(context: ReturnType<typeof contextOf>) {
  let { id, ...report } = takeToast(context) ?? { id: '' }
  assert.equal(isKey(id), true)
  return report
}

describe('flashToast and takeToast', () => {
  it('hands the report to the next page once', async () => {
    let session = createSession()
    flashToast(contextOf(session), { message: 'Uloženo.', tone: 'neutral' })

    let next = createSession(session.id, session.data)
    assert.deepEqual(reportOf(contextOf(next)), { message: 'Uloženo.', tone: 'neutral' })
    assert.equal(takeToast(nextRequest(next)), undefined)
  })

  it('tells the same words said twice apart', async () => {
    let ids = [1, 2].map(() => {
      let session = createSession()
      flashToast(contextOf(session), { message: 'Uloženo.', tone: 'neutral' })
      return takeToast(nextRequest(session))?.id
    })
    assert.notEqual(ids[0], ids[1])
  })

  it('keeps the quieter line when there is one', async () => {
    let session = createSession()
    flashToast(contextOf(session), { detail: '3 lidé', message: 'Odesláno.', tone: 'neutral' })

    assert.deepEqual(reportOf(nextRequest(session)), {
      detail: '3 lidé',
      message: 'Odesláno.',
      tone: 'neutral',
    })
  })

  it('keeps an action that posts to the app itself', async () => {
    let session = createSession()
    let action = { action: '/links/3/restore', label: 'Vrátit' }
    flashToast(contextOf(session), { action, message: 'Odebráno.', tone: 'neutral' })

    assert.deepEqual(reportOf(nextRequest(session)), {
      action,
      message: 'Odebráno.',
      tone: 'neutral',
    })
  })

  it('drops an action that would post anywhere else', async () => {
    for (let target of ['https://external.test/x', '//external.test/x', '/\\external.test']) {
      let session = createSession()
      session.flash('toast', {
        action: { action: target, label: 'Vrátit' },
        message: 'Odebráno.',
        tone: 'neutral',
      })
      assert.deepEqual(reportOf(nextRequest(session)), { message: 'Odebráno.', tone: 'neutral' })
    }
  })

  it('drops anything else under the key', async () => {
    let session = createSession()
    session.flash('toast', { message: 'Uloženo.', tone: 'loud' })

    assert.equal(takeToast(nextRequest(session)), undefined)
  })
})
