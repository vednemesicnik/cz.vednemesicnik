import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createSignedInUntilCookie } from '../../auth/session.server.ts'
import { openDatabase } from '../../data/database.server.ts'
import { ARCHIVE_TITLE } from '../../domain/overview.ts'
import { stamp } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { ENVIRONMENT, EVA, MARIE, textOf } from '../../test-app.server.ts'
import {
  create,
  GUEST,
  inDays,
  KAREL,
  keyOf,
  organiser,
  setDeadline,
  setState,
  signedIn,
  startMeetings,
  testApp,
  vote,
} from './meeting-steps.server.ts'
import { meetingWithLink } from './open-link-steps.server.ts'

/** Eva Králová, who comes in through Redakční rada. */
const EVA_KRALOVA = {
  email: 'eva.kralova@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Eva Králová',
}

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
    // A member who is not invited may organise too, so the foot leads to the whole manual (30b).
    assert.match(html, /<footer data-page-foot="" [^>]*><a href="\/manual" [^>]*>Manuál/)

    assert.equal((await eva.get('/m/does-not-exist')).status, 404)
  })

  it('links a past and a cancelled meeting back to the archive, any other to Schůzky (11d, 14v)', async () => {
    let jakub = await organiser()
    let voting = keyOf(await create(jakub))
    let past = keyOf(await create(jakub))
    let cancelled = keyOf(await create(jakub))
    await setState(past, 'past')
    await setState(cancelled, 'cancelled')

    let toArchive = new RegExp(
      `<a [^>]*href="${routes.archive.href()}"[^>]*><span aria-hidden="true">‹</span><span>${ARCHIVE_TITLE}</span></a>`,
    )
    let toOverview = new RegExp(
      `<a [^>]*href="${routes.home.href()}"[^>]*><span aria-hidden="true">‹</span><span>Schůzky</span></a>`,
    )

    /* The panel item marked current names the same list as the link (`14v`). */
    let currentItem = (page: string) => page.match(/<a [^>]*aria-current="page"[^>]*>/)?.[0] ?? ''

    let votingPage = await textOf(jakub.get(`/m/${voting}`))
    assert.match(votingPage, toOverview)
    assert.doesNotMatch(votingPage, toArchive)
    assert.match(currentItem(votingPage), new RegExp(`href="${routes.home.href()}"`))
    for (let key of [past, cancelled]) {
      let page = await textOf(jakub.get(`/m/${key}`))
      assert.match(page, toArchive)
      assert.doesNotMatch(page, toOverview)
      assert.match(currentItem(page), new RegExp(`href="${routes.archive.href()}"`))
    }
  })
})

describe('Voting (13a, 13d, 13e, 13f)', () => {
  beforeEach(async () => {
    await startMeetings('voting')
  })

  afterEach(async () => {
    await testApp.close()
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
        sql`INSERT INTO slots (id, meeting_key, starts_at) VALUES (${newRowId()}, ${key}, ${`${inDays(20)}T18:00`})`,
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

describe('A guest’s personal link (10b, 10c, 13b)', () => {
  beforeEach(async () => {
    await startMeetings('guest')
  })

  afterEach(async () => {
    await testApp.close()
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
})

describe('A visitor through the open link (17c–17g)', () => {
  beforeEach(async () => {
    await startMeetings('visitor')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('shows a guest’s address to the organiser alone, and _Host_ to an invitee', async () => {
    let { jakub, key } = await meetingWithLink({ invitee: [GUEST, EVA.email], votes_visible: 'on' })
    let evas = await textOf((await signedIn(EVA)).get(`/m/${key}`))
    assert.match(evas, /Hlasy ostatních/)
    assert.match(evas, />Host</)
    assert.doesNotMatch(evas, /ondra\.cerny/)
    assert.match(await textOf(jakub.get(`/m/${key}`)), /ondra\.cerny@external\.test/)
  })
})

describe('The organiser’s results (14a, 14b, 14i, 13g)', () => {
  beforeEach(async () => {
    await startMeetings('results')
  })

  afterEach(async () => {
    await testApp.close()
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
