import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { mailSection, shownMail } from './fake-mail-controls.server.ts'
import { createFakeNotices } from './mail/fake-notices.server.ts'
import type { LinkAgain } from './mail/send-notice.server.ts'

const NOTICE: LinkAgain = {
  idempotencyKey: 'k1:link-again:1',
  isGuest: true,
  kind: 'link-again',
  link: 'https://schuzky.vednemesicnik.test/m/k1/i/token',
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
  organiser: { email: 'marie.horakova@vednemesicnik.test', name: 'Marie Horáková' },
  to: 'petr.maly@external.test',
}

describe('the mail service on /_fake', () => {
  it('lists an e-mail with its sender and Reply-To, and opens it as it was sent', async () => {
    let notices = createFakeNotices()
    assert.match(String(mailSection(notices)), /Nothing sent yet\./)
    await notices.send(NOTICE)

    let section = String(mailSection(notices))
    assert.match(section, /<a href="\/_fake\/mail\/0">/)
    for (let shown of ['Schůzky Vedneměsíčník', NOTICE.to, NOTICE.organiser.email, NOTICE.link]) {
      assert.ok(section.includes(shown))
    }

    let opened = shownMail('/_fake/mail/0', notices)
    assert.equal(opened.headers.get('Content-Type'), 'text/html; charset=utf-8')
    assert.equal(await opened.text(), notices.messages[0]?.htmlBody)
  })

  it('has nothing at an e-mail that was not sent', () => {
    let notices = createFakeNotices()
    for (let path of ['/_fake/mail/0', '/_fake/mail/x', '/_fake/mail']) {
      assert.equal(shownMail(path, notices).status, 404)
    }
  })
})
