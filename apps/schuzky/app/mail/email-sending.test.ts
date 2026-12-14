import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { PendingEmail } from '../data/meetings.server.ts'
import { createEmailSending } from './email-sending.ts'
import type { NoticeMeeting, SendNotice } from './send-notice.server.ts'

const MEETING: NoticeMeeting = {
  deadline: '2026-11-27',
  description: '',
  durationMinutes: 90,
  hasMeet: false,
  key: 'k1',
  place: '',
  slots: ['2026-12-01T18:00'],
  timeZone: 'Europe/Prague',
  title: 'Redakční rada',
}

const MARIE = { email: 'marie.horakova@vednemesicnik.test', name: 'Marie Horáková' }

function pending(count: number): PendingEmail[] {
  return Array.from({ length: count }, (_, index) => ({
    email: `host${index}@external.test`,
    inviteeId: 1,
    isGuest: true,
    noticeId: 100 + index,
    token: `token${index}`,
  }))
}

function sendingOver(sendNotice: SendNotice, clock?: () => number) {
  let marks = new Map<number, string>()
  let reports: string[] = []
  let { sendInvitations } = createEmailSending({
    clock,
    notices: {
      async mark(id, status) {
        marks.set(id, status)
      },
    },
    origin: 'https://schuzky.vednemesicnik.test',
    reportError: (error) => reports.push(String(error)),
    sendNotice,
  })
  return {
    marks,
    reports,
    send: (count: number) => sendInvitations(MARIE, MEETING, pending(count)),
  }
}

describe("sending a meeting's e-mails", () => {
  it('sends eight at once and every one of them once, under a key of its own', async () => {
    let running = 0
    let most = 0
    let keys: string[] = []
    let { marks, send } = sendingOver(async (notice) => {
      running += 1
      most = Math.max(most, running)
      keys.push(notice.idempotencyKey)
      await new Promise((resolve) => setTimeout(resolve, 1))
      running -= 1
      return { ok: true }
    })

    assert.deepEqual(await send(59), { failed: [], sent: 59 })
    assert.equal(most, 8)
    /* The invitees share an id here, as one invited in place of a removed one may. */
    assert.equal(new Set(keys).size, 59)
    assert.equal(keys[0], 'k1:invitation:100')
    assert.equal(marks.size, 59)
  })

  it('records and reports what failed, in the order it was asked, and sends the rest', async () => {
    let { marks, reports, send } = sendingOver(async (notice) =>
      notice.to.startsWith('host1@') || notice.to.startsWith('host3@')
        ? { ok: false, reason: 'refused' }
        : { ok: true },
    )

    assert.deepEqual(await send(5), { failed: [101, 103], sent: 3 })
    assert.equal(marks.get(101), 'failed')
    assert.equal(marks.get(102), 'sent')
    assert.deepEqual(reports, [
      'Error: Invitation of meeting k1 not sent: refused',
      'Error: Invitation of meeting k1 not sent: refused',
    ])
  })

  it('starts nothing once the page has waited too long, and counts it as failed', async () => {
    let time = 0
    let asked = 0
    let { marks, reports, send } = sendingOver(
      async () => {
        asked += 1
        time += 6_000
        return { ok: true }
      },
      () => time,
    )

    let { failed, sent } = await send(20)
    assert.equal(sent, asked)
    assert.ok(sent < 20 && failed.length === 20 - sent)
    assert.equal(marks.size, 20)
    assert.match(reports[0] ?? '', /not sent: too late$/)
  })
})
