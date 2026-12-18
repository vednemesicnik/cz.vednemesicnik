import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { EVA, JAKUB, textOf } from '../../test-app.server.ts'
import { NOT_RECORDED_SENTENCE, sharedEndSentence } from './guest-card-page.tsx'
import {
  assertSays,
  create,
  GUEST,
  guestBrowser,
  guestLinkPath,
  guestVote,
  inDays,
  inviteeEmails,
  keyOf,
  organiser,
  setState,
  startMeetings,
  testApp,
  votesOf,
  write,
} from './meeting-steps.server.ts'
import {
  answerDialog,
  confirmationPath,
  meetingWithLink,
  VISITOR,
  visitorSend,
} from './open-link-steps.server.ts'
import { DATES_GONE_MESSAGE, VOTE_STANDS_MESSAGE } from './vote-arrival.ts'

describe('A guest’s personal link (10b, 10c, 13b)', () => {
  beforeEach(async () => {
    await startMeetings('guest')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('opens the meeting through the link, which leaves a cookie for that meeting alone', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let guest = testApp.browser()

    let opened = await guest.get(guestLinkPath(key))
    assert.equal(opened.status, 303)
    assert.equal(opened.headers.get('Location'), `/m/${key}`)
    assert.equal(opened.headers.get('Cache-Control'), 'no-store')
    let cookie = opened.headers.getSetCookie().find((line) => line.startsWith('schuzky_guest='))
    assert.ok(cookie)
    assert.match(cookie, new RegExp(`; Path=/m/${key}(;|$)`))
    assert.match(cookie, /; HttpOnly(;|$)/)
    assert.match(cookie, /; SameSite=Lax(;|$)/)

    let page = await guest.get(`/m/${key}`)
    assert.equal(page.status, 200)
    let html = await textOf(page)
    assert.match(html, /Hlasujete jako <strong>ondra\.cerny@external\.test<\/strong>/)
    assert.match(html, /<title>Redakční rada · prosinec · Schůzky<\/title>/)
    assert.match(html, /Vaše jméno/)
    assert.match(html, /Pod tímto jménem vás uvidí ostatní pozvaní\./)
    assert.match(html, /Hlas můžete až do konce hlasování změnit přes platný osobní odkaz\./)
    assert.match(html, /Čeká na váš hlas/)
    assert.doesNotMatch(html, /data-panel/)
    assert.doesNotMatch(html, /href="\/"/)
    assert.doesNotMatch(html, /Odhlásit se/)
    // The page ends with the way to the invited's chapter of the manual (30b).
    assert.match(html, /<footer data-page-foot="" [^>]*><a href="\/manual#pozvani" [^>]*>Manuál/)
  })

  it('reaches nothing but its meeting', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let otherKey = keyOf(await create(jakub, { title: 'Výbor · leden' }))
    let guest = await guestBrowser(key)

    for (let path of ['/', '/new', '/new/directory?q=red', '/settings']) {
      let response = await guest.get(path)
      assert.equal(response.status, 303, path)
      assert.match(response.headers.get('Location') ?? '', /^\/sign-in\?/, path)
    }
    let other = await textOf(guest.get(`/m/${otherKey}`))
    assert.match(other, /Schůzka je jen pro pozvané/)
    assert.doesNotMatch(other, /Výbor · leden/)
    let token = await guest.csrfToken(`/m/${key}`)
    let vote = await guest.post(routes.meetings.vote.href({ key: otherKey }), { _csrf: token })
    assert.equal(vote.status, 403)
  })

  it('sends a wrong link to the choice card, and an ended or revoked one to its card', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let path = guestLinkPath(key)

    let nobody = testApp.browser()
    let wrong = await nobody.get(`/m/${key}/i/${'A'.repeat(43)}`)
    assert.equal(wrong.status, 303)
    assert.equal(wrong.headers.get('Location'), `/m/${key}`)
    assert.equal(nobody.cookie('schuzky_guest'), undefined)
    let choice = await textOf(nobody.get(`/m/${key}`))
    assert.match(choice, /Schůzka je jen pro pozvané/)
    assert.match(choice, /href="\/sign-in\/google\?redirectTo=%2Fm%2F[^"]+"/)
    assert.match(choice, /E-mail, na který přišla pozvánka/)
    assert.doesNotMatch(choice, /Redakční rada/)
    assert.match(choice, /<footer data-page-foot="" [^>]*><a href="\/manual#pozvani" [^>]*>Manuál/)
    assert.equal((await nobody.get('/m/nothing-here/i/x')).status, 404)

    await setState(key, 'cancelled')
    let ended = await testApp.browser().get(path)
    assert.equal(ended.status, 410)
    assert.equal(ended.headers.get('Referrer-Policy'), 'same-origin')
    assert.ok(!ended.headers.getSetCookie().some((line) => line.startsWith('schuzky_guest=')))
    assert.match(
      await textOf(ended),
      /Tento osobní odkaz už neplatí\. Schůzka Redakční rada · prosinec je zrušená\./,
    )
  })
})

describe('A visitor through the open link (17c–17g)', () => {
  beforeEach(async () => {
    await startMeetings('visitor')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('records the vote on the confirmation link’s first opening, as a guest who came through the link', async () => {
    let { jakub, key, path } = await meetingWithLink({ votes_visible: 'on' })
    await visitorSend(testApp.browser(), path, {}, ['maybe', 'no'])
    /* In another browser: a mail app's. */
    let mail = testApp.browser()
    let opened = await mail.get(confirmationPath())
    assert.equal(opened.status, 303)
    assert.equal(opened.headers.get('Location'), `/m/${key}`)
    assert.ok(opened.headers.getSetCookie().some((line) => line.startsWith('schuzky_guest=')))
    let page = await textOf(mail.get(`/m/${key}`))
    assert.match(page, /Hlas je zaznamenaný\./)
    assert.match(page, /Hlasujete jako <strong>klara\.benesova@external\.test<\/strong>/)
    assert.match(page, /<input checked name="slot-[a-z0-9]+" value="maybe"/)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, GUEST, VISITOR])
    assert.match(await textOf(jakub.get(`/m/${key}`)), /bez účtu · přes odkaz/)

    /* Opened again after the vote changed: the meeting, and the vote stays. */
    assert.match(page, /value="Klára Benešová"/)
    assert.equal((await guestVote(mail, key, ['yes', 'yes'], 'Klára Benešová')).status, 303)
    let second = await testApp.browser().get(confirmationPath())
    assert.equal(second.status, 303)
    let fresh = testApp.browser()
    await fresh.get(confirmationPath())
    let after = await textOf(fresh.get(`/m/${key}`))
    assert.doesNotMatch(after, /Hlas je zaznamenaný/)
    assert.doesNotMatch(after, /<input checked name="slot-[a-z0-9]+" value="maybe"/)
  })

  it('leads a removed guest’s link to the choice card, confirmed or not', async () => {
    let { jakub, key, path } = await meetingWithLink()
    await visitorSend(testApp.browser(), path)
    let confirmed = confirmationPath()
    await testApp.browser().get(confirmed)
    /* Another vote for the same address, past the 5 minutes between two e-mails, whose link is not
       opened before the removal. */
    await write(sql`UPDATE pending_votes SET created_at = '2026-01-01T00:00:00.000Z'`)
    await visitorSend(testApp.browser(), path)
    let waiting = confirmationPath()
    assert.notEqual(waiting, confirmed)

    let page = await textOf(jakub.get(`/m/${key}`))
    let id = new RegExp(`/m/${key}/invitees/([a-z0-9]+)/remove`).exec(page)?.[1] ?? ''
    await answerDialog(
      jakub,
      routes.meetings.askRemoveInvitee.href({ id, key }),
      routes.meetings.removeInvitee.href({ id, key }),
    )
    assert.ok(!(await inviteeEmails(key)).includes(VISITOR))

    for (let link of [confirmed, waiting]) {
      let browser = testApp.browser()
      let opened = await browser.get(link)
      assert.equal(opened.status, 303)
      assert.equal(opened.headers.get('Location'), `/m/${key}`)
      assert.match(await textOf(browser.get(`/m/${key}`)), /Schůzka je jen pro pozvané/)
    }
    assert.ok(!(await inviteeEmails(key)).includes(VISITOR))
  })

  it('takes a domain address through the sign-in without the token, and says so after it', async () => {
    let { key, path } = await meetingWithLink()
    await visitorSend(testApp.browser(), path, { email: EVA.email })
    let browser = testApp.browser()
    let opened = await browser.get(confirmationPath(EVA.email))
    assert.equal(opened.status, 303)
    let location = new URL(opened.headers.get('Location') ?? '', 'http://x')
    assert.equal(location.pathname, routes.signIn.href())
    assert.equal(location.searchParams.get('redirectTo'), `/m/${key}`)
    assert.doesNotMatch(opened.headers.get('Location') ?? '', /\/i\//)
    assert.ok((await inviteeEmails(key)).includes(EVA.email))

    let back = await browser.signIn(EVA, `/m/${key}`)
    assert.equal(back.headers.get('Location'), `/m/${key}`)
    let page = await textOf(browser.get(`/m/${key}`))
    assert.match(page, /Hlas je zaznamenaný\./)
    assert.match(page, /Váš hlas/)
  })

  it('lets somebody in without a vote once every date they voted on is gone, and says why', async () => {
    let { key, path } = await meetingWithLink()
    await visitorSend(testApp.browser(), path)
    await visitorSend(testApp.browser(), path, { email: EVA.email })
    await write(sql`DELETE FROM slots WHERE meeting_key = ${key}`)

    let guest = testApp.browser()
    assert.equal((await guest.get(confirmationPath())).headers.get('Location'), `/m/${key}`)
    assertSays(await textOf(guest.get(`/m/${key}`)), DATES_GONE_MESSAGE)

    /* The same through the sign-in of a member. */
    let eva = testApp.browser()
    await eva.get(confirmationPath(EVA.email))
    await eva.signIn(EVA, `/m/${key}`)
    assertSays(await textOf(eva.get(`/m/${key}`)), DATES_GONE_MESSAGE)
    assert.deepEqual(await votesOf(key), [])
  })

  it('says an earlier vote stands once every date of the new one is gone', async () => {
    let { key, path } = await meetingWithLink()
    /* Through the invitation, while it is the newest e-mail the guest has. */
    let invited = await guestBrowser(key)
    await visitorSend(testApp.browser(), path, { email: GUEST }, ['no', 'no'])
    await write(sql`DELETE FROM slots WHERE meeting_key = ${key}`)
    await write(sql`INSERT INTO slots (id, meeting_key, starts_at)
      VALUES (${newRowId()}, ${key}, ${`${inDays(14)}T18:00`})`)
    await guestVote(invited, key, ['yes'], 'Ondra Černý')

    let guest = testApp.browser()
    await guest.get(confirmationPath(GUEST))
    assertSays(await textOf(guest.get(`/m/${key}`)), VOTE_STANDS_MESSAGE)
    assert.deepEqual(
      (await votesOf(key)).map((row) => row['value']),
      ['yes'],
    )
  })

  it('records nothing from the e-mail once the link is off, and says so on 17g’s card', async () => {
    let { jakub, key, path } = await meetingWithLink()
    await visitorSend(testApp.browser(), path)
    await answerDialog(
      jakub,
      routes.meetings.askSharedOff.href({ key }),
      routes.meetings.sharedOff.href({ key }),
    )
    let refused = await testApp.browser().get(confirmationPath())
    assert.equal(refused.status, 410)
    assert.match(
      await textOf(refused),
      /Otevřený odkaz na schůzku „Redakční rada · prosinec“ už je vypnutý\. Hlas z formuláře se nezaznamenal\./,
    )
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, GUEST])
  })
})

describe('the open link’s cards from the e-mail (17g)', () => {
  it('closes every card’s sentence with the vote that did not count, and only from the e-mail', () => {
    let title = 'Redakční rada · prosinec'
    let day = Temporal.PlainDate.from('2026-11-27')
    for (let ended of [
      { reason: 'off' as const },
      { reason: 'replaced' as const },
      { deadline: day, reason: 'voting-over' as const },
      { day, reason: 'past' as const },
      { reason: 'cancelled' as const },
      { reason: 'full' as const },
    ]) {
      let plain = sharedEndSentence(ended, title)
      assert.doesNotMatch(plain, /Hlas z formuláře/)
      assert.equal(sharedEndSentence(ended, title, true), `${plain} ${NOT_RECORDED_SENTENCE}`)
    }
  })
})
