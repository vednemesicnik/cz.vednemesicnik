import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { MISSING_CHOICE_MESSAGE } from '../../domain/votes.ts'
import { routes } from '../../routes.ts'
import { EVA, MARIE, textOf } from '../../test-app.server.ts'
import {
  create,
  GUEST,
  guestBrowser,
  guestVote,
  inDays,
  KAREL,
  keyOf,
  organiser,
  plain,
  signedIn,
  startMeetings,
  testApp,
  vote,
  votesOf,
} from './meeting-steps.server.ts'
import { changedMessage, votedMessage } from './vote-text.ts'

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
      (await votesOf(key)).map((row) => row.value),
      ['yes', 'no'],
    )

    assert.equal((await vote(marie, key, ['maybe', 'yes'])).status, 303)
    assert.match(
      await textOf(marie.get(`/m/${key}`)),
      new RegExp(changedMessage(Temporal.PlainDate.from(inDays(5))).replaceAll('\u00a0', ' ')),
    )
    assert.deepEqual(
      (await votesOf(key)).map((row) => row.value),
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
    assert.match(html, /<input checked name="slot-[a-z0-9]+" value="maybe"/)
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
})

describe('A guest’s personal link (10b, 10c, 13b)', () => {
  beforeEach(async () => {
    await startMeetings('guest')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('takes the guest’s vote with their name, keeps the name and takes a changed vote', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let guest = await guestBrowser(key)

    let refused = await guestVote(guest, key, ['maybe', 'no'], '   ')
    assert.equal(refused.status, 400)
    let refusedHtml = await textOf(refused)
    assert.match(refusedHtml, /Napište jméno\./)
    assert.match(refusedHtml, /<input checked name="slot-[a-z0-9]+" value="maybe"/)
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
      (await votesOf(key)).filter((row) => row.email === GUEST).map((row) => row.value),
      ['no', 'maybe'],
    )

    // The others see the name, and the guest sees a domain invitee who has not voted as such.
    let marie = await signedIn(MARIE)
    assert.match(await textOf(marie.get(`/m/${key}`)), /Ondra Černý/)
    let guestsView = await textOf(guest.get(`/m/${key}`))
    assert.match(guestsView, /Marie Horáková[\s\S]*?bez hlasu/)
    assert.doesNotMatch(guestsView, /volno|obsazeno|nevíme/)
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
    assert.match(page, /data-detail-header-facts=""[^>]*>Organizujete vy · /)
    assert.match(page, new RegExp(`href="/m/${key}/vote"[^>]*>Hlasovat<`))
    assert.doesNotMatch(page, /name="slot-/)
    assert.match(page, />Hlasy</)
    assert.match(
      plain(page).replaceAll(/<[^>]*>/g, ''),
      /Bez hlasu: [^()]+ a [^()]+ \(s účtem\), ondra\.cerny@external\.test \(bez účtu\)\./,
    )
    assert.match(page, />Připomenout</)

    let form = await textOf(jakub.get(routes.meetings.editVote.href({ key })))
    assert.match(form, /name="slot-/)
    assert.match(form, new RegExp(`href="/m/${key}"[^>]*>Zpět<`))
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
    assert.match(evaPage, /data-detail-header-facts=""[^>]*>Organizuje Jakub Novák · /)
  })
})
