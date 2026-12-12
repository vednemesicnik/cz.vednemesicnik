import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { openDatabase } from '../../data/database.server.ts'
import { MARIE, textOf } from '../../test-app.server.ts'
import { linkClientLimitMessage, linkLimitMessage } from './guest-link-text.ts'
import {
  create,
  GUEST,
  guestBrowser,
  guestLinkPath,
  keyOf,
  organiser,
  requestLink,
  startMeetings,
  testApp,
} from './meeting-steps.server.ts'

describe('A guest’s personal link (10b, 10c, 13b)', () => {
  beforeEach(async () => {
    await startMeetings('guest')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('sends a new link to an invited guest alone, answering alike for any address, and closes the old one', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let oldPath = guestLinkPath(key)
    let guest = await guestBrowser(key)
    let before = testApp.notices.outbox.length

    for (let email of [GUEST, MARIE.email, 'nikdo@external.test']) {
      let asker = testApp.browser()
      let response = await requestLink(asker, key, email.toUpperCase())
      assert.equal(response.status, 303, email)
      assert.equal(response.headers.get('Location'), `/m/${key}`)
      let card = await textOf(asker.get(`/m/${key}`))
      assert.match(
        card,
        new RegExp(`Pokud vám na adresu ${email.replaceAll('.', '\\.')} přijde nový osobní odkaz`),
      )
      assert.match(card, /Zadat jinou adresu/)
      // The card is read once; the meeting's address shows the choice again.
      assert.match(await textOf(asker.get(`/m/${key}`)), /Schůzka je jen pro pozvané/)
    }

    let sent = testApp.notices.outbox.slice(before)
    assert.equal(sent.length, 1)
    assert.equal(sent[0]?.kind, 'link-again')
    assert.equal(sent[0]?.to, GUEST)
    assert.equal(sent[0]?.organiser.name, 'Jakub Novák')

    // The old link and its cookie no longer open the meeting.
    let stale = await guest.get(`/m/${key}`)
    assert.equal(stale.status, 410)
    assert.match(await textOf(stale), /Otevřete novější osobní odkaz z e-mailu k této schůzce\./)
    assert.equal(guest.cookie('schuzky_guest'), undefined)
    assert.equal((await testApp.browser().get(oldPath)).status, 410)
    assert.equal((await testApp.browser().get(guestLinkPath(key))).status, 303)
  })

  it('marks a new link that could not be sent as failed and reports it, after the answer', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    testApp.notices.setMode('fails')
    let response = await requestLink(testApp.browser(), key, GUEST)
    assert.equal(response.status, 303)
    await new Promise((resolve) => setImmediate(resolve))

    let opened = openDatabase(testApp.databaseFile)
    try {
      let result = await opened.database.exec(
        sql`SELECT status FROM notices WHERE kind = 'link-again' AND meeting_key = ${key}`,
      )
      assert.deepEqual(result.rows, [{ status: 'failed' }])
    } finally {
      await opened.close()
    }
    let reported = testApp.errors.filter((each) => each.area === 'mail')
    assert.equal(reported.length, 1)
    assert.doesNotMatch(String(reported[0]?.error), /@|\/i\//)
  })

  it('refuses a request within 5 minutes for the address and past 20 an hour from one client', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let asker = testApp.browser()

    assert.equal((await requestLink(asker, key, 'nikdo@external.test')).status, 303)
    let again = await requestLink(asker, key, 'nikdo@external.test')
    assert.equal(again.status, 429)
    let html = await textOf(again)
    assert.match(html, /Zkuste si odkaz poslat za 5 minut — limit odesílání byl vyčerpán\./)
    assert.match(html, /value="nikdo@external\.test"/)

    for (let index = 2; index <= 20; index += 1) {
      assert.equal((await requestLink(asker, key, `host-${index}@external.test`)).status, 303)
    }
    let past = await requestLink(asker, key, 'host-21@external.test')
    assert.equal(past.status, 429)
    assert.match(
      await textOf(past),
      /Zkuste si odkaz poslat za 60 minut\. Z tohoto připojení už přišlo příliš mnoho žádostí\./,
    )
  })

  it('refuses an empty address or one of the wrong shape, keeping what was typed', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let asker = testApp.browser()
    let empty = await requestLink(asker, key, '  ')
    assert.equal(empty.status, 400)
    assert.match(await textOf(empty), /Napište e-mailovou adresu\./)
    let wrong = await requestLink(asker, key, 'ondra.cerny')
    assert.equal(wrong.status, 400)
    let html = await textOf(wrong)
    assert.match(html, /Opravte tvar e-mailové adresy\./)
    assert.match(html, /value="ondra\.cerny"/)
  })
})

describe('the words of the guest’s link (rkfghral)', () => {
  it('counts the minutes of a limit in the right form', () => {
    let plain = (text: string) => text.replaceAll(' ', ' ')
    assert.equal(
      plain(linkLimitMessage(1)),
      'Zkuste si odkaz poslat za 1 minutu — limit odesílání byl vyčerpán.',
    )
    assert.match(plain(linkLimitMessage(4)), /za 4 minuty —/)
    assert.match(plain(linkClientLimitMessage(22)), /^Zkuste si odkaz poslat za 22 minut\. /)
    assert.match(plain(linkClientLimitMessage(21)), /za 21 minut\./)
  })
})
