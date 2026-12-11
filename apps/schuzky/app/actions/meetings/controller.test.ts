import * as assert from 'remix/assert'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { openDatabase } from '../../data/database.server.ts'
import { hashToken } from '../../data/meetings.server.ts'
import { now, pragueDate } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { EVA, JAKUB, MARIE, startTestApp, type TestApp } from '../../test-app.server.ts'

import { MISSING_CHOICE_MESSAGE } from '../../domain/votes.ts'
import {
  changedMessage,
  noticeCapMessage,
  partlySentMessage,
  sentMessage,
  votedMessage,
} from './controller.tsx'
import { durationText } from './meeting-page.tsx'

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

/** Days from today in Prague, as a date field sends them. */
function inDays(days: number): string {
  return pragueDate(now()).add({ days }).toString()
}

/** The page's text with `tied`'s non-breaking spaces as plain ones, for matching sentences. */
async function textOf(response: Response | Promise<Response>): Promise<string> {
  return (await (await response).text()).replaceAll(' ', ' ')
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
    let outbox = testApp.notices.outbox
    assert.equal(outbox.length, 8)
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
    assert.match(page, /Organizuje Jakub Novák/)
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
    assert.match(await textOf(response), /Pozvěte kromě sebe aspoň jednoho člověka nebo skupinu\./)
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
    assert.match(page, /Schůzka je založená\. Žádnou pozvánku se nepodařilo odeslat\./)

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

/** The meeting's dates as the vote names them, in the page's order. */
async function slotIdsOf(browser: Browser, key: string): Promise<number[]> {
  let html = await (await browser.get(routes.meetings.show.href({ key }))).text()
  return [...new Set([...html.matchAll(/name="slot-(\d+)"/g)].map((match) => Number(match[1])))]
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
      partlySentMessage(6, 2),
      '2 pozvánky se nepodařilo odeslat. Pozvánky odešly 6 lidem.',
    )
    assert.equal(
      partlySentMessage(1, 1),
      '1 pozvánku se nepodařilo odeslat. Pozvánka odešla jednomu člověku.',
    )
    assert.equal(
      partlySentMessage(0, 3),
      'Schůzka je založená. Žádnou pozvánku se nepodařilo odeslat.',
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
