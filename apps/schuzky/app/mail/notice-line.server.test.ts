import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { MailMessage, MailResult } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { describe, it } from 'remix/test'

import { createNoticeLine } from './notice-line.server.ts'
import type { PickDate } from './send-notice.server.ts'

const NOTICE: PickDate = {
  dates: [{ end: '2026-12-01T19:30', start: '2026-12-01T18:00' }],
  idempotencyKey: 'k1:pick-date:7',
  kind: 'pick-date',
  link: 'https://schuzky.vednemesicnik.test/m/k1',
  meeting: {
    deadline: '2026-11-27',
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    key: 'k1',
    place: '',
    slots: ['2026-12-01T18:00'],
    timeZone: 'Europe/Prague',
    title: 'Redakční rada',
  },
  to: 'jakub.novak@vednemesicnik.test',
}

describe('the mail line', () => {
  it("hands the mail service the rendered e-mail under the notice's key", async () => {
    let sent: MailMessage[] = []
    let line = createNoticeLine(async (message) => {
      sent.push(message)
      return { ok: true }
    })

    assert.deepEqual(await line(NOTICE), { ok: true })
    assert.equal(sent[0]?.idempotencyKey, 'k1:pick-date:7')
    assert.equal(sent[0]?.name, 'Schůzky Vedneměsíčník')
    assert.match(sent[0]?.htmlBody ?? '', /^<!doctype html>/)
  })

  it('tells a refusal from a service that may answer later', async () => {
    let answering = (result: MailResult) => createNoticeLine(async () => result)(NOTICE)

    assert.deepEqual(await answering({ error: 'invalid_recipient', ok: false }), {
      ok: false,
      reason: 'refused',
    })
    assert.deepEqual(await answering({ error: 'HTTP 500', ok: false }), {
      ok: false,
      reason: 'unavailable',
    })
  })

  it('answers for an e-mail it cannot render instead of throwing', async (context) => {
    context.mock.method(console, 'error', () => {})
    let line = createNoticeLine(async () => ({ ok: true }))
    let broken = { ...NOTICE, dates: [{ end: 'never', start: 'never' }] }
    assert.deepEqual(await line(broken), { ok: false, reason: 'refused' })
  })
})
