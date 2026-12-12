import * as assert from 'remix/assert'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'
import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'

import { createSignedInUntilCookie } from '../../auth/session.server.ts'
import { openDatabase } from '../../data/database.server.ts'
import { hashToken, NOTICES_PER_DAY } from '../../data/meetings.server.ts'
import { MESSAGES } from '../../domain/meeting-form.ts'
import { FULL_MESSAGE, tooManyText } from '../../domain/public/invitees.ts'
import { now, pragueDate, stamp } from '../../domain/time.ts'
import { sessionSecrets } from '../../environment.server.ts'
import { routes } from '../../routes.ts'
import {
  ENVIRONMENT,
  EVA,
  JAKUB,
  MARIE,
  PETR,
  startTestApp,
  type TestApp,
  textOf,
} from '../../test-app.server.ts'

import { CHOSEN_LABELS, MISSING_CHOICE_MESSAGE } from '../../domain/votes.ts'
import {
  changedMessage,
  CONFIRM_MESSAGES,
  CREATED_MESSAGE,
  DATES_GONE_MESSAGE,
  linkClientLimitMessage,
  linkLimitMessage,
  noticeCapMessage,
  OPEN_LINK_MESSAGES,
  VISITOR_FORM_PURPOSE,
  VOTE_STANDS_MESSAGE,
  votedMessage,
} from './controller.tsx'
import {
  CANCEL_TEXT,
  cancellationsSentText,
  cancelledDateText,
  cancellingWaitsText,
  cancelOpenLinkText,
  cancelRecipientsText,
} from './cancel-text.ts'
import {
  ALREADY_CANCELLED_MESSAGE,
  ALREADY_CONFIRMED_MESSAGE,
  changesCapText,
  changesSentText,
  CONFIRMED_MEANWHILE_MESSAGE,
  confirmingText,
  locksChangedText,
  VOTING_ENDED_MESSAGE,
} from './edit-text.ts'
import {
  INVITE_TEXT,
  inviteCapText,
  inviteSpentText,
  invitingWaitsText,
  partlyInvitedMessage,
  partlySentMessage,
  REMIND_UNREACHED,
  sentMessage,
  skippedText,
} from './invitation-text.ts'
import { MEET_FIELD } from './confirm-dialog.tsx'
import { NOT_RECORDED_SENTENCE, sharedEndSentence } from './guest-card-page.tsx'
import { CONFIRMED_TEXT, durationText } from './meeting-page.tsx'
import { partlyRemindedMessage } from './reminder-text.ts'
import { UNREACHED_TEXT } from './unreached-text.ts'
import { BEGUN_LABEL } from '../../ui/vote-overview/component.tsx'

let testApp: TestApp

type Browser = ReturnType<TestApp['browser']>

const RADA = 'redakcni-rada@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'
const KAREL = 'karel.cerny@vednemesicnik.test'
const WEB = 'web@vednemesicnik.test'

/** `count` members on the domain, none of them the organiser. */
function members(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `clen-${index + 1}@vednemesicnik.test`)
}

function addressOf(name: string): string {
  return `${name}@external.test`
}

/** Days from today in Prague, as a date field sends them. */
function inDays(days: number): string {
  return pragueDate(now()).add({ days }).toString()
}

/** Jakub, a member of Výbor spolku, which Marie lists as an organiser group first. */
async function organiser(): Promise<Browser> {
  let marie = testApp.browser()
  await marie.signIn(MARIE)
  let token = await marie.csrfToken(routes.settings.index.href())
  await marie.post(routes.settings.addAccess.href(), {
    _csrf: token,
    email: 'vybor@vednemesicnik.test',
    kind: 'group',
  })
  let jakub = testApp.browser()
  await jakub.signIn(JAKUB)
  return jakub
}

async function signedIn(account = EVA): Promise<Browser> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return browser
}

/** Sends _Nová schůzka_ as the page draws it, with whatever `fields` change. */
async function create(
  browser: Browser,
  fields: Record<string, string | string[]> = {},
): Promise<Response> {
  let html = await (await browser.get(routes.meetings.new.href())).text()
  let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
  let submission = /name="submission" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
  return browser.post(routes.meetings.create.href(), {
    _csrf: csrf,
    deadline: inDays(5),
    duration: '90',
    group: RADA,
    invitee: [KAREL, GUEST],
    slot_day: [inDays(7), inDays(14)],
    slot_time: ['18:00', '18:00'],
    submission,
    title: 'Redakční rada · prosinec',
    votes_visible: 'on',
    ...fields,
  })
}

function keyOf(response: Response): string {
  let location = response.headers.get('Location') ?? ''
  return /^\/m\/([A-Za-z0-9_-]+)$/.exec(location)?.[1] ?? ''
}

async function inviteeEmails(key: string): Promise<string[]> {
  let opened = openDatabase(testApp.databaseFile)
  try {
    let result = await opened.database.exec(
      sql`SELECT email FROM invitees WHERE meeting_key = ${key} ORDER BY id`,
    )
    return (result.rows ?? []).map((row) => String(row['email']))
  } finally {
    await opened.close()
  }
}

describe('Nová schůzka (12a–12c)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('meetings')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('shows the form to an organiser, and the way to it from /', async () => {
    let jakub = await organiser()
    assert.match(await textOf(jakub.get(routes.home.href())), /href="\/new"[^>]*>Nová schůzka/)
    let html = await textOf(jakub.get(routes.meetings.new.href()))
    assert.match(html, /<h1[^>]*>Nová schůzka<\/h1>/)
    assert.match(html, /Lidé a skupiny/)
    assert.match(html, /Pozvaní vidí, jak hlasovali ostatní/)
    assert.match(html, /<input name="votes_visible"[^>]* checked \/>/)
    assert.match(html, /Po založení začne aplikace rozesílat e-mailové pozvánky\./)
  })

  it('answers 403 to anybody on the domain outside an organiser group, and sends the signed-out to sign in', async () => {
    let eva = await signedIn(EVA)
    assert.doesNotMatch(await textOf(eva.get(routes.home.href())), /Nová schůzka/)
    assert.equal((await eva.get(routes.meetings.new.href())).status, 403)
    assert.equal((await eva.get(`${routes.meetings.directory.href()}?q=red`)).status, 403)
    let token = await eva.csrfToken(routes.home.href())
    let refused = await eva.post(routes.meetings.create.href(), { _csrf: token, title: 'x' })
    assert.equal(refused.status, 403)

    let nobody = testApp.browser()
    let response = await nobody.get(routes.meetings.new.href())
    assert.equal(response.status, 303)
    assert.match(response.headers.get('Location') ?? '', /^\/sign-in\?redirectTo=%2Fnew/)
  })

  it('suggests people on the domain and only the groups on the allow-list, never cached', async () => {
    let jakub = await organiser()
    let response = await jakub.get(`${routes.meetings.directory.href()}?q=red`)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    let answer = (await response.json()) as {
      groups: { email: string }[]
      people: { email: string }[]
      status: string
    }
    assert.equal(answer.status, 'ok')
    assert.deepEqual(answer.groups.map((group) => group.email).sort(), [
      RADA,
      'web@vednemesicnik.test',
    ])
    assert.deepEqual(
      answer.people.map((person) => person.email),
      ['zdenek.redl@vednemesicnik.test'],
    )

    // Šéfredakce matches too, and is not on the list: neither its search nor its members.
    let members = await jakub.get(
      `${routes.meetings.directory.href()}?group=sefredakce@vednemesicnik.test`,
    )
    assert.deepEqual(await members.json(), { status: 'unknown-group' })

    testApp.directory.setMode('unavailable')
    let down = await jakub.get(`${routes.meetings.directory.href()}?q=red`)
    assert.deepEqual(await down.json(), { status: 'unavailable' })
  })

  it('saves the meeting, expands the group once and invites everybody but the organiser', async () => {
    let jakub = await organiser()
    let response = await create(jakub)
    assert.equal(response.status, 303)
    let key = keyOf(response)
    assert.notEqual(key, '')

    // Redakční rada's six others, Karel and the typed guest; Jakub is in the group too.
    let outbox = testApp.notices.outbox.filter((notice) => notice.kind === 'invitation')
    assert.equal(testApp.notices.outbox.length, 8)
    assert.equal(
      outbox.some((notice) => notice.to === JAKUB.email),
      false,
    )
    for (let notice of outbox) {
      assert.equal(notice.kind, 'invitation')
      assert.equal(notice.organiser.email, JAKUB.email)
      assert.equal(notice.meeting.title, 'Redakční rada · prosinec')
      assert.deepEqual(notice.meeting.slots, [`${inDays(7)}T18:00`, `${inDays(14)}T18:00`])
      assert.match(notice.idempotencyKey, new RegExp(`^${key}:invitation:\\d+$`))
    }

    // A guest, typed or from the group, gets a personal link, stored only hashed.
    let guests = outbox
      .filter((notice) => notice.isGuest)
      .map((notice) => notice.to)
      .sort()
    assert.deepEqual(guests, [GUEST, 'petra.dvorakova@external.test'])
    let opened = openDatabase(testApp.databaseFile)
    try {
      for (let notice of outbox) {
        let token = /\/m\/[^/]+\/i\/([A-Za-z0-9_-]+)$/.exec(notice.link)?.[1]
        if (!notice.isGuest) {
          assert.equal(notice.link, `http://127.0.0.1:44310/m/${key}`)
          continue
        }
        assert.ok(token)
        let found = await opened.database.exec(
          sql`SELECT COUNT(*) AS n FROM guest_links WHERE token_hash = ${hashToken(token)}`,
        )
        assert.equal(Number(found.rows?.[0]?.['n']), 1)
      }
      let statuses = await opened.database.exec(sql`SELECT DISTINCT status FROM notices`)
      assert.deepEqual(statuses.rows, [{ status: 'sent' }])
    } finally {
      await opened.close()
    }

    let page = await textOf(jakub.get(`/m/${key}`))
    assert.match(page, /Pozvánky odešly 8 lidem\./)
    assert.match(page, /<h1[^>]*>Redakční rada · prosinec<\/h1>/)
    assert.match(page, /Organizujete vy/)
    assert.match(page, /1,5 hodiny/)

    // The group changes after saving: the meeting does not.
    let before = await inviteeEmails(key)
    testApp.directory.join(RADA, 'nova.clenka@vednemesicnik.test')
    assert.deepEqual(await inviteeEmails(key), before)
    assert.equal(before.length, 9)
    assert.equal(before[0], JAKUB.email)
  })

  it('creates one meeting for a form sent twice', async () => {
    let jakub = await organiser()
    let html = await (await jakub.get(routes.meetings.new.href())).text()
    let submission = /name="submission" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
    let first = await create(jakub, { submission })
    let second = await create(jakub, { submission })
    assert.equal(keyOf(first), keyOf(second))
    assert.equal(testApp.notices.outbox.length, 8)
  })

  it('refuses a group off the allow-list, even one sent by hand', async () => {
    let jakub = await organiser()
    let response = await create(jakub, { group: 'sefredakce@vednemesicnik.test' })
    assert.equal(response.status, 400)
    assert.match(
      await textOf(response),
      /Odeberte z pozvaných skupinu „sefredakce@vednemesicnik\.test“\. Tuto skupinu nelze pozvat\./,
    )
    assert.equal(testApp.notices.outbox.length, 0)
  })

  it('treats a group typed as a person as a group: expanded when allowed, refused when not', async () => {
    let jakub = await organiser()
    let refused = await create(jakub, { group: [], invitee: ['sefredakce@vednemesicnik.test'] })
    assert.equal(refused.status, 400)
    assert.match(await textOf(refused), /Tuto skupinu nelze pozvat\./)

    let saved = await create(jakub, { group: [], invitee: [WEB] })
    assert.equal(saved.status, 303)
    let sentTo = testApp.notices.outbox.map((notice) => notice.to)
    assert.ok(!sentTo.includes(WEB))
    assert.ok(sentTo.includes('karel.cerny@vednemesicnik.test'))
  })

  it('refuses a group that brings nobody but the organiser', async () => {
    let jakub = await organiser()
    testApp.directory.setMembers(WEB, [JAKUB.email])
    let response = await create(jakub, { group: WEB, invitee: [] })
    assert.equal(response.status, 400)
    assertSays(
      await textOf(response),
      'Pozvěte kromě sebe aspoň jednoho člověka. Z vybrané skupiny není koho dalšího pozvat.',
    )

    testApp.directory.setMembers(RADA, [])
    let empty = await create(jakub, { group: [WEB, RADA], invitee: [] })
    assert.equal(empty.status, 400)
    assertSays(
      await textOf(empty),
      'Pozvěte kromě sebe aspoň jednoho člověka. Z vybraných skupin není koho dalšího pozvat.',
    )

    /* The open link may bring somebody, so the meeting stands without an invitee. */
    let open = await create(jakub, { group: WEB, invitee: [], open_link: 'on' })
    assert.equal(open.status, 303)
  })

  it('draws a group typed as a person back as a counted group when the save is refused', async () => {
    let jakub = await organiser()
    testApp.directory.setMembers(WEB, members(59))
    let response = await create(jakub, { group: [], invitee: [WEB, GUEST] })
    assert.equal(response.status, 400)
    let html = await textOf(response)
    assert.match(html, /Snižte počet pozvaných na 60 nebo méně\./)
    assert.match(html, /59 lidí/)
    assert.match(html, /name="group" type="hidden" value="web@vednemesicnik\.test"/)
  })

  it('counts the 60 after a group expands', async () => {
    let jakub = await organiser()
    testApp.directory.setMembers(WEB, members(59))
    let response = await create(jakub, { group: WEB, invitee: [GUEST] })
    assert.equal(response.status, 400)
    assert.match(await textOf(response), /Snižte počet pozvaných na 60 nebo méně\./)
    assert.equal(testApp.notices.outbox.length, 0)
  })

  it('refuses a save that would pass 300 e-mails a day, with what is left', async () => {
    let jakub = await organiser()
    testApp.directory.setMembers(WEB, members(59))
    for (let index = 0; index < 5; index++) {
      assert.equal((await create(jakub, { group: WEB, invitee: [] })).status, 303)
    }
    let response = await create(jakub, { group: WEB, invitee: [] })
    assert.equal(response.status, 429)
    assert.match(
      (await textOf(response)).replaceAll('\u00a0', ' '),
      new RegExp(noticeCapMessage(5).replaceAll('\u00a0', ' ').replace(/[.]/g, '\\.')),
    )
    assert.equal(testApp.notices.outbox.length, 295)
  })

  it('comes back from a refusal with its groups counted and focus on the first error', async () => {
    let jakub = await organiser()
    let response = await create(jakub, { title: '' })
    assert.equal(response.status, 400)
    let html = await textOf(response)
    assert.match(html, /7 lidí/)
    assert.match(
      html,
      /<input[^>]*autofocus[^>]*name="title"|<input[^>]*name="title"[^>]*autofocus/,
    )
    assert.equal(html.match(/autofocus/g)?.length, 1)
  })

  it('saves nothing while the directory cannot expand a group, and says so once, over the form', async () => {
    let jakub = await organiser()
    testApp.directory.setMode('unavailable')
    let response = await create(jakub)
    assert.equal(response.status, 400)
    let html = await textOf(response)
    assert.match(
      html,
      /Zkuste schůzku založit později nebo místo skupiny zadejte e-mailové adresy jednotlivých lidí\. Adresář spolku teď není dostupný\./,
    )
    assert.doesNotMatch(html, /Zadejte e-mailovou adresu ručně\./)
    // Without a group, typed addresses still save.
    let typed = await create(jakub, { group: [], invitee: [GUEST] })
    assert.equal(typed.status, 303)
  })

  it('comes back with every refusal at its field, and what was sent kept', async () => {
    let jakub = await organiser()
    let response = await create(jakub, {
      deadline: inDays(20),
      group: [],
      invitee: [],
      slot_day: [inDays(-1)],
      slot_time: ['18:00'],
      title: '',
    })
    assert.equal(response.status, 400)
    let html = await textOf(response)
    assert.match(html, /Napište název schůzky\./)
    assert.match(html, /Pozvěte kromě sebe aspoň jednoho člověka nebo skupinu\./)
    assert.match(html, /Zvolte budoucí termín\./)
    assert.match(html, new RegExp(`value="${inDays(20)}"`))
  })

  it('refuses the eleventh meeting of the day with the warning over the form', async () => {
    let jakub = await organiser()
    for (let index = 0; index < 10; index += 1) {
      assert.equal((await create(jakub, { group: [], invitee: [GUEST] })).status, 303)
    }
    let response = await create(jakub, { group: [], invitee: [GUEST] })
    assert.equal(response.status, 429)
    assert.match(
      await textOf(response),
      /Další schůzku můžete založit zítra\. Dnes jste už založili 10 schůzek\./,
    )
  })

  it('keeps the meeting when an invitation fails, records it and reports no address', async () => {
    let jakub = await organiser()
    testApp.notices.setMode('fails')
    let response = await create(jakub, { group: [], invitee: [GUEST, KAREL] })
    assert.equal(response.status, 303)
    let key = keyOf(response)
    let page = await textOf(jakub.get(`/m/${key}`))
    assert.match(page, /Schůzka je založená\. Odeslání žádné z pozvánek se nepodařilo potvrdit\./)

    let opened = openDatabase(testApp.databaseFile)
    try {
      let statuses = await opened.database.exec(sql`SELECT status FROM notices`)
      assert.deepEqual(statuses.rows, [{ status: 'failed' }, { status: 'failed' }])
    } finally {
      await opened.close()
    }
    assert.equal(testApp.errors.length, 2)
    for (let { error } of testApp.errors) {
      let message = String(error)
      assert.match(message, new RegExp(key))
      assert.equal(message.includes(GUEST) || message.includes(KAREL), false)
    }
  })
})

describe('A meeting’s page (/m/{key})', () => {
  beforeEach(async () => {
    testApp = await startTestApp('meeting-page')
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

/** The dates of the vote form: on the meeting's page, or at the organiser's own address (`14a`). */
async function slotIdsOf(browser: Browser, key: string): Promise<number[]> {
  for (let href of [routes.meetings.show.href({ key }), routes.meetings.editVote.href({ key })]) {
    let html = await (await browser.get(href)).text()
    let ids = [
      ...new Set([...html.matchAll(/name="slot-(\d+)"/g)].map((match) => Number(match[1]))),
    ]
    if (ids.length > 0) return ids
  }
  return []
}

/** Sends a vote as the page draws it: a choice per date in `values`, by the dates' order. */
async function vote(browser: Browser, key: string, values: (string | null)[]): Promise<Response> {
  let ids = await slotIdsOf(browser, key)
  let token = await browser.csrfToken(routes.meetings.show.href({ key }))
  let fields: Record<string, string> = { _csrf: token }
  ids.forEach((id, index) => {
    let value = values[index]
    if (value !== null && value !== undefined) fields[`slot-${id}`] = value
  })
  return browser.post(routes.meetings.vote.href({ key }), fields)
}

async function votesOf(key: string): Promise<Record<string, unknown>[]> {
  let opened = openDatabase(testApp.databaseFile)
  try {
    let result = await opened.database.exec(
      sql`SELECT invitees.email, slots.starts_at, votes.value
        FROM votes JOIN invitees ON invitees.id = votes.invitee_id
        JOIN slots ON slots.id = votes.slot_id
        WHERE invitees.meeting_key = ${key} ORDER BY invitees.email, slots.starts_at`,
    )
    return result.rows ?? []
  } finally {
    await opened.close()
  }
}

describe('Voting (13a, 13d, 13e, 13f)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('voting')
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

  it('reminds who has not voted, the organiser never, and once in 24 hours (14a)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
    let eva = await signedIn(EVA)
    await vote(eva, key, ['yes', 'no'])
    let invitations = testApp.notices.outbox.length

    let csrf = await jakub.csrfToken(routes.meetings.show.href({ key }))
    await jakub.post(routes.meetings.remind.href({ key }), { _csrf: csrf })
    let reminders = testApp.notices.outbox.slice(invitations)
    assert.deepEqual(
      reminders.map((notice) => [notice.kind, notice.to]),
      [
        ['reminder', KAREL],
        ['reminder', GUEST],
      ],
    )
    let guestReminder = reminders.find((notice) => notice.to === GUEST)
    assert.match(guestReminder?.link ?? '', new RegExp(`/m/${key}/i/`))
    assert.match(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /Připomínka hlasování odešla 2 lidem\./,
    )

    await jakub.post(routes.meetings.remind.href({ key }), { _csrf: csrf })
    assert.equal(testApp.notices.outbox.length, invitations + 2)
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    /* The toast after the refused second send, and the sentence in place of the button (14j). */
    assert.match(page, /Připomínka už odešla \d+\. \d+\. \d{4}/)
    assert.match(page, /Připomínka odešla \d+\. \d+\. \d{4}/)
    assert.doesNotMatch(page, />Připomenout</)
    assert.equal(
      (await eva.post(routes.meetings.remind.href({ key }), { _csrf: csrf })).status,
      403,
    )
  })

  it('says a reminder is not confirmed, never that it did not leave (14j)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    let show = routes.meetings.show.href({ key })
    let csrf = await jakub.csrfToken(show)
    testApp.notices.setMode('fails')
    await jakub.post(routes.meetings.remind.href({ key }), { _csrf: csrf })
    let page = await textOf(jakub.get(show))
    assertSays(page, partlyRemindedMessage(0, 2))
    assert.doesNotMatch(page, /nepodařilo odeslat/)
    assert.match(page, />Připomenout</)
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
  let plain = (text: string) => text.replaceAll('\u00a0', ' ')

  it('counts invitations in the right form, 21 and 22 included', () => {
    assert.equal(
      plain(noticeCapMessage(1)),
      'Pozvěte méně lidí nebo schůzku založte zítra. Dnes můžete poslat ještě 1 pozvánku.',
    )
    assert.match(plain(noticeCapMessage(3)), /ještě 3 pozvánky\.$/)
    assert.match(plain(noticeCapMessage(22)), /ještě 22 pozvánek\.$/)
    assert.equal(
      plain(noticeCapMessage(0)),
      'Schůzku založte zítra. Dnes už za vás aplikace odeslala 300 e-mailů.',
    )
  })

  it('says first what failed, then what left', () => {
    assert.equal(sentMessage(1), 'Pozvánka odešla jednomu člověku.')
    assert.equal(sentMessage(8), 'Pozvánky odešly 8 lidem.')
    assert.equal(
      plain(partlySentMessage(6, 2)),
      'U 2 pozvánek se nepodařilo potvrdit odeslání. Pozvánky odešly 6 lidem.',
    )
    assert.equal(
      plain(partlySentMessage(1, 1)),
      'U 1 pozvánky se nepodařilo potvrdit odeslání. Pozvánka odešla jednomu člověku.',
    )
    assert.equal(
      plain(partlySentMessage(0, 3)),
      'Schůzka je založená. Odeslání žádné z pozvánek se nepodařilo potvrdit.',
    )
  })

  it('says which reminders nothing confirmed, then which left', () => {
    assert.equal(
      plain(partlyRemindedMessage(2, 2)),
      'U 2 připomínek se nepodařilo potvrdit odeslání. Připomínka hlasování odešla 2 lidem.',
    )
    assert.equal(
      plain(partlyRemindedMessage(1, 1)),
      'U 1 připomínky se nepodařilo potvrdit odeslání. Připomínka hlasování odešla jednomu člověku.',
    )
    assert.equal(
      plain(partlyRemindedMessage(0, 3)),
      'Zkuste připomenout později. Odeslání žádné z připomínek se nepodařilo potvrdit.',
    )
    assert.equal(
      plain(partlyRemindedMessage(0, 1)),
      'Zkuste připomenout později. Odeslání připomínky se nepodařilo potvrdit.',
    )
  })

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

/** The path of the guest's newest link to the meeting `key`. */
function guestLinkPath(key: string): string {
  let notice = [...testApp.notices.outbox]
    .reverse()
    .find((each) => each.to === GUEST && each.meeting.key === key)
  return notice === undefined ? '' : new URL(notice.link).pathname
}

/** A browser that opened the guest's link and keeps the meeting cookie. */
async function guestBrowser(key: string): Promise<Browser> {
  let guest = testApp.browser()
  let opened = await guest.get(guestLinkPath(key))
  assert.equal(opened.status, 303)
  assert.equal(opened.headers.get('Location'), `/m/${key}`)
  return guest
}

/** A guest's vote as the page draws it, with the name field. */
async function guestVote(
  browser: Browser,
  key: string,
  values: string[],
  name: string,
): Promise<Response> {
  let ids = await slotIdsOf(browser, key)
  let token = await browser.csrfToken(routes.meetings.show.href({ key }))
  let fields: Record<string, string> = { _csrf: token, name }
  ids.forEach((id, index) => {
    fields[`slot-${id}`] = values[index] ?? 'yes'
  })
  return browser.post(routes.meetings.vote.href({ key }), fields)
}

/** _Poslat odkaz znovu_ for `email` from the choice card. */
async function requestLink(browser: Browser, key: string, email: string): Promise<Response> {
  let show = routes.meetings.show.href({ key })
  // The card after a request carries no form; the next visit shows the choice again.
  let token = (await browser.csrfToken(show)) || (await browser.csrfToken(show))
  return browser.post(routes.meetings.requestLink.href({ key }), { _csrf: token, email })
}

async function setState(key: string, state: string): Promise<void> {
  let opened = openDatabase(testApp.databaseFile)
  try {
    await opened.database.exec(sql`UPDATE meetings SET state = ${state} WHERE key = ${key}`)
  } finally {
    await opened.close()
  }
}

describe('A guest’s personal link (10b, 10c, 13b)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('guest')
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

/** The open link's path as the organiser's block shows it, `''` while there is none. */
async function sharedPathOf(browser: Browser, key: string): Promise<string> {
  let html = await (await browser.get(routes.meetings.show.href({ key }))).text()
  return new RegExp(`/m/${key}/o/[A-Za-z0-9_-]{43}`).exec(html)?.[0] ?? ''
}

/** Sends one of the open link's dialogs as the page at `ask` draws it. */
async function answerDialog(
  browser: Browser,
  ask: string,
  action: string,
  fields: Record<string, string> = {},
): Promise<Response> {
  let html = await (await browser.get(ask)).text()
  let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
  let replacing = /name="replacing" type="hidden" value="(\d+)"/.exec(html)?.[1]
  return browser.post(action, {
    _csrf: csrf,
    ...(replacing === undefined ? {} : { replacing }),
    ...fields,
  })
}

async function openLinkCount(key: string): Promise<number> {
  let opened = openDatabase(testApp.databaseFile)
  try {
    let result = await opened.database.exec(
      sql`SELECT COUNT(*) AS n FROM open_links WHERE meeting_key = ${key}`,
    )
    return Number(result.rows?.[0]?.['n'] ?? 0)
  } finally {
    await opened.close()
  }
}

describe('The open link (17a, 17b, 17g)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('open-link')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('offers the link in 12a and creates the meeting with nobody else invited', async () => {
    let jakub = await organiser()
    let form = await textOf(jakub.get(routes.meetings.new.href()))
    assert.match(form, /<input name="open_link"[^>]*type="checkbox"/)
    assert.match(form, /Vytvořit otevřený odkaz/)
    assert.match(form, /\(nepovinné\)/)

    let response = await create(jakub, {
      group: [],
      invitee: [],
      open_link: 'on',
      votes_visible: [],
    })
    assert.equal(response.status, 303)
    let key = keyOf(response)
    assert.equal(testApp.notices.outbox.length, 0)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email])

    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, new RegExp(CREATED_MESSAGE.replace('.', '\\.')))
    assert.match(page, /Otevřený odkaz<\/h2>/)
    assert.match(page, /zatím se přes něj nikdo nepřidal/)
    assert.match(page, /data-changed=""/)
    assert.match(page, /Kopírovat/)
    assert.match(page, new RegExp(`127\\.0\\.0\\.1:44310/m/${key}/o/`))
    /* Tinted until the next load only. */
    assert.doesNotMatch(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /data-changed=""/,
    )
    /* Without the link, the organiser alone is refused as before. */
    let refused = await create(jakub, { group: [], invitee: [] })
    assert.equal(refused.status, 400)
  })

  it('turns the link on from ⋯, hiding the votes unless chosen, once for two tabs', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /Další akce schůzky Redakční rada · prosinec/)
    assert.match(page, /Zapnout otevřený odkaz/)
    assert.doesNotMatch(page, /Otevřený odkaz<\/h2>/)

    let ask = routes.meetings.askSharedOn.href({ key })
    let dialog = await textOf(jakub.get(ask))
    assert.match(dialog, /Zapnout otevřený odkaz\?/)
    assert.match(dialog, /<input name="votes_visible"/)
    assert.doesNotMatch(dialog, /později je nepůjde zpřístupnit/)

    let sent = await answerDialog(jakub, ask, routes.meetings.sharedOn.href({ key }))
    assert.equal(sent.headers.get('Location'), `/m/${key}`)
    let after = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(after, new RegExp(OPEN_LINK_MESSAGES.on.replace('.', '\\.')))
    assert.match(after, /hlasy ostatních vidíte jen vy/)
    assert.doesNotMatch(after, /Zapnout otevřený odkaz/)

    /* A second tab sends the dialog again: nothing new. */
    await jakub.post(routes.meetings.sharedOn.href({ key }), {
      _csrf: await jakub.csrfToken(routes.meetings.show.href({ key })),
    })
    assert.equal(await openLinkCount(key), 1)
  })

  it('warns in 17a that hiding cannot be undone once somebody voted, and keeps votes shown when chosen', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub))
    await vote(jakub, key, ['yes', 'no'])
    let ask = routes.meetings.askSharedOn.href({ key })
    assert.match(await textOf(jakub.get(ask)), /později je nepůjde zpřístupnit/)
    await answerDialog(jakub, ask, routes.meetings.sharedOn.href({ key }), { votes_visible: 'on' })
    assert.doesNotMatch(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /hlasy ostatních vidíte jen vy/,
    )
  })

  it('issues a new link and turns it off through their dialogs, never a third link from a second tab', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { open_link: 'on' }))
    let first = await sharedPathOf(jakub, key)
    let askNew = routes.meetings.askSharedNew.href({ key })
    let askOff = routes.meetings.askSharedOff.href({ key })
    let html = await (await jakub.get(askNew)).text()
    assert.match(html, /Vydat nový otevřený odkaz\?/)
    let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
    let shown = /name="replacing" type="hidden" value="(\d+)"/.exec(html)?.[1] ?? ''

    await jakub.post(routes.meetings.sharedNew.href({ key }), { _csrf: csrf, replacing: shown })
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /Nasdílejte nový odkaz tam, kde jste sdíleli původní\. Starý už neplatí\./)
    let second = await sharedPathOf(jakub, key)
    assert.notEqual(second, first)

    /* The second tab still shows the first link. */
    await jakub.post(routes.meetings.sharedNew.href({ key }), { _csrf: csrf, replacing: shown })
    page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /Otevřený odkaz se mezitím změnil\./)
    assert.equal(await openLinkCount(key), 2)
    assert.equal(await sharedPathOf(jakub, key), second)

    assert.match(await textOf(jakub.get(askOff)), /Vypnout otevřený odkaz\?/)
    await answerDialog(jakub, askOff, routes.meetings.sharedOff.href({ key }))
    page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /Otevřený odkaz je vypnutý\./)
    assert.doesNotMatch(page, /Otevřený odkaz<\/h2>/)
    assert.match(page, /Zapnout otevřený odkaz/)

    await jakub.post(routes.meetings.sharedNew.href({ key }), { _csrf: csrf, replacing: shown })
    assert.match(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /Otevřený odkaz už je vypnutý\./,
    )
    assert.equal(await openLinkCount(key), 2)
  })

  it('lets only the organiser reach the dialogs', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { invitee: ['eva.mala@vednemesicnik.test'] }))
    let eva = await signedIn(EVA)
    assert.equal((await eva.get(routes.meetings.askSharedOn.href({ key }))).status, 403)
    let csrf = await eva.csrfToken(routes.meetings.show.href({ key }))
    let sent = await eva.post(routes.meetings.sharedOn.href({ key }), { _csrf: csrf })
    assert.equal(sent.status, 403)
    assert.equal(await openLinkCount(key), 0)
    let anonymous = testApp.browser()
    let response = await anonymous.get(routes.meetings.askSharedOn.href({ key }))
    assert.match(response.headers.get('Location') ?? '', /^\/sign-in\?/)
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

  it('removes who came through the link from ⋯ (17h), never an invitation’s row nor after voting', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [GUEST], open_link: 'on' }))
    let eva = await signedIn(EVA)
    await eva.get(await sharedPathOf(jakub, key))
    let opened = openDatabase(testApp.databaseFile)
    let ids: Record<string, string>
    try {
      let found = await opened.database.exec(
        sql`SELECT id, email FROM invitees WHERE meeting_key = ${key}`,
      )
      ids = Object.fromEntries(
        (found.rows ?? []).map((row) => [String(row['email']), String(row['id'])]),
      )
    } finally {
      await opened.close()
    }
    let askEva = routes.meetings.askRemoveInvitee.href({ id: ids[EVA.email]!, key })
    let removeEva = routes.meetings.removeInvitee.href({ id: ids[EVA.email]!, key })

    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.ok(page.includes(askEva))
    assert.ok(!page.includes(routes.meetings.askRemoveInvitee.href({ id: ids[GUEST]!, key })))
    assert.equal((await eva.get(askEva)).status, 403)
    let guestAsk = await jakub.get(routes.meetings.askRemoveInvitee.href({ id: ids[GUEST]!, key }))
    assert.equal(guestAsk.headers.get('Location'), `/m/${key}`)

    let dialog = await textOf(jakub.get(askEva))
    assert.match(dialog, /Odebrat z pozvaných\?/)
    assert.ok(dialog.includes(EVA.email))
    let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(dialog)?.[1] ?? ''

    await setState(key, 'pick')
    await jakub.post(removeEva, { _csrf: csrf })
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, GUEST, EVA.email])

    await setState(key, 'voting')
    await jakub.post(removeEva, { _csrf: csrf })
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, GUEST])
    assert.match(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      new RegExp(`Odebráno z pozvaných: ${EVA.name}\\.`),
    )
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
    testApp = await startTestApp('visitor')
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

async function setDeadline(key: string, deadline: string): Promise<void> {
  let opened = openDatabase(testApp.databaseFile)
  try {
    await opened.database.exec(sql`UPDATE meetings SET deadline = ${deadline} WHERE key = ${key}`)
  } finally {
    await opened.close()
  }
}

describe('The organiser’s results (14a, 14b, 14i, 13g)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('results')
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

  it('closes voting the day after the deadline, and an extension opens it again', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
    let eva = await signedIn(EVA)
    await vote(eva, key, ['yes', 'maybe'])
    let slots = await slotIdsOf(eva, key)
    await setDeadline(key, inDays(-1))

    let ballot: Record<string, string> = {
      _csrf: await eva.csrfToken(routes.meetings.show.href({ key })),
    }
    for (let id of slots) ballot[`slot-${id}`] = 'no'
    assert.equal((await eva.post(routes.meetings.vote.href({ key }), ballot)).status, 409)
    let evaPage = await textOf(eva.get(routes.meetings.show.href({ key })))
    assert.match(evaPage, /Hlasování skončilo/)
    assert.match(evaPage, /Hlas už nejde změnit\. Termín vybírá organizátor\./)
    assert.doesNotMatch(evaPage, /name="slot-/)
    let guest = await guestBrowser(key)
    assert.match(
      await textOf(guest.get(routes.meetings.show.href({ key }))),
      /Váš hlas: neodeslán[\s\S]*Hlasovat už nejde\. Termín vybírá organizátor\./,
    )

    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /Vyberte termín/)
    assert.match(page, /Prodloužit hlasování/)
    assert.match(page, /Bez hlasu: /)
    assert.doesNotMatch(page, />Připomenout</)
    assert.doesNotMatch(page, />Hlasovat</)

    let ask = routes.meetings.askExtend.href({ key })
    let dialog = await textOf(jakub.get(ask))
    assert.match(dialog, /O prodloužení se e-mail neposílá\./)
    assert.match(dialog, /Nejpozději [^<]*, den před nejbližším nadcházejícím termínem\./)

    let csrf = await jakub.csrfToken(routes.meetings.show.href({ key }))
    let extend = routes.meetings.extend.href({ key })
    let empty = await jakub.post(extend, { _csrf: csrf, deadline: '' })
    assert.equal(empty.status, 400)
    assert.match(await textOf(empty), /Zvolte poslední den hlasování\./)
    let late = await jakub.post(extend, { _csrf: csrf, deadline: inDays(7) })
    assert.equal(late.status, 400)
    assert.match(await textOf(late), /před nejbližším nadcházejícím termínem/)

    assert.equal((await jakub.post(extend, { _csrf: csrf, deadline: inDays(3) })).status, 303)
    page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /Hlasování je prodloužené do /)
    assert.match(page, /Hlasuje se/)
    assert.equal((await vote(eva, key, ['no', 'no'])).status, 303)

    await jakub.post(extend, { _csrf: csrf, deadline: inDays(4) })
    assert.match(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /Hlasování už běží do [^<]+\. Prodloužení se neuložilo\./,
    )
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

/** A sentence as the page writes it, with `tied`'s non-breaking spaces as plain ones. */
function plain(sentence: string): string {
  return sentence.replaceAll('\u00a0', ' ')
}

async function eventRowOf(key: string): Promise<Record<string, unknown> | undefined> {
  let opened = openDatabase(testApp.databaseFile)
  try {
    let result = await opened.database.exec(
      sql`SELECT * FROM calendar_events WHERE meeting_key = ${key} ORDER BY id DESC LIMIT 1`,
    )
    return result.rows?.[0]
  } finally {
    await opened.close()
  }
}

/** Runs one statement on the test app's database: a date moved into the past, a link removed. */
async function write(statement: ReturnType<typeof sql>): Promise<void> {
  let opened = openDatabase(testApp.databaseFile)
  try {
    await opened.database.exec(statement)
  } finally {
    await opened.close()
  }
}

/** Yesterday at 18:00 on the association's clock, as a slot or an event stores it. */
function yesterday(hour = '18:00'): string {
  return `${pragueDate(now()).subtract({ days: 1 })}T${hour}`
}

async function stateOf(key: string): Promise<string> {
  let opened = openDatabase(testApp.databaseFile)
  try {
    let result = await opened.database.exec(sql`SELECT state FROM meetings WHERE key = ${key}`)
    return String(result.rows?.[0]?.['state'])
  } finally {
    await opened.close()
  }
}

/** The Meet box of `14c`, checked. */
const meetChecked = new RegExp(`<input(?=[^>]*name="${MEET_FIELD}")(?=[^>]*checked)[^>]*>`)

/**
 * Sends `14c` for the date `slot` of the meeting, with Meet unless told otherwise, from the
 * dialog: the meeting's page would first finish a confirmation still pending.
 */
async function confirmDate(
  browser: Browser,
  key: string,
  slot: number,
  hasMeet = true,
  from = routes.meetings.askConfirm.href({ key, slot: String(slot) }),
): Promise<Response> {
  let csrf = await browser.csrfToken(from)
  return browser.post(routes.meetings.confirm.href({ key, slot: String(slot) }), {
    _csrf: csrf,
    ...(hasMeet ? { [MEET_FIELD]: 'on' } : {}),
  })
}

describe('Confirming a date into the association’s calendar (14c–14e)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('confirm')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('asks only the organiser, and only for a date the meeting proposes', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, GUEST] }))
    let [first] = await slotIdsOf(jakub, key)
    let ask = routes.meetings.askConfirm.href({ key, slot: String(first) })

    let dialog = await textOf(jakub.get(ask))
    assert.match(dialog, /Potvrdit [^<]+, 18:00–19:30\?/)
    /* The box follows the meeting, created without Meet. */
    assert.doesNotMatch(dialog, meetChecked)

    let eva = await signedIn(EVA)
    assert.equal((await eva.get(ask)).status, 403)
    let csrf = await eva.csrfToken(routes.meetings.show.href({ key }))
    let post = routes.meetings.confirm.href({ key, slot: String(first) })
    assert.equal((await eva.post(post, { _csrf: csrf, [MEET_FIELD]: 'on' })).status, 403)
    assert.equal(testApp.calendar.events.length, 0)

    let unknown = await jakub.get(routes.meetings.askConfirm.href({ key, slot: '999999' }))
    assert.equal(unknown.status, 303)
  })

  it('creates the event first and confirms the meeting after Google’s answer', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, GUEST] }))
    let [first, second] = await slotIdsOf(jakub, key)

    let response = await confirmDate(jakub, key, first!)
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), `/m/${key}`)
    assert.match(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      new RegExp(plain(CONFIRM_MESSAGES.confirmed).replaceAll('.', '\\.')),
    )
    assert.equal(await stateOf(key), 'confirmed')
    let [entry] = testApp.calendar.events
    assert.deepEqual(entry?.asked.attendees, [JAKUB.email, EVA.email, GUEST])
    assert.equal(entry?.asked.hasMeet, true)
    assert.equal(entry?.asked.guestsCanSeeOtherGuests, true)
    assert.match(entry?.asked.description ?? '', new RegExp(`/m/${key}$`))

    /* A second confirmation finds the meeting confirmed already. */
    let again = await confirmDate(jakub, key, second!, true, routes.meetings.show.href({ key }))
    assert.equal(again.status, 303)
    assert.match(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      new RegExp(plain(CONFIRM_MESSAGES.already).replaceAll('.', '\\.')),
    )
    assert.equal(testApp.calendar.events.length, 1)
  })

  it('changes nothing and says so when the calendar refuses or is unavailable (14k)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)

    testApp.calendar.setMode('refuses')
    let refused = await confirmDate(jakub, key, first!)
    assert.equal(refused.status, 400)
    let refusedPage = await textOf(refused)
    assert.match(refusedPage, /Událost nevznikla a žádná pozvánka neodešla\./)
    /* The dialog keeps the organiser's choice of Meet. */
    assert.match(refusedPage, meetChecked)

    testApp.calendar.setMode('unavailable')
    let unavailable = await confirmDate(jakub, key, first!, false)
    assert.equal(unavailable.status, 400)
    let page = await textOf(unavailable)
    assert.match(page, /Do kalendáře spolku teď nelze zapisovat\./)
    assert.doesNotMatch(page, meetChecked)

    assert.equal(testApp.calendar.events.length, 0)
    assert.equal(await eventRowOf(key), undefined)
    assert.equal(await stateOf(key), 'voting')
  })

  it('creates one event when the answer is lost, and finishes it when the meeting is opened', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first, second] = await slotIdsOf(jakub, key)

    testApp.calendar.setMode('loses')
    let lost = await confirmDate(jakub, key, first!)
    assert.equal(lost.status, 400)
    assert.match(await textOf(lost), /Zatím není jasné, jestli událost vznikla/)
    assert.equal(await stateOf(key), 'voting')

    /* A second tab while Google may still be answering calls nothing. */
    testApp.calendar.setMode('answers')
    let secondTab = await confirmDate(jakub, key, second!)
    assert.equal(secondTab.status, 409)
    assert.equal(testApp.calendar.events.length, 1)

    /* An invitee opening the meeting finishes it without a toast; the organiser gets one. */
    let eva = await signedIn(EVA)
    let evaPage = await textOf(eva.get(routes.meetings.show.href({ key })))
    assert.doesNotMatch(
      evaPage,
      new RegExp(plain(CONFIRM_MESSAGES.confirmed).replaceAll('.', '\\.')),
    )
    assert.equal(await stateOf(key), 'confirmed')
    assert.equal(testApp.calendar.events.length, 1)
    assert.equal((await eventRowOf(key))?.['status'], 'created')
  })

  it('follows an event moved or deleted in the calendar when the meeting is opened', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    let id = testApp.calendar.events[0]!.asked.id
    let startsAt = String((await eventRowOf(key))?.['starts_at'])

    testApp.calendar.move(id, { hours: 1 })
    await jakub.get(routes.meetings.show.href({ key }))
    let moved = await eventRowOf(key)
    assert.notEqual(moved?.['starts_at'], startsAt)
    assert.equal(moved?.['is_moved'], 1)

    testApp.calendar.remove(id)
    /* Somebody who only holds the key asks Google nothing and changes nothing. */
    await testApp.browser().get(routes.meetings.show.href({ key }))
    assert.equal(await stateOf(key), 'confirmed')
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.equal(await stateOf(key), 'pick')
    assert.match(page, /Vyberte termín/)
    assert.notEqual((await eventRowOf(key))?.['deleted_at'], null)
  })

  it('gives the organiser Vybrat under each date, and nobody else (14a)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    let ask = routes.meetings.askConfirm.href({ key, slot: String(first) })

    let own = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.ok(own.includes(`href="${ask}"`))
    assert.match(own, /aria-label="Vybrat [^"]+, 18:00–19:30"/)

    let eva = await signedIn(EVA)
    let evas = await textOf(eva.get(routes.meetings.show.href({ key })))
    assert.ok(!evas.includes(`href="${ask}"`))
  })

  it('shows a confirmed meeting its date, its event and its chosen column (14e)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, GUEST] }))
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    let show = routes.meetings.show.href({ key })

    let own = plain(await textOf(jakub.get(show)))
    assert.match(own, /, 18:00–19:30</)
    assert.ok(own.includes(plain(CONFIRMED_TEXT.openCalendar)))
    assert.ok(own.includes(plain(CONFIRMED_TEXT.openMeet)))
    assert.ok(own.includes(plain(CONFIRMED_TEXT.organiser)))
    assert.ok(own.includes(CHOSEN_LABELS.chosen))
    assert.ok(own.includes('3 pozvaní'))
    assert.doesNotMatch(own, /aria-label="Vybrat /)

    let guest = plain(await textOf((await guestBrowser(key)).get(show)))
    assert.match(guest, /Host · <strong>ondra\.cerny@external\.test<\/strong>/)
    assert.ok(guest.includes(plain(CONFIRMED_TEXT.guest)))
    assert.ok(!guest.includes(plain(CONFIRMED_TEXT.openCalendar)))
    assert.ok(!guest.includes(plain(CONFIRMED_TEXT.calendar)))

    testApp.calendar.move(testApp.calendar.events[0]!.asked.id, { hours: 1 })
    let moved = plain(await textOf(jakub.get(show)))
    assert.ok(moved.includes(plain(CONFIRMED_TEXT.moved)))
    assert.ok(moved.includes(CHOSEN_LABELS.moved))
    assert.match(moved, /, 19:00–20:30</)
  })

  it('tells the organiser and the invitees that the event was deleted (14b, 13g)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    testApp.calendar.remove(testApp.calendar.events[0]!.asked.id)
    let show = routes.meetings.show.href({ key })

    let own = plain(await textOf(jakub.get(show)))
    assert.ok(own.includes(plain(CONFIRMED_TEXT.deletedAgain)))
    assert.ok(own.includes(plain(CONFIRMED_TEXT.deleted)))

    let eva = await signedIn(EVA)
    let evas = plain(await textOf(eva.get(show)))
    assert.ok(evas.includes(plain(CONFIRMED_TEXT.void)))
    assert.ok(evas.includes(plain(CONFIRMED_TEXT.organiserPicks)))
    assert.ok(!evas.includes(plain(CONFIRMED_TEXT.deleted)))
  })

  it('says a date has begun, every date has, or the meeting no longer waits (14b, 14k)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first, second] = await slotIdsOf(jakub, key)
    await vote(jakub, key, ['yes', 'maybe'])
    await write(sql`UPDATE slots SET starts_at = ${yesterday()} WHERE id = ${first!}`)

    let page = plain(await textOf(jakub.get(routes.meetings.show.href({ key }))))
    assert.ok(page.includes(BEGUN_LABEL))
    assert.ok(page.includes(plain(CONFIRMED_TEXT.begunSkipped)))
    assert.ok(!page.includes(`/m/${key}/confirm/${first}"`))
    assert.ok(page.includes(`/m/${key}/confirm/${second}"`))

    let show = routes.meetings.show.href({ key })
    /* The dialog of a begun date is not drawn; a send from a page drawn before is refused. */
    let begun = await jakub.get(routes.meetings.askConfirm.href({ key, slot: String(first) }))
    assert.equal(begun.status, 303)
    assert.equal((await confirmDate(jakub, key, first!, true, show)).status, 303)
    assert.ok(plain(await textOf(jakub.get(show))).includes(plain(CONFIRM_MESSAGES.begun)))

    await write(sql`UPDATE slots SET starts_at = ${yesterday('20:00')} WHERE id = ${second!}`)
    await confirmDate(jakub, key, second!, true, show)
    assert.ok(plain(await textOf(jakub.get(show))).includes(plain(CONFIRM_MESSAGES.allBegun)))

    await setState(key, 'cancelled')
    await confirmDate(jakub, key, second!, true, show)
    assert.ok(plain(await textOf(jakub.get(show))).includes(plain(CONFIRM_MESSAGES.notOpen)))
  })

  it('asks the second tab to wait, as information, not an error (14k)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)
    let waiting = plain(await textOf(confirmDate(jakub, key, first!)))
    let callout = new RegExp(
      `data-tone="info"[^>]*>(?:(?!data-tone)[\\s\\S])*${plain(CONFIRM_MESSAGES.inFlight).slice(0, 30)}`,
    )
    assert.match(waiting, callout)
  })

  it('waits for the Meet link, and stops pointing a guest at the invitation once it is over (14e)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [GUEST] }))
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    let show = routes.meetings.show.href({ key })

    await write(sql`UPDATE calendar_events SET meet_link = NULL WHERE meeting_key = ${key}`)
    assert.ok(plain(await textOf(jakub.get(show))).includes(plain(CONFIRMED_TEXT.meetPending)))

    let guest = await guestBrowser(key)
    assert.ok(plain(await textOf(guest.get(show))).includes(plain(CONFIRMED_TEXT.guest)))
    await write(
      sql`UPDATE calendar_events SET starts_at = ${yesterday()}, ends_at = ${yesterday('19:30')}
        WHERE meeting_key = ${key}`,
    )
    assert.ok(!plain(await textOf(guest.get(show))).includes(plain(CONFIRMED_TEXT.guest)))
  })

  it('says no date is left once the deleted event’s meeting has none ahead (14b, 13g, 13h)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, GUEST] }))
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    testApp.calendar.remove(testApp.calendar.events[0]!.asked.id)
    let show = routes.meetings.show.href({ key })
    await jakub.get(show)
    /* The dates in 7 and 14 days are over, and stay a week apart. */
    await write(
      sql`UPDATE slots SET starts_at = strftime('%Y-%m-%dT%H:%M', starts_at, '-15 days')
        WHERE meeting_key = ${key}`,
    )

    let own = plain(await textOf(jakub.get(show)))
    assert.ok(own.includes(plain(CONFIRMED_TEXT.deleted)))
    assert.ok(!own.includes(plain(CONFIRMED_TEXT.deletedAgain)))

    let eva = await signedIn(EVA)
    assert.ok(plain(await textOf(eva.get(show))).includes(plain(CONFIRMED_TEXT.noDateLeft)))

    let guest = plain(await textOf((await guestBrowser(key)).get(show)))
    assert.match(guest, /Host · <strong>ondra\.cerny@external\.test<\/strong>/)
  })
})

/** What the form that posts to `action` would send untouched, read from the page. */
function drawnFields(html: string, action: string): Record<string, string[]> {
  let form = html.slice(html.indexOf(`action="${action}"`))
  form = form.slice(0, form.indexOf('</form>'))
  let fields: Record<string, string[]> = {}
  let attribute = (tag: string, name: string) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1]
  for (let [tag] of form.matchAll(/<input[^>]*>/g)) {
    let name = attribute(tag, 'name')
    let type = attribute(tag, 'type')
    if (name === undefined || / disabled[ />]/.test(tag)) continue
    if ((type === 'checkbox' || type === 'radio') && !/ checked[ />]/.test(tag)) continue
    ;(fields[name] ??= []).push(attribute(tag, 'value') ?? (type === 'checkbox' ? 'on' : ''))
  }
  for (let [, attributes = '', text = ''] of form.matchAll(/<textarea([^>]*)>([^<]*)</g)) {
    let name = / name="([^"]*)"/.exec(attributes)?.[1]
    if (name !== undefined) fields[name] = [text.replace(/^\n/, '')]
  }
  return fields
}

/** _Upravit schůzku_ as it is drawn now. */
async function openEdit(browser: Browser, key: string): Promise<Record<string, string[]>> {
  let html = await (await browser.get(routes.meetings.edit.href({ key }))).text()
  return drawnFields(html, routes.meetings.saveEdit.href({ key }))
}

/** Sends the edit form `drawn` with `changes` in it. */
function saveEdit(
  browser: Browser,
  key: string,
  drawn: Record<string, string[]>,
  changes: Record<string, string | string[]> = {},
): Promise<Response> {
  return browser.post(routes.meetings.saveEdit.href({ key }), { ...drawn, ...changes })
}

/** Sends _Pozvat další_ with `fields`. */
async function invite(
  browser: Browser,
  key: string,
  fields: Record<string, string | string[]>,
): Promise<Response> {
  let csrf = await browser.csrfToken(routes.home.href())
  return browser.post(routes.meetings.sendInvite.href({ key }), { _csrf: csrf, ...fields })
}

/** Fills the organiser's day with e-mails until `left` remain. */
async function leaveEmails(key: string, left: number): Promise<void> {
  let count = NOTICES_PER_DAY - left - testApp.notices.outbox.length
  await write(
    sql`WITH RECURSIVE counter(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM counter WHERE n < ${count})
      INSERT INTO notices (meeting_key, invitee_id, organiser_email, kind, status, created_at)
      SELECT ${key}, (SELECT MIN(id) FROM invitees WHERE meeting_key = ${key}), ${JAKUB.email},
        'invitation', 'sent', ${stamp(now())}
      FROM counter`,
  )
}

/** Whether `html` has `sentence`, its non-breaking spaces as plain ones. */
function assertSays(html: string, sentence: string): void {
  assert.ok(html.includes(plain(sentence)), `the page says: ${plain(sentence)}`)
}

describe('Editing a meeting while it votes (14f–14h, 14n)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('edit')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('opens to the organiser alone, and only while the meeting votes', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, GUEST] }))
    let edit = routes.meetings.edit.href({ key })
    let inviting = routes.meetings.invite.href({ key })
    let show = routes.meetings.show.href({ key })

    let page = await textOf(jakub.get(show))
    assert.ok(page.includes(`href="${edit}"`) && page.includes(`href="${inviting}"`))
    let eva = await signedIn(EVA)
    let evaPage = await textOf(eva.get(show))
    assert.ok(!evaPage.includes(edit) && !evaPage.includes(inviting))
    for (let browser of [eva, await guestBrowser(key), await signedIn(MARIE)]) {
      let csrf = await browser.csrfToken(show)
      for (let href of [edit, inviting]) {
        assert.equal((await browser.get(href)).status, 403)
        assert.equal((await browser.post(href, { _csrf: csrf, title: 'Jiná' })).status, 403)
      }
    }
    assert.equal((await testApp.browser().get(edit)).status, 303)

    await setState(key, 'pick')
    for (let href of [edit, inviting]) {
      assert.equal((await jakub.get(href)).headers.get('Location'), show)
    }
  })

  it('changes everything before the first vote and writes to nobody', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let sent = testApp.notices.outbox.length
    let drawn = await openEdit(jakub, key)
    assert.deepEqual(drawn['slot_time'], ['18:00', '18:00'])

    let saved = await saveEdit(jakub, key, drawn, {
      duration: '60',
      place: 'Kavárna',
      slot_day: [inDays(8), inDays(15)],
      slot_time: ['19:00', '17:00'],
      title: 'Porada redakce',
    })
    assert.equal(saved.headers.get('Location'), `/m/${key}`)
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assertSays(page, 'Schůzka je uložená.')
    assert.match(page, /<h1[^>]*>Porada redakce<\/h1>/)
    assert.match(page, /19:00–20:00/)
    assert.doesNotMatch(page, /E-mail o změně termínů odešel/)
    assert.equal(testApp.notices.outbox.length, sent)
  })

  it('tells who had voted what they had voted at a removed date, the organiser never', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
    await vote(jakub, key, ['yes', 'yes'])
    let eva = await signedIn(EVA)
    await vote(eva, key, ['no', 'maybe'])
    let guest = await guestBrowser(key)
    await guestVote(guest, key, ['yes', 'no'], 'Ondra Černý')
    let [first, second] = await slotIdsOf(eva, key)
    let sent = testApp.notices.outbox.length

    let html = await textOf(jakub.get(routes.meetings.edit.href({ key })))
    assert.match(html, /Hlasovalo 3 z 4\./)
    assert.match(html, /Po uložení se termín odebere\. Smažou se 3 hlasy\./)
    let drawn = await openEdit(jakub, key)
    assert.equal(drawn['duration'], undefined)

    /* A text alone sends nothing. */
    await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })
    assert.equal(testApp.notices.outbox.length, sent)

    await saveEdit(jakub, key, await openEdit(jakub, key), {
      /* A length forged past the lock changes nothing. */
      duration: '30',
      remove_slot: String(first),
      slot_day: inDays(20),
      slot_time: '17:00',
    })
    let changes = testApp.notices.outbox.slice(sent)
    assert.deepEqual(
      changes.map((notice) => [
        notice.kind,
        notice.to,
        notice.kind === 'dates-changed' ? notice.added : null,
        notice.kind === 'dates-changed' ? notice.removed : null,
      ]),
      [
        [EVA.email, 'no'],
        [GUEST, 'yes'],
      ].map(([to, value]) => [
        'dates-changed',
        to,
        [`${inDays(20)}T17:00`],
        [{ start: `${inDays(7)}T18:00`, vote: value }],
      ]),
    )
    /* The guest's e-mail opens the meeting; a member's is its address. */
    let guestChange = changes.find((notice) => notice.to === GUEST)
    assert.match(guestChange?.link ?? '', new RegExp(`/m/${key}/i/`))
    let again = testApp.browser()
    assert.equal((await again.get(new URL(guestChange!.link).pathname)).status, 303)
    assert.ok(changes[0]?.link.endsWith(`/m/${key}`))

    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assertSays(page, changesSentText(2))
    assert.match(page, /18:00–19:30/)
    assert.ok((await votesOf(key)).every((row) => row['starts_at'] === `${inDays(14)}T18:00`))

    /* A page left open with the removed date votes on what is left, never on what is gone. */
    let csrf = await eva.csrfToken(routes.meetings.show.href({ key }))
    let stale = await eva.post(routes.meetings.vote.href({ key }), {
      _csrf: csrf,
      [`slot-${first}`]: 'yes',
      [`slot-${second}`]: 'yes',
    })
    assert.equal(stale.status, 400)
    assertSays(await textOf(stale), MISSING_CHOICE_MESSAGE)

    /* Nor can it be confirmed. */
    let gone = await jakub.get(routes.meetings.askConfirm.href({ key, slot: String(first) }))
    assert.equal(gone.status, 303)
    assertSays(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      CONFIRM_MESSAGES.removed,
    )
  })

  it('says which proposed date has begun, before and after the first vote', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    await write(
      sql`UPDATE slots SET starts_at = ${yesterday()}
        WHERE id = (SELECT MIN(id) FROM slots WHERE meeting_key = ${key})`,
    )
    let edit = routes.meetings.edit.href({ key })
    /* The form as it is drawn, without the props its islands hydrate from. */
    let drawn = async () => {
      let html = await textOf(jakub.get(edit))
      let form = html.slice(html.indexOf(`action="${routes.meetings.saveEdit.href({ key })}"`))
      return form.slice(0, form.indexOf('</form>'))
    }
    assert.ok((await drawn()).includes(`>${plain(BEGUN_LABEL)}<`))
    /* A begun date stays through a save that does not touch it. */
    assert.equal((await saveEdit(jakub, key, await openEdit(jakub, key))).status, 303)
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    assert.ok((await drawn()).includes(`${plain(BEGUN_LABEL)} · 1 Můžu`))
  })

  it('draws the form again over the locks the first vote brought, and saves nothing', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    await vote(await signedIn(EVA), key, ['yes', 'no'])

    let answer = await saveEdit(jakub, key, drawn, {
      duration: '60',
      slot_time: ['19:00', '18:00'],
      title: 'Porada redakce',
    })
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    assertSays(html, locksChangedText('first-vote', { hasRemoved: false, hasRewritten: true }))
    let again = drawnFields(html, routes.meetings.saveEdit.href({ key }))
    assert.deepEqual(again['title'], ['Porada redakce'])
    assert.deepEqual([again['slot_day']?.[0], again['slot_time']?.[0]], [inDays(7), '19:00'])
    assert.equal(again['duration'], undefined)
    assert.equal((await votesOf(key)).length, 2)
    assert.doesNotMatch(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /Porada redakce/,
    )

    /* Sent again as it came back, it adds the new time beside the date somebody voted on. */
    assert.equal((await saveEdit(jakub, key, again)).status, 303)
    assert.equal((await slotIdsOf(jakub, key)).length, 3)
  })

  it('keeps the dates marked for removal when the votes were hidden meanwhile', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    let drawn = await openEdit(jakub, key)
    let hiding = { ...(await openEdit(jakub, key)), votes_visible: [] }
    assert.equal((await saveEdit(jakub, key, hiding)).status, 303)

    let [first] = await slotIdsOf(jakub, key)
    let answer = await saveEdit(jakub, key, drawn, { remove_slot: String(first) })
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    assertSays(html, locksChangedText('votes-hidden', { hasRemoved: true, hasRewritten: false }))
    let again = drawnFields(html, routes.meetings.saveEdit.href({ key }))
    assert.deepEqual(again['remove_slot'], [String(first)])
    assert.equal((await slotIdsOf(jakub, key)).length, 2)

    assert.equal((await saveEdit(jakub, key, again)).status, 303)
    assert.equal((await slotIdsOf(jakub, key)).length, 1)
  })

  it('gives the errors at their fields and keeps what was typed', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let answer = await saveEdit(jakub, key, await openEdit(jakub, key), {
      deadline: inDays(9),
      description: 'Uzávěrka zimního čísla.',
      title: '',
    })
    assert.equal(answer.status, 400)
    let html = await textOf(answer)
    assertSays(html, MESSAGES.titleMissing)
    assert.match(html, /Uzávěrka zimního čísla\./)
  })

  it('brings the form back when voting ended and can be extended (14g)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    await setDeadline(key, inDays(-1))
    let answer = await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    assertSays(html, VOTING_ENDED_MESSAGE)
    assert.deepEqual(drawnFields(html, routes.meetings.saveEdit.href({ key }))['title'], [
      'Porada redakce',
    ])
  })

  it('shows what was typed as text once the date is confirmed, or only says so (14n)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    await jakub.get(routes.meetings.show.href({ key }))

    let answer = await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    assertSays(html, CONFIRMED_MEANWHILE_MESSAGE)
    assert.match(html, /<dt>Název<\/dt><dd>Porada redakce<\/dd>/)
    assert.doesNotMatch(html, /Uložit schůzku/)

    let untouched = await saveEdit(jakub, key, drawn)
    assert.equal(untouched.status, 303)
    assertSays(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      ALREADY_CONFIRMED_MESSAGE,
    )
  })

  it('waits for a confirmation the calendar has not settled', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)
    testApp.calendar.setMode('unavailable')
    let sent = testApp.notices.outbox.length

    let answer = await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })
    assert.equal(answer.status, 409)
    assertSays(await textOf(answer), confirmingText(false))
    let inviting = await invite(jakub, key, { invitee: KAREL })
    assert.equal(inviting.status, 409)
    let html = await textOf(inviting)
    assertSays(html, invitingWaitsText(false))
    assert.match(html, /name="invitee" type="hidden" value="karel\.cerny@vednemesicnik\.test"/)
    assert.equal(testApp.notices.outbox.length, sent)
  })

  it('saves nothing once the calendar says the pending confirmation made its event', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)

    let answer = await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })
    assert.equal(answer.status, 409)
    assertSays(await textOf(answer), CONFIRMED_MEANWHILE_MESSAGE)
    assert.equal(await stateOf(key), 'confirmed')
    assert.doesNotMatch(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /Porada redakce/,
    )
  })

  it('says the date is confirmed, not to extend voting, when voting ended meanwhile', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)
    await setDeadline(key, inDays(-1))

    let answer = await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })
    assert.equal(answer.status, 409)
    assertSays(await textOf(answer), CONFIRMED_MEANWHILE_MESSAGE)
    assert.equal(await stateOf(key), 'confirmed')
  })

  it('saves, and forgets the pending confirmation, once its event is gone', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)
    testApp.calendar.remove(testApp.calendar.events[0]!.asked.id)

    assert.equal((await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })).status, 303)
    assert.equal(await stateOf(key), 'voting')
    assert.equal(await eventRowOf(key), undefined)
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /<h1[^>]*>Porada redakce<\/h1>/)
  })

  it('saves no date the day’s e-mails do not reach, and says how to save the rest', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    await leaveEmails(key, 0)
    let drawn = await openEdit(jakub, key)
    let added = { slot_day: inDays(20), slot_time: '17:00', title: 'Porada redakce' }
    let answer = await saveEdit(jakub, key, drawn, added)
    assert.equal(answer.status, 429)
    assertSays(
      await textOf(answer),
      changesCapText({
        hasAdded: true,
        hasRemoved: false,
        recipients: 1,
        remaining: 0,
        tomorrow: 'runs',
      }),
    )
    assert.equal((await slotIdsOf(jakub, key)).length, 2)
    assert.equal((await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })).status, 303)
  })

  it('gives the organiser once the addresses an e-mail may not have reached', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    let drawn = await openEdit(jakub, key)
    testApp.notices.setMode('fails')
    await saveEdit(jakub, key, drawn, { slot_day: inDays(20), slot_time: '17:00' })

    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assertSays(page, 'Schůzka je uložená.')
    assertSays(page, UNREACHED_TEXT['dates-changed'])
    let callout = page.slice(page.indexOf(plain(UNREACHED_TEXT['dates-changed'])))
    assert.ok(callout.slice(0, 2000).includes(EVA.email))
    assert.ok(!callout.slice(0, 2000).includes(KAREL))
    let reported = testApp.errors.map(({ error }) => String(error)).join(' ')
    assert.ok(!reported.includes(EVA.email))
    assert.ok(
      !(await textOf(jakub.get(routes.meetings.show.href({ key })))).includes(
        plain(UNREACHED_TEXT['dates-changed']),
      ),
    )
  })

  it('answers 403 to an invitee removed while their page was open', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [KAREL], open_link: 'on' }))
    let eva = await signedIn(EVA)
    await eva.get(await sharedPathOf(jakub, key))
    let show = routes.meetings.show.href({ key })
    let [first, second] = await slotIdsOf(eva, key)
    let csrf = await eva.csrfToken(show)
    let remove = /href="(\/m\/[^"]+\/invitees\/\d+\/remove)"/.exec(
      await textOf(jakub.get(show)),
    )?.[1]
    await jakub.post(remove!, { _csrf: await jakub.csrfToken(show) })

    let refused = await eva.post(routes.meetings.vote.href({ key }), {
      _csrf: csrf,
      [`slot-${first}`]: 'yes',
      [`slot-${second}`]: 'yes',
    })
    assert.equal(refused.status, 403)
    assert.deepEqual(await votesOf(key), [])
  })
})

describe('Inviting more people while it votes (14l, 14m)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('invite')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('invites a group and people, and only those the meeting does not have', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    testApp.directory.setMembers(WEB, [KAREL, 'lenka.mala@vednemesicnik.test', JAKUB.email])
    let sent = testApp.notices.outbox.length

    let html = await textOf(jakub.get(routes.meetings.invite.href({ key })))
    assert.match(html, /<h1[^>]*>Pozvat další<\/h1>/)
    assertSays(html, INVITE_TEXT.note)
    let answer = await invite(jakub, key, { group: WEB, invitee: [EVA.email, GUEST] })
    assert.equal(answer.headers.get('Location'), `/m/${key}`)

    let invitations = testApp.notices.outbox.slice(sent)
    assert.deepEqual(invitations.map((notice) => [notice.kind, notice.to]).sort(), [
      ['invitation', 'lenka.mala@vednemesicnik.test'],
      ['invitation', GUEST],
    ])
    assert.match(invitations.find((each) => each.to === GUEST)?.link ?? '', /\/i\//)
    assert.equal((await inviteeEmails(key)).length, 5)
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assertSays(page, sentMessage(2))
    assertSays(page, skippedText(3))

    /* Everybody is invited by now: nothing leaves, and nothing is wrong. */
    await invite(jakub, key, { group: WEB, invitee: [GUEST] })
    assert.equal(testApp.notices.outbox.length, sent + 2)
    assertSays(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      INVITE_TEXT.everybodyInvited,
    )
  })

  it('lets nobody who may no longer create meetings invite, and still lets them edit', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    testApp.membership.setMode('unknown-group')
    let later = await signedIn(JAKUB)
    let page = await textOf(later.get(routes.meetings.show.href({ key })))
    assert.match(page, /Upravit schůzku/)
    assert.doesNotMatch(page, /Pozvat další/)
    assert.equal((await later.get(routes.meetings.invite.href({ key }))).status, 403)
    assert.equal((await invite(later, key, { invitee: KAREL })).status, 403)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, EVA.email])

    let drawn = await openEdit(later, key)
    assert.equal((await saveEdit(later, key, drawn, { title: 'Porada redakce' })).status, 303)
  })

  it('refuses an empty selection, a wrong address and a group off the list, the rest kept', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let empty = await invite(jakub, key, {})
    assert.equal(empty.status, 400)
    assertSays(await textOf(empty), INVITE_TEXT.nobodyChosen)

    let wrong = await invite(jakub, key, { invitee: KAREL, invitees_typed: 'ondra' })
    assert.equal(wrong.status, 400)
    let html = await textOf(wrong)
    assertSays(html, MESSAGES.invalidAddress('ondra'))
    assert.match(html, /value="karel\.cerny@vednemesicnik\.test"/)

    let group = await invite(jakub, key, { group: 'sefredakce@vednemesicnik.test' })
    assert.equal(group.status, 400)
    assert.match(await textOf(group), /Tuto skupinu nelze pozvat\./)

    testApp.directory.setMode('unavailable')
    let down = await invite(jakub, key, { group: WEB })
    assert.equal(down.status, 400)
    assertSays(await textOf(down), INVITE_TEXT.groupUnavailable)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, EVA.email])
  })

  it('refuses groups without a member at the field, unless somebody else is chosen', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let sent = testApp.notices.outbox.length
    testApp.directory.setMembers(WEB, [])
    let one = await invite(jakub, key, { group: WEB })
    assert.equal(one.status, 400)
    let html = await textOf(one)
    assertSays(html, 'Vyberte člověka nebo jinou skupinu. Vybraná skupina je prázdná.')
    assert.match(html, /name="group" type="hidden" value="web@vednemesicnik\.test"/)

    testApp.directory.setMembers(RADA, [])
    let two = await invite(jakub, key, { group: [WEB, RADA] })
    assertSays(
      await textOf(two),
      'Vyberte člověka nebo jinou skupinu. Vybrané skupiny jsou prázdné.',
    )
    assert.equal(testApp.notices.outbox.length, sent)

    await invite(jakub, key, { group: WEB, invitee: EVA.email })
    assertSays(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      INVITE_TEXT.everybodyInvited,
    )
    await invite(jakub, key, { group: WEB, invitee: KAREL })
    assert.equal(testApp.notices.outbox.length, sent + 1)
  })

  it('keeps to sixty, a group never in part, and a full meeting has no form', async () => {
    let jakub = await organiser()
    testApp.directory.setMembers(WEB, members(56))
    let key = keyOf(await create(jakub, { group: WEB, invitee: [] }))
    testApp.directory.setMembers(RADA, [...members(56), ...['a', 'b', 'c', 'd'].map(addressOf)])
    let tooMany = await invite(jakub, key, { group: RADA })
    assert.equal(tooMany.status, 400)
    assertSays(await textOf(tooMany), tooManyText(57, true))
    assert.equal((await inviteeEmails(key)).length, 57)

    /* People alone are counted before the directory is asked about any of them. */
    let people = await invite(jakub, key, { invitee: ['a', 'b', 'c', 'd'].map(addressOf) })
    assertSays(await textOf(people), tooManyText(57, false))

    await invite(jakub, key, { invitee: ['a', 'b', 'c'].map(addressOf) })
    assert.equal((await inviteeEmails(key)).length, 60)
    await jakub.get(routes.meetings.show.href({ key }))
    let full = await textOf(jakub.get(routes.meetings.invite.href({ key })))
    assertSays(full, FULL_MESSAGE)
    assert.ok(!full.includes(`action="${routes.meetings.sendInvite.href({ key })}"`))
  })

  it('sends nothing past the day’s e-mails and says so in place of the form once none is left', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    await leaveEmails(key, 1)
    let capped = await invite(jakub, key, { invitee: [KAREL, GUEST] })
    assert.equal(capped.status, 429)
    assertSays(await textOf(capped), inviteCapText(2, 1, 'runs'))
    assert.equal((await inviteeEmails(key)).length, 2)

    assert.equal((await invite(jakub, key, { invitee: KAREL })).status, 303)
    await jakub.get(routes.meetings.show.href({ key }))
    let spent = await textOf(jakub.get(routes.meetings.invite.href({ key })))
    assertSays(spent, inviteSpentText('runs', false))
    assert.doesNotMatch(spent, /Žádná pozvánka neodešla/)
    let after = await invite(jakub, key, { invitee: GUEST })
    assert.equal(after.status, 429)
    assertSays(await textOf(after), inviteSpentText('runs', true))
  })

  it('keeps the selection while voting can be extended, and only says so once it cannot', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    await setDeadline(key, inDays(-1))
    let ended = await invite(jakub, key, { invitee: KAREL })
    assert.equal(ended.status, 409)
    let html = await textOf(ended)
    assertSays(html, INVITE_TEXT.votingEnded)
    assert.match(html, /value="karel\.cerny@vednemesicnik\.test"/)

    /* Every date has passed: nothing is left to extend voting to. */
    await write(sql`UPDATE slots SET starts_at = ${yesterday()} WHERE meeting_key = ${key} AND id = (
      SELECT MIN(id) FROM slots WHERE meeting_key = ${key})`)
    await write(sql`DELETE FROM slots WHERE meeting_key = ${key} AND starts_at <> ${yesterday()}`)
    assert.equal((await invite(jakub, key, { invitee: KAREL })).status, 303)
    assertSays(await textOf(jakub.get(routes.meetings.show.href({ key }))), INVITE_TEXT.votingOver)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, EVA.email])
  })

  it('invites nobody once voting ended and the pending confirmation made its event', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)
    await setDeadline(key, inDays(-1))

    assert.equal((await invite(jakub, key, { invitee: KAREL })).status, 303)
    assertSays(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      INVITE_TEXT.alreadyConfirmed,
    )
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, EVA.email])
  })

  it('invites all the same when no send is confirmed, and points to Připomenout', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    testApp.notices.setMode('fails')
    await invite(jakub, key, { invitee: [KAREL, GUEST] })
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assertSays(page, partlyInvitedMessage(0, 2))
    assertSays(page, REMIND_UNREACHED)
    assert.match(page, />Připomenout</)
    assert.equal((await inviteeEmails(key)).length, 4)
  })
})

/** Sends _Zrušit schůzku_ from its dialog, or from `from` when the dialog is drawn no more. */
async function cancelMeeting(
  browser: Browser,
  key: string,
  from = routes.meetings.askCancel.href({ key }),
): Promise<Response> {
  let csrf = await browser.csrfToken(from)
  return browser.post(routes.meetings.cancel.href({ key }), { _csrf: csrf })
}

/** The cancellation e-mails in the outbox, in the order they left. */
function cancellations() {
  return testApp.notices.outbox.filter((notice) => notice.kind === 'cancellation')
}

describe('the words of cancelling (14q, 14t)', () => {
  it('counts the recipients, and says those without a vote are among them', () => {
    assert.deepEqual(
      [
        cancelRecipientsText(0, 0),
        cancelRecipientsText(1, 0),
        cancelRecipientsText(1, 1),
        cancelRecipientsText(8, 0),
        cancelRecipientsText(8, 3),
        cancellationsSentText(1),
        cancellationsSentText(2),
      ].map(plain),
      [
        'Kromě vás není nikdo pozvaný. E-mail o zrušení proto neodejde.',
        'Aplikace pošle e-mail o zrušení 1 dalšímu pozvanému.',
        'Aplikace pošle e-mail o zrušení 1 dalšímu pozvanému bez hlasu.',
        'Aplikace pošle e-mail o zrušení 8 dalším pozvaným.',
        'Aplikace pošle e-mail o zrušení 8 dalším pozvaným, i těm, kteří nehlasovali.',
        'E-mail o zrušení odešel 1 člověku.',
        'E-mail o zrušení odešel 2 lidem.',
      ],
    )
  })
})

describe('Cancelling a meeting before its date is confirmed (14q–14v)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('cancel')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('asks the organiser alone, last in ⋯, and says who is told (14q)', async () => {
    let jakub = await organiser()
    let key = keyOf(
      await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST], open_link: 'on' }),
    )
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    let ask = routes.meetings.askCancel.href({ key })
    let show = routes.meetings.show.href({ key })
    let page = await textOf(jakub.get(show))
    assert.ok(page.lastIndexOf(`href="${ask}"`) > page.indexOf('Upravit schůzku'))

    let dialog = await textOf(jakub.get(ask))
    assertSays(dialog, CANCEL_TEXT.title)
    assertSays(dialog, cancelRecipientsText(3, 2))
    assertSays(dialog, cancelOpenLinkText(3))
    assertSays(dialog, CANCEL_TEXT.final)

    let eva = await signedIn(EVA)
    assert.ok(!(await textOf(eva.get(show))).includes(ask))
    assert.equal((await eva.get(ask)).status, 403)
    assert.equal((await cancelMeeting(eva, key, show)).status, 403)
    assert.equal(await stateOf(key), 'voting')

    /* After the deadline the open link holds no more, so the dialog does not speak of it. */
    await setDeadline(key, inDays(-1))
    assert.ok(!(await textOf(jakub.get(ask))).includes('Otevřený odkaz ukáže'))
  })

  it('tells every invitee but the organiser, with the dates to free (14t, 14u)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
    let [first] = await slotIdsOf(jakub, key)
    await vote(jakub, key, ['yes', 'yes'])
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    await write(sql`UPDATE slots SET starts_at = ${yesterday()} WHERE id = ${first!}`)

    let answer = await cancelMeeting(jakub, key)
    assert.equal(answer.status, 303)
    assert.equal(answer.headers.get('Location'), `/m/${key}`)
    let sent = cancellations()
    assert.deepEqual(sent.map((notice) => notice.to).sort(), [EVA.email, KAREL, GUEST].sort())
    for (let notice of sent) {
      assert.deepEqual(notice.dates, [{ end: `${inDays(14)}T19:30`, start: `${inDays(14)}T18:00` }])
      assert.equal(notice.organiser.email, JAKUB.email)
      assert.match(notice.idempotencyKey, new RegExp(`^${key}:cancellation:\\d+$`))
      assert.equal(notice.isGuest, notice.to === GUEST)
      assert.equal(/\/i\//.test(notice.link), notice.to === GUEST)
    }
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assertSays(page, CANCEL_TEXT.done)
    assertSays(page, cancellationsSentText(3))
  })

  it('shows everybody the meeting is not held, its dates and votes to read (14v)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    await cancelMeeting(jakub, key)
    let show = routes.meetings.show.href({ key })
    await jakub.get(show)

    for (let browser of [jakub, await signedIn(EVA), await guestBrowser(key)]) {
      let page = await textOf(browser.get(show))
      assertSays(page, CANCEL_TEXT.notHeld)
      assert.match(page, />Zrušeno</)
      assert.match(page, />Můžu</)
      assert.doesNotMatch(page, /Zrušený termín/)
      assert.doesNotMatch(page, /name="slot-|Bez hlasu: |>Připomenout<|>Vybrat<|Upravit schůzku/)
      assert.ok(!page.includes(routes.meetings.askCancel.href({ key })))
    }
    /* A guest's brand row names them. */
    assert.match(await textOf((await guestBrowser(key)).get(show)), /Host · /)
    let archive = await textOf(jakub.get(routes.archive.href()))
    assert.match(archive, new RegExp(`/m/${key}"`))
  })

  it('names the date of a meeting whose event was deleted in the calendar', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, GUEST] }))
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    testApp.calendar.remove(testApp.calendar.events[0]!.asked.id)
    let show = routes.meetings.show.href({ key })
    await jakub.get(show)
    assert.equal(await stateOf(key), 'pick')

    assert.equal((await cancelMeeting(jakub, key)).status, 303)
    let dates = [{ end: `${inDays(7)}T19:30`, start: `${inDays(7)}T18:00` }]
    assert.deepEqual(
      cancellations().map((notice) => notice.dates),
      [dates, dates],
    )
    let page = await textOf(jakub.get(show))
    assertSays(page, cancelledDateText(''))
    assert.match(page, new RegExp(CHOSEN_LABELS.moved))
    assert.doesNotMatch(page, /v kalendáři spolku/)
  })

  it('cancels once for two tabs, and the second only says so (14r)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    let csrf = await jakub.csrfToken(routes.meetings.askCancel.href({ key }))
    let post = () => jakub.post(routes.meetings.cancel.href({ key }), { _csrf: csrf })
    let answers = await Promise.all([post(), post()])
    assert.deepEqual(
      answers.map(({ status }) => status),
      [303, 303],
    )
    assert.equal(cancellations().length, 2)

    let show = routes.meetings.show.href({ key })
    await jakub.get(show)
    assert.equal((await post()).status, 303)
    let page = await textOf(jakub.get(show))
    assertSays(page, CANCEL_TEXT.already)
    assert.equal(cancellations().length, 2)
    assert.equal((await jakub.get(routes.meetings.askCancel.href({ key }))).status, 303)
  })

  it('waits for a confirmation the calendar has not settled (14r)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)
    testApp.calendar.setMode('unavailable')

    let answer = await cancelMeeting(jakub, key)
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    assertSays(html, cancellingWaitsText(false))
    assertSays(html, CANCEL_TEXT.title)
    assert.equal(await stateOf(key), 'voting')
    assert.equal(cancellations().length, 0)
  })

  it('cancels nothing once the calendar says the pending confirmation made its event', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    let csrf = await jakub.csrfToken(routes.meetings.askCancel.href({ key }))
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)

    let answer = await jakub.post(routes.meetings.cancel.href({ key }), { _csrf: csrf })
    assert.equal(answer.status, 303)
    assert.equal(await stateOf(key), 'confirmed')
    assert.equal(cancellations().length, 0)
    let show = routes.meetings.show.href({ key })
    assertSays(await textOf(jakub.get(show)), CANCEL_TEXT.confirmed)

    await write(
      sql`UPDATE calendar_events SET starts_at = ${yesterday()}, ends_at = ${yesterday('19:30')}
        WHERE meeting_key = ${key}`,
    )
    await cancelMeeting(jakub, key, show)
    assertSays(await textOf(jakub.get(show)), CANCEL_TEXT.over)
  })

  it('tells everybody even with no e-mail of the day left', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    await leaveEmails(key, 0)
    assert.equal((await cancelMeeting(jakub, key)).status, 303)
    assert.equal(cancellations().length, 2)
  })

  it('cancels all the same when no e-mail leaves, and gives the addresses once (14t)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    testApp.notices.setMode('fails')
    assert.equal((await cancelMeeting(jakub, key)).status, 303)
    assert.equal(await stateOf(key), 'cancelled')

    let show = routes.meetings.show.href({ key })
    let page = await textOf(jakub.get(show))
    assertSays(page, CANCEL_TEXT.done)
    assert.doesNotMatch(page, /E-mail o zrušení odešel/)
    let callout = page.slice(page.indexOf(plain(UNREACHED_TEXT.cancellation))).slice(0, 2000)
    assert.ok(callout.includes(EVA.email) && callout.includes(KAREL))
    assert.ok(!(await textOf(jakub.get(show))).includes(plain(UNREACHED_TEXT.cancellation)))
    let reported = testApp.errors.map(({ error }) => String(error)).join(' ')
    assert.ok(!reported.includes(EVA.email))
  })

  it('keeps what was typed in an edit, and says the meeting is cancelled (14n)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    await cancelMeeting(jakub, key)
    let sent = testApp.notices.outbox.length

    let answer = await saveEdit(jakub, key, drawn, {
      description: 'Rozpočet a tábor',
      slot_day: inDays(20),
      slot_time: '17:00',
    })
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    assertSays(html, ALREADY_CANCELLED_MESSAGE)
    assert.match(html, /Rozpočet a tábor/)
    assert.match(html, /17:00/)

    /* Nothing typed is worth keeping: the page says it alone. */
    let show = routes.meetings.show.href({ key })
    await jakub.get(show)
    assert.equal((await saveEdit(jakub, key, drawn, {})).status, 303)
    assertSays(await textOf(jakub.get(show)), ALREADY_CANCELLED_MESSAGE)
    assert.equal(testApp.notices.outbox.length, sent)
  })

  it('invites nobody to a cancelled meeting, and says why (14m)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    await cancelMeeting(jakub, key)
    let show = routes.meetings.show.href({ key })
    await jakub.get(show)
    let sent = testApp.notices.outbox.length

    assert.equal((await invite(jakub, key, { invitee: KAREL })).status, 303)
    assertSays(await textOf(jakub.get(show)), INVITE_TEXT.alreadyCancelled)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, EVA.email])
    assert.equal(testApp.notices.outbox.length, sent)
  })

  it('takes no vote, reminder, extension nor confirmation after the cancellation', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let eva = await signedIn(EVA)
    let show = routes.meetings.show.href({ key })
    let slots = await slotIdsOf(eva, key)
    let ballot: Record<string, string> = { _csrf: await eva.csrfToken(show) }
    for (let id of slots) ballot[`slot-${id}`] = 'yes'
    await cancelMeeting(jakub, key)
    let sent = testApp.notices.outbox.length

    let voted = await eva.post(routes.meetings.vote.href({ key }), ballot)
    assert.equal(voted.status, 409)
    assertSays(await textOf(voted), CANCEL_TEXT.notHeld)
    assert.deepEqual(await votesOf(key), [])

    let csrf = await jakub.csrfToken(show)
    await jakub.post(routes.meetings.remind.href({ key }), { _csrf: csrf })
    await jakub.post(routes.meetings.extend.href({ key }), { _csrf: csrf, deadline: inDays(3) })
    await confirmDate(jakub, key, slots[0]!, true, show)
    assertSays(await textOf(jakub.get(show)), CONFIRM_MESSAGES.notOpen)
    assert.equal(testApp.notices.outbox.length, sent)
    assert.equal(testApp.calendar.events.length, 0)
    assert.equal(await stateOf(key), 'cancelled')
  })

  it('opens the guest’s links for 14 days after the cancellation, then says why not', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [GUEST] }))
    let invitation = guestLinkPath(key)
    await cancelMeeting(jakub, key)
    let cancelledDaysAgo = (days: number) =>
      write(
        sql`UPDATE meetings SET cancelled_at = ${stamp(now().subtract({ hours: 24 * days }))}
          WHERE key = ${key}`,
      )

    for (let path of [invitation, guestLinkPath(key)]) {
      await cancelledDaysAgo(13)
      let guest = testApp.browser()
      assert.equal((await guest.get(path)).status, 303)
      assertSays(await textOf(guest.get(`/m/${key}`)), CANCEL_TEXT.notHeld)

      await cancelledDaysAgo(15)
      let ended = await testApp.browser().get(path)
      assert.equal(ended.status, 410)
      assert.match(await textOf(ended), /Schůzka Redakční rada · prosinec je zrušená\./)
    }
  })
})
