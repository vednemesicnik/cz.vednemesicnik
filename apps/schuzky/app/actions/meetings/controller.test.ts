import * as assert from 'remix/assert'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'
import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'

import { createSignedInUntilCookie } from '../../auth/session.server.ts'
import { openDatabase } from '../../data/database.server.ts'
import { now, stamp } from '../../domain/time.ts'
import { MISSING_CHOICE_MESSAGE } from '../../domain/votes.ts'
import { sessionSecrets } from '../../environment.server.ts'
import { routes } from '../../routes.ts'
import { ENVIRONMENT, EVA, JAKUB, MARIE, PETR, textOf } from '../../test-app.server.ts'
import { NOT_RECORDED_SENTENCE, sharedEndSentence } from './guest-card-page.tsx'
import { linkClientLimitMessage, linkLimitMessage } from './guest-link-text.ts'
import { durationText } from './meeting-page.tsx'
import {
  assertSays,
  type Browser,
  create,
  GUEST,
  guestBrowser,
  guestLinkPath,
  guestVote,
  inDays,
  inviteeEmails,
  KAREL,
  keyOf,
  organiser,
  requestLink,
  setDeadline,
  setState,
  signedIn,
  startMeetings,
  testApp,
  vote,
  votesOf,
  write,
} from './meeting-steps.server.ts'
import { answerDialog, sharedPathOf } from './open-link-steps.server.ts'
import { VISITOR_FORM_PURPOSE } from './render-visitor.tsx'
import { DATES_GONE_MESSAGE, VOTE_STANDS_MESSAGE } from './vote-arrival.ts'
import { changedMessage, votedMessage } from './vote-text.ts'

describe('A meeting’s page (/m/{key})', () => {
  beforeEach(async () => {
    await startMeetings('meeting-page')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('shows the meeting to an invitee, 10c to anybody else on the domain, and 404 to no meeting', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))

    // Marie came in through Redakční rada.
    let marie = await signedIn(MARIE)
    let shown = await marie.get(`/m/${key}`)
    assert.equal(shown.status, 200)
    let shownText = await textOf(shown)
    assert.match(shownText, /Čeká na váš hlas/)
    assert.match(shownText, />Odeslat hlas</)

    let eva = await signedIn(EVA)
    let refused = await eva.get(`/m/${key}`)
    assert.equal(refused.status, 403)
    let html = await textOf(refused)
    assert.match(
      html,
      /Požádejte organizátora o pozvání pro účet eva\.mala@vednemesicnik\.test\. Schůzku Redakční rada · prosinec organizuje Jakub Novák\./,
    )
    assert.doesNotMatch(html, /18:00/)

    assert.equal((await eva.get('/m/does-not-exist')).status, 404)
  })
})

/** Eva Králová, who comes in through Redakční rada. */
const EVA_KRALOVA = {
  email: 'eva.kralova@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Eva Králová',
}

describe('Voting (13a, 13d, 13e, 13f)', () => {
  beforeEach(async () => {
    await startMeetings('voting')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('takes an invitee’s vote whole, and the next one in its place', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let marie = await signedIn(MARIE)

    let sent = await vote(marie, key, ['yes', 'no'])
    assert.equal(sent.status, 303)
    assert.equal(sent.headers.get('Location'), `/m/${key}`)
    let page = await textOf(marie.get(`/m/${key}`))
    assert.match(
      page,
      new RegExp(votedMessage(Temporal.PlainDate.from(inDays(5))).replaceAll('\u00a0', ' ')),
    )
    assert.match(page, />Uložit změnu</)
    assert.match(page, /Odesláno \d+\. \d+\. \d{4} v[e]? \d+:\d{2}\./)
    assert.match(page, /Hlasuje se/)
    assert.deepEqual(
      (await votesOf(key)).map((row) => row['value']),
      ['yes', 'no'],
    )

    assert.equal((await vote(marie, key, ['maybe', 'yes'])).status, 303)
    assert.match(
      await textOf(marie.get(`/m/${key}`)),
      new RegExp(changedMessage(Temporal.PlainDate.from(inDays(5))).replaceAll('\u00a0', ' ')),
    )
    assert.deepEqual(
      (await votesOf(key)).map((row) => row['value']),
      ['maybe', 'yes'],
    )
  })

  it('refuses a vote that leaves a date without a choice, keeping the choices made', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let marie = await signedIn(MARIE)

    let refused = await vote(marie, key, ['maybe', null])
    assert.equal(refused.status, 400)
    let html = await textOf(refused)
    assert.equal(html.split(MISSING_CHOICE_MESSAGE.replaceAll('\u00a0', ' ')).length - 1, 1)
    assert.match(html, /<input checked name="slot-\d+" value="maybe"/)
    assert.deepEqual(await votesOf(key), [])
  })

  it('takes no vote from somebody who is not invited', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let eva = await signedIn(EVA)
    let token = await eva.csrfToken(routes.home.href())
    let refused = await eva.post(routes.meetings.vote.href({ key }), { _csrf: token })
    assert.equal(refused.status, 403)
  })

  it('shows the others’ votes with the leading dates, ties all marked', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let marie = await signedIn(MARIE)
    await vote(marie, key, ['yes', 'yes'])

    let html = await textOf((await signedIn(EVA_KRALOVA)).get(`/m/${key}`))
    assert.match(html, /hlasovalo 1 z \d+/)
    assert.equal(html.split('>Nejvíc Můžu</span>').length - 1, 2)
    assert.match(html, /<span data-tone="yes" data-vote-cell=""[^>]*>Můžu<\/span>/)
    assert.match(html, /vy · hlas zatím neodeslán/)
  })

  it('shows hidden votes to the organiser alone', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { votes_visible: [] }))
    let marie = await signedIn(MARIE)
    await vote(marie, key, ['yes', 'no'])

    let other = await textOf((await signedIn(EVA_KRALOVA)).get(`/m/${key}`))
    assert.doesNotMatch(other, /data-vote-cell/)
    assert.doesNotMatch(other, /hlasovalo/)
    assert.match(
      other,
      /Schůzku organizuje Jakub Novák\. Z ostatních pozvaných vidí váš hlas jen organizátor\./,
    )

    let organisers = await textOf(jakub.get(`/m/${key}`))
    assert.match(organisers, /hlasovalo 1 z \d+ · hlasy ostatních vidíte jen vy/)
    assert.match(organisers, /data-tone="no" data-vote-cell=""/)
  })

  it('waits again for a date added after the vote (13f)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let marie = await signedIn(MARIE)
    await vote(marie, key, ['yes', 'no'])

    let opened = openDatabase(testApp.databaseFile)
    try {
      await opened.database.exec(
        sql`INSERT INTO slots (meeting_key, starts_at) VALUES (${key}, ${`${inDays(20)}T18:00`})`,
      )
    } finally {
      await opened.close()
    }

    let html = await textOf(marie.get(`/m/${key}`))
    assert.match(html, /zatím bez vašeho hlasu/)
    assert.match(html, /u nového termínu, do /)
    assert.match(html, />Uložit změnu</)
  })
})

describe('the words of saving (pstomi96)', () => {
  it('gives a length in hours by the half hour and in minutes under an hour', () => {
    assert.equal(durationText(30), '30 minut')
    assert.equal(durationText(45), '45 minut')
    assert.equal(durationText(60), '1 hodina')
    assert.equal(durationText(90), '1,5 hodiny')
    assert.equal(durationText(150), '2,5 hodiny')
    assert.equal(durationText(300), '5 hodin')
    assert.equal(durationText(75), '75 minut')
  })
})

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
  })

  it('takes the guest’s vote with their name, keeps the name and takes a changed vote', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let guest = await guestBrowser(key)

    let refused = await guestVote(guest, key, ['maybe', 'no'], '   ')
    assert.equal(refused.status, 400)
    let refusedHtml = await textOf(refused)
    assert.match(refusedHtml, /Napište jméno\./)
    assert.match(refusedHtml, /<input checked name="slot-\d+" value="maybe"/)
    let long = await textOf(guestVote(guest, key, ['yes', 'yes'], 'O'.repeat(101)))
    assert.match(long, /Zkraťte jméno na nejvýš 100 znaků\./)
    assert.deepEqual(await votesOf(key), [])

    let sent = await guestVote(guest, key, ['yes', 'no'], '  Ondra Černý ')
    assert.equal(sent.status, 303)
    let page = await textOf(guest.get(`/m/${key}`))
    assert.match(page, /name="name"[^>]* value="Ondra Černý"/)
    assert.match(page, />Uložit změnu</)

    assert.equal((await guestVote(guest, key, ['no', 'maybe'], 'Ondra Černý')).status, 303)
    assert.match(
      await textOf(guest.get(`/m/${key}`)),
      new RegExp(changedMessage(Temporal.PlainDate.from(inDays(5))).replaceAll(' ', ' ')),
    )
    assert.deepEqual(
      (await votesOf(key)).filter((row) => row['email'] === GUEST).map((row) => row['value']),
      ['no', 'maybe'],
    )

    // The others see the name, and the guest sees a domain invitee who has not voted as such.
    let marie = await signedIn(MARIE)
    assert.match(await textOf(marie.get(`/m/${key}`)), /Ondra Černý/)
    let guestsView = await textOf(guest.get(`/m/${key}`))
    assert.match(guestsView, /Marie Horáková[\s\S]*?bez hlasu/)
    assert.doesNotMatch(guestsView, /volno|obsazeno|nevíme/)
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
    assert.equal((await nobody.get('/m/nothing-here/i/x')).status, 404)

    await setState(key, 'cancelled')
    let ended = await testApp.browser().get(path)
    assert.equal(ended.status, 410)
    assert.equal(ended.headers.get('Referrer-Policy'), 'no-referrer')
    assert.ok(!ended.headers.getSetCookie().some((line) => line.startsWith('schuzky_guest=')))
    assert.match(
      await textOf(ended),
      /Tento osobní odkaz už neplatí\. Schůzka Redakční rada · prosinec je zrušená\./,
    )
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

  it('sends a domain invitee whose sign-in ran out to the sign-in page, not the choice card', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let marie = await signedIn(MARIE)
    marie.forgetCookie('schuzky_session')
    let past = Temporal.Now.instant().subtract({ hours: 1 })
    marie.keepCookie(await createSignedInUntilCookie(ENVIRONMENT).serialize(stamp(past)))

    let response = await marie.get(`/m/${key}`)
    assert.equal(response.status, 303)
    assert.equal(
      response.headers.get('Location'),
      `/sign-in?${new URLSearchParams({ redirectTo: `/m/${key}`, error: 'expired' })}`,
    )
    // Said once: the next visit is the choice card.
    assert.match(await textOf(marie.get(`/m/${key}`)), /Schůzka je jen pro pozvané/)
  })

  it('sends a guest’s form that lost its token back to the meeting', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let guest = await guestBrowser(key)
    let refused = await guest.post(routes.meetings.vote.href({ key }), { _csrf: 'stale' })
    assert.equal(refused.status, 303)
    assert.equal(refused.headers.get('Location'), `/m/${key}`)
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

describe('The open link (17a, 17b, 17g)', () => {
  beforeEach(async () => {
    await startMeetings('open-link')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('makes a signed-in member an invitee who came through it, marked for the organiser', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [GUEST], open_link: 'on' }))
    let path = await sharedPathOf(jakub, key)

    let eva = await signedIn(EVA)
    let joined = await eva.get(path)
    assert.equal(joined.status, 303)
    assert.equal(joined.headers.get('Location'), `/m/${key}`)
    assert.equal(joined.headers.get('Cache-Control'), 'no-store')
    let page = await textOf(eva.get(routes.meetings.show.href({ key })))
    assert.match(page, /Jste mezi pozvanými\. Schůzku najdete i v přehledu\./)
    assert.match(page, /Váš hlas/)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, GUEST, EVA.email])

    /* Opened again: the meeting, with no toast. */
    assert.equal((await eva.get(path)).headers.get('Location'), `/m/${key}`)
    assert.doesNotMatch(await textOf(eva.get(routes.meetings.show.href({ key }))), /Jste mezi/)

    let organisers = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(organisers, /přes odkaz se přidal 1 člověk/)
    assert.match(organisers, /přes odkaz · bez hlasu/)
  })

  it('lets a member join past a meeting cookie whose link no longer holds, and forgets it', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { invitee: [GUEST], open_link: 'on' }))
    let path = await sharedPathOf(jakub, key)
    let browser = await guestBrowser(key)
    await requestLink(testApp.browser(), key, GUEST)
    await browser.signIn(EVA)

    let joined = await browser.get(path)
    assert.equal(joined.status, 303)
    assert.equal(joined.headers.get('Location'), `/m/${key}`)
    assert.match(joined.headers.get('Set-Cookie') ?? '', /schuzky_guest=;[^,]*Max-Age=0/)
    assert.equal((await inviteeEmails(key)).at(-1), EVA.email)
  })

  it('draws the visitor’s form for somebody signed out, with the way to sign in back to the link', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { open_link: 'on', votes_visible: [] }))
    let path = await sharedPathOf(jakub, key)
    let response = await testApp.browser().get(path)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer')
    let html = await textOf(response)
    assert.match(html, /<h1[^>]*>Redakční rada · prosinec<\/h1>/)
    assert.match(html, /Čeká na váš hlas/)
    assert.match(html, /Máte účet @vednemesicnik\.test\?/)
    let start = /href="(\/sign-in\/google\?[^"]+)"/.exec(html)?.[1]?.replaceAll('&amp;', '&')
    assert.equal(new URL(start ?? '', 'http://x').searchParams.get('redirectTo'), path)
    assert.match(html, /<input[^>]*autocomplete="name"[^>]*name="name"/)
    assert.match(html, /<input[^>]*autocomplete="email"[^>]*name="email"[^>]*type="email"/)
    assert.match(html, /Vaše jméno uvidí jen organizátor schůzky\./)
    assert.match(html, /Na tuto adresu se odešle odkaz k potvrzení hlasu\./)
    assert.match(html, /Nepotvrzený hlas se smaže, jakmile odkaz z e-mailu přestane platit\./)
    assert.match(html, /Poslat odkaz k potvrzení/)
    assert.match(html, /Hlas se zaznamená, až otevřete odkaz z e-mailu\./)
    assert.match(html, /Váš hlas uvidí jen organizátor schůzky\./)
    assert.match(html, /name="drawnAt" type="hidden"/)
    assert.match(html, /<div hidden><label>Fax<input autocomplete="off" name="fax"/i)
    assert.doesNotMatch(html, /Hlasujete jako/)
  })

  it('answers each state of 17g with its card, and an unknown key with 10c', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { open_link: 'on' }))
    let first = await sharedPathOf(jakub, key)
    let stranger = testApp.browser()

    let unknown = await stranger.get(`/m/${key}/o/${'x'.repeat(43)}`)
    assert.equal(unknown.headers.get('Location'), `/m/${key}`)

    await answerDialog(
      jakub,
      routes.meetings.askSharedNew.href({ key }),
      routes.meetings.sharedNew.href({ key }),
    )
    let replaced = await stranger.get(first)
    assert.equal(replaced.status, 410)
    assert.equal(replaced.headers.get('Cache-Control'), 'no-store')
    assert.equal(replaced.headers.get('Referrer-Policy'), 'no-referrer')
    assert.match(
      await textOf(replaced),
      /Požádejte organizátora schůzky „Redakční rada · prosinec“ o nový odkaz\. Původní už neplatí\./,
    )

    let second = await sharedPathOf(jakub, key)
    await answerDialog(
      jakub,
      routes.meetings.askSharedOff.href({ key }),
      routes.meetings.sharedOff.href({ key }),
    )
    assert.match(
      await textOf(stranger.get(second)),
      /Otevřený odkaz na schůzku „Redakční rada · prosinec“ už je vypnutý\./,
    )

    let other = keyOf(await create(jakub, { open_link: 'on' }))
    let path = await sharedPathOf(jakub, other)
    await setState(other, 'pick')
    let pick = await textOf(stranger.get(path))
    assert.match(pick, /Hlasování skončilo/)
    assert.match(pick, new RegExp(`Hlasování o schůzce Redakční rada · prosinec skončilo`))
    await setState(other, 'cancelled')
    assert.match(
      await textOf(stranger.get(path)),
      /Schůzka „Redakční rada · prosinec“ je zrušená\./,
    )
    await setState(other, 'past')
    assert.match(await textOf(stranger.get(path)), /Schůzka „Redakční rada · prosinec“ proběhla /)
  })

  it('answers a full meeting with its card for everybody but an invitee', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { open_link: 'on' }))
    let path = await sharedPathOf(jakub, key)
    let opened = openDatabase(testApp.databaseFile)
    try {
      let count = (await inviteeEmails(key)).length
      for (let index = count; index < 60; index += 1) {
        let email = `doplneny-${index}@vednemesicnik.test`
        await opened.database.exec(
          sql`INSERT INTO people (email, kind) VALUES (${email}, 'domain')`,
        )
        await opened.database.exec(
          sql`INSERT INTO invitees (meeting_key, email) VALUES (${key}, ${email})`,
        )
      }
    } finally {
      await opened.close()
    }
    let full = await testApp.browser().get(path)
    assert.equal(full.status, 409)
    assert.match(
      await textOf(full),
      /už má 60 pozvaných\. Pokud se chcete přidat, napište organizátorovi\./,
    )
    let eva = await signedIn(EVA)
    assert.equal((await eva.get(path)).status, 409)
    assert.equal((await jakub.get(path)).headers.get('Location'), `/m/${key}`)
  })
})

/** The open link's form as a visitor sends it, drawn an hour ago so the honeypot lets it by. */
async function visitorSend(
  browser: Browser,
  path: string,
  fields: Record<string, string> = {},
  values: string[] = ['yes', 'no'],
): Promise<Response> {
  let html = await (await browser.get(path)).text()
  /* The card after a send is drawn once; the next reading is the form. */
  if (!/name="slot-/.test(html)) html = await (await browser.get(path)).text()
  return sendDrawn(browser, path, html, fields, values)
}

/** The visitor's form as drawn in `html`, sent with its own token and slots. */
function sendDrawn(
  browser: Browser,
  path: string,
  html: string,
  fields: Record<string, string> = {},
  values: string[] = ['yes', 'no'],
): Promise<Response> {
  let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
  let ids = [...new Set([...html.matchAll(/name="slot-(\d+)"/g)].map((match) => match[1]))]
  let body: Record<string, string> = {
    _csrf: csrf,
    drawnAt: signFormStamp(
      VISITOR_FORM_PURPOSE,
      sessionSecrets(ENVIRONMENT),
      now().subtract({ hours: 1 }),
    ),
    email: VISITOR,
    intent: 'send',
    name: 'Klára Benešová',
  }
  ids.forEach((id, index) => {
    if (values[index] !== undefined) body[`slot-${id}`] = values[index]
  })
  return browser.post(path, { ...body, ...fields })
}

/** One of the card's buttons after a send (`17e`). */
async function cardAction(browser: Browser, path: string, intent: string): Promise<Response> {
  let token = await browser.csrfToken(path)
  return browser.post(path, { _csrf: token, intent })
}

/** The path of the newest confirmation link to `email`. */
function confirmationPath(email = VISITOR): string {
  let notice = [...testApp.notices.outbox]
    .reverse()
    .find((each) => each.kind === 'vote-confirmation' && each.to === email)
  return notice === undefined ? '' : new URL(notice.link).pathname
}

async function pendingCount(): Promise<number> {
  let opened = openDatabase(testApp.databaseFile)
  try {
    let result = await opened.database.exec(sql`SELECT COUNT(*) AS n FROM pending_votes`)
    return Number(result.rows?.[0]?.['n'] ?? 0)
  } finally {
    await opened.close()
  }
}

const VISITOR = 'klara.benesova@external.test'

describe('A visitor through the open link (17c–17g)', () => {
  beforeEach(async () => {
    await startMeetings('visitor')
  })

  afterEach(async () => {
    await testApp.close()
  })

  /** A meeting with the open link, Ondra invited, and the link's path. */
  async function meetingWithLink(fields: Record<string, string | string[]> = {}) {
    let jakub = await organiser()
    let key = keyOf(
      await create(jakub, { group: [], invitee: [GUEST], open_link: 'on', ...fields }),
    )
    return { jakub, key, path: await sharedPathOf(jakub, key) }
  }

  it('records nothing anybody sees, sends one e-mail carrying nothing typed, and shows 17e', async () => {
    let { jakub, key, path } = await meetingWithLink()
    let before = testApp.notices.outbox.length
    let visitor = testApp.browser()
    let sent = await visitorSend(visitor, path)
    assert.equal(sent.status, 303)
    assert.equal(sent.headers.get('Location'), path)

    let card = await textOf(visitor.get(path))
    assert.match(card, /Podívejte se do e-mailu/)
    assert.match(
      card,
      /Na adresu klara\.benesova@external\.test byl odeslán e-mail s odkazem\. Otevřete ho a potvrďte svůj hlas o termínu schůzky „Redakční rada · prosinec“\./,
    )
    assert.match(card, /Poslat znovu/)
    assert.match(card, /Zadat jinou adresu/)
    /* The card once: a reload draws the empty form, and sends nothing again. */
    let again = await textOf(visitor.get(path))
    assert.match(again, /Poslat odkaz k potvrzení/)
    assert.doesNotMatch(again, /klara\.benesova/)

    assert.equal(testApp.notices.outbox.length, before + 1)
    let notice = testApp.notices.outbox.at(-1)!
    assert.equal(notice.kind, 'vote-confirmation')
    assert.equal(notice.to, VISITOR)
    assert.match(notice.idempotencyKey, new RegExp(`^${key}:vote-confirmation:\\d+$`))
    assert.match(notice.link, new RegExp(`/m/${key}/i/[A-Za-z0-9_-]{43}$`))
    assert.doesNotMatch(JSON.stringify(notice), /Klára|Benešová/)

    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, GUEST])
    assert.doesNotMatch(await textOf(jakub.get(routes.meetings.show.href({ key }))), /klara/i)
  })

  it('answers an invited address as a stranger’s, with the same card and status', async () => {
    let { path } = await meetingWithLink()
    let stranger = await visitorSend(testApp.browser(), path)
    let invited = await visitorSend(testApp.browser(), path, { email: GUEST })
    assert.equal(invited.status, stranger.status)
    assert.equal(invited.headers.get('Location'), stranger.headers.get('Location'))
  })

  it('refuses each field at its place, keeping what was typed and chosen', async () => {
    let { path } = await meetingWithLink()
    let visitor = testApp.browser()
    let empty = await visitorSend(visitor, path, { email: '', name: ' ' }, ['maybe'])
    assert.equal(empty.status, 400)
    let html = await textOf(empty)
    assert.match(html, /Vyplňte jméno\./)
    assert.match(html, /Vyplňte e-mail\./)
    assert.match(html, /Vyberte jednu z možností\./)
    assert.match(html, /<input checked name="slot-\d+" value="maybe"/)

    let noAt = await textOf(visitorSend(visitor, path, { email: 'klara.external.test' }))
    assert.match(noAt, /Doplňte do e-mailové adresy zavináč\./)
    assert.match(noAt, /value="klara\.external\.test"/)
    assert.match(noAt, /value="Klára Benešová"/)
    let shape = await textOf(visitorSend(visitor, path, { email: 'klara@external' }))
    assert.match(shape, /Zadejte e-mail ve tvaru jan\.novak@external\.test\./)
    assert.equal(await pendingCount(), 0)
  })

  it('answers a filled honeypot or a missing stamp as sent, recording and sending nothing', async () => {
    let { path } = await meetingWithLink()
    let before = testApp.notices.outbox.length
    let bot = testApp.browser()
    let caught = await visitorSend(bot, path, { fax: '+420 777 000 000' })
    assert.equal(caught.status, 303)
    assert.match(await textOf(bot.get(path)), /Podívejte se do e-mailu/)
    let fast = await visitorSend(testApp.browser(), path, { drawnAt: '' })
    assert.equal(fast.status, 303)
    assert.equal(testApp.notices.outbox.length, before)
    assert.equal(await pendingCount(), 0)
  })

  it('refuses a second e-mail to the address within 5 minutes, the same for any address', async () => {
    let { path } = await meetingWithLink()
    await visitorSend(testApp.browser(), path)
    let again = await visitorSend(testApp.browser(), path)
    assert.equal(again.status, 429)
    let html = await textOf(again)
    assert.match(html, /Zkuste si odkaz poslat za 5 minut — limit odesílání byl vyčerpán\./)
    assert.match(html, /value="Klára Benešová"/)
    /* The message above the fields moves nothing typed between them in the browser. */
    assert.match(html, /data-rmx-key="name"/)
    assert.match(html, /data-rmx-key="email"/)
  })

  it('refuses the 21st send from one client within an hour', async () => {
    let { path } = await meetingWithLink()
    let visitor = testApp.browser()
    for (let index = 0; index < 20; index += 1) {
      assert.equal(
        (await visitorSend(visitor, path, { email: `host-${index}@external.test` })).status,
        303,
      )
    }
    let refused = await visitorSend(visitor, path, { email: 'host-21@external.test' })
    assert.equal(refused.status, 429)
    assert.match(await textOf(refused), /Z tohoto připojení už přišlo příliš mnoho žádostí\./)
  })

  it('refuses the 101st e-mail of the day for one meeting', async () => {
    let { key, path } = await meetingWithLink()
    let opened = openDatabase(testApp.databaseFile)
    try {
      for (let index = 0; index < 100; index += 1) {
        await opened.database.exec(
          sql`INSERT INTO notices (meeting_key, organiser_email, kind, status, created_at)
            VALUES (${key}, ${JAKUB.email}, 'vote-confirmation', 'sent', ${stamp(now())})`,
        )
      }
    } finally {
      await opened.close()
    }
    let refused = await visitorSend(testApp.browser(), path)
    assert.equal(refused.status, 429)
    assert.match(
      await textOf(refused),
      /Zkuste si odkaz poslat zítra\. Pro tuto schůzku už dnes další odkaz k.potvrzení poslat nejde\./,
    )
  })

  it('refuses a send after the link was turned off, keeping the values, with 17g’s sentence', async () => {
    let { jakub, key, path } = await meetingWithLink()
    let visitor = testApp.browser()
    let html = await (await visitor.get(path)).text()
    await answerDialog(
      jakub,
      routes.meetings.askSharedOff.href({ key }),
      routes.meetings.sharedOff.href({ key }),
    )
    let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
    let ids = [...html.matchAll(/name="slot-(\d+)"/g)].map((match) => match[1])
    let refused = await visitor.post(path, {
      _csrf: csrf,
      drawnAt: signFormStamp(
        VISITOR_FORM_PURPOSE,
        sessionSecrets(ENVIRONMENT),
        now().subtract({ hours: 1 }),
      ),
      email: VISITOR,
      intent: 'send',
      name: 'Klára Benešová',
      ...Object.fromEntries([...new Set(ids)].map((id) => [`slot-${id}`, 'yes'])),
    })
    assert.equal(refused.status, 409)
    let text = await textOf(refused)
    assert.match(text, /Otevřený odkaz na schůzku „Redakční rada · prosinec“ už je vypnutý\./)
    assert.match(text, /value="Klára Benešová"/)
  })

  it('sends again in place of the last, and goes back to the filled form for another address', async () => {
    let { path } = await meetingWithLink()
    let visitor = testApp.browser()
    await visitorSend(visitor, path, {}, ['maybe', 'no'])
    let first = confirmationPath()

    let limited = await cardAction(visitor, path, 'resend')
    assert.equal(limited.status, 429)
    let card = await textOf(limited)
    assert.match(card, /Zkuste si odkaz poslat za 5 minut — limit odesílání byl vyčerpán\./)
    assert.match(card, /Podívejte se do e-mailu/)

    let edit = await cardAction(visitor, path, 'edit')
    assert.equal(edit.status, 303)
    let form = await textOf(visitor.get(path))
    assert.match(form, /value="Klára Benešová"/)
    assert.match(form, /value="klara\.benesova@external\.test"/)
    assert.match(form, /<input checked name="slot-\d+" value="maybe"/)
    assert.match(form, /autofocus[^>]*name="email"|name="email"[^>]*autofocus/)

    /* Another address, sent from that form, replaces the row before it: its link opens
       nothing. */
    await sendDrawn(visitor, path, form, { email: 'klara@external.test' })
    let replaced = await testApp.browser().get(first)
    assert.equal(replaced.status, 410)
    assert.match(await textOf(replaced), /Tento už neplatí\./)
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
    assert.match(page, /<input checked name="slot-\d+" value="maybe"/)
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
    assert.doesNotMatch(after, /<input checked name="slot-\d+" value="maybe"/)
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
      VALUES (1, ${key}, ${`${inDays(14)}T18:00`})`)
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

  it('sends somebody signed in who posts the form to the link, which joins them', async () => {
    let { key, path } = await meetingWithLink()
    let eva = await signedIn(EVA)
    await eva.get(path)
    let posted = await eva.post(path, {
      _csrf: await eva.csrfToken(`/m/${key}`),
      email: VISITOR,
      intent: 'send',
      name: 'Klára Benešová',
    })
    assert.equal(posted.status, 303)
    assert.equal(posted.headers.get('Location'), path)
    assert.equal(await pendingCount(), 0)
  })

  it('shows a guest’s address to the organiser alone, and _Host_ to an invitee', async () => {
    let { jakub, key } = await meetingWithLink({ invitee: [GUEST, EVA.email], votes_visible: 'on' })
    let evas = await textOf((await signedIn(EVA)).get(`/m/${key}`))
    assert.match(evas, /Hlasy ostatních/)
    assert.match(evas, />Host</)
    assert.doesNotMatch(evas, /ondra\.cerny/)
    assert.match(await textOf(jakub.get(`/m/${key}`)), /ondra\.cerny@external\.test/)
  })

  it('shows a visitor a guest without a name as _Host_, never the address', async () => {
    let { path } = await meetingWithLink({ votes_visible: 'on' })
    let html = await textOf(testApp.browser().get(path))
    assert.match(html, /Hlasy ostatních/)
    assert.match(html, />Host</)
    assert.doesNotMatch(html, /ondra\.cerny/)
  })

  it('takes an account off the domain from the form’s sign-in back to the form, saying why', async () => {
    let { path } = await meetingWithLink()
    let visitor = testApp.browser()
    await visitor.get(path)
    let back = await visitor.signIn(PETR, path)
    assert.equal(back.headers.get('Location'), `${path}?error=domain`)
    let html = await textOf(visitor.get(`${path}?error=domain`))
    assert.match(html, /Vyberte účet Google, který spolek založil na doméně @vednemesicnik\.test\./)
    assert.match(html, /Poslat odkaz k potvrzení/)
  })

  it('keeps replacing the row it went back from after the edit form is refused', async () => {
    let { path } = await meetingWithLink()
    let visitor = testApp.browser()
    await visitorSend(visitor, path)
    let first = confirmationPath()
    await cardAction(visitor, path, 'edit')
    let form = await textOf(visitor.get(path))
    let refused = await sendDrawn(visitor, path, form, { email: 'klara' })
    assert.equal(refused.status, 400)
    await sendDrawn(visitor, path, await textOf(refused), {
      email: 'klara@external.test',
    })
    assert.equal((await testApp.browser().get(first)).status, 410)
  })

  it('sends an account off the domain from anywhere else to the sign-in page', async () => {
    let { key } = await meetingWithLink()
    let back = await testApp.browser().signIn(PETR, `/m/${key}`)
    assert.match(back.headers.get('Location') ?? '', /^\/sign-in\?error=domain&redirectTo=/)
  })

  it('sends a visitor’s form that lost its token back to the link', async () => {
    let { path } = await meetingWithLink()
    let refused = await testApp.browser().post(path, { _csrf: 'stale', intent: 'send' })
    assert.equal(refused.status, 303)
    assert.equal(refused.headers.get('Location'), path)
  })

  it('keeps the first link when the empty form, opened again, is sent for another address', async () => {
    let { key, path } = await meetingWithLink()
    let device = testApp.browser()
    await visitorSend(device, path)
    let first = confirmationPath()
    await visitorSend(device, path, { email: 'jana@external.test', name: 'Jana' })
    let opened = await testApp.browser().get(first)
    assert.equal(opened.status, 303)
    assert.equal(opened.headers.get('Location'), `/m/${key}`)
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

describe('The organiser’s results (14a, 14b, 14i, 13g)', () => {
  beforeEach(async () => {
    await startMeetings('results')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('folds the organiser’s own vote into a line, opened at its own address', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /Váš hlas: zatím neodeslán/)
    assert.match(page, />Organizujete vy</)
    assert.match(page, new RegExp(`href="/m/${key}/vote"[^>]*>Hlasovat<`))
    assert.doesNotMatch(page, /name="slot-/)
    assert.match(page, />Hlasy</)
    assert.match(page, /Bez hlasu: [^<]*\(s účtem\), [^<]*\(bez účtu\)\./)
    assert.match(page, />Připomenout</)

    let form = await textOf(jakub.get(routes.meetings.editVote.href({ key })))
    assert.match(form, /name="slot-/)
    assert.match(form, new RegExp(`href="/m/${key}"[^>]*>Zrušit<`))
    assert.match(form, /<h2 [^>]*autofocus[^>]*tabindex="-1"[^>]*>Váš hlas</i)

    assert.equal((await vote(jakub, key, ['yes', 'no'])).status, 303)
    page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /Váš hlas: <span[^>]*>[^<]+ Můžu<\/span> · <span[^>]*>[^<]+ Nemůžu/)
    assert.match(page, />Změnit</)

    let eva = await signedIn(EVA)
    let other = await eva.get(routes.meetings.editVote.href({ key }))
    assert.equal(other.status, 303)
    assert.equal(other.headers.get('Location'), `/m/${key}`)
    let evaPage = await textOf(eva.get(routes.meetings.show.href({ key })))
    assert.match(evaPage, />Hlasy ostatních</)
    assert.match(evaPage, />Organizuje Jakub Novák</)
  })

  it('keeps the votes hidden from an invitee after the deadline (13e)', async () => {
    let jakub = await organiser()
    let key = keyOf(
      await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST], votes_visible: [] }),
    )
    await vote(jakub, key, ['yes', 'yes'])
    await setDeadline(key, inDays(-1))
    let page = await textOf((await signedIn(EVA)).get(routes.meetings.show.href({ key })))
    assert.match(page, /Z ostatních pozvaných vidí váš hlas jen organizátor\./)
    assert.doesNotMatch(page, /Můžu<\/span>/)
  })
})
