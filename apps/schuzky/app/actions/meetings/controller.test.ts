import * as assert from 'remix/assert'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { openDatabase } from '../../data/database.server.ts'
import { hashToken } from '../../data/meetings.server.ts'
import { now, pragueDate } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { EVA, JAKUB, MARIE, startTestApp, type TestApp } from '../../test-app.server.ts'

let testApp: TestApp

type Browser = ReturnType<TestApp['browser']>

const RADA = 'redakcni-rada@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'
const KAREL = 'karel.cerny@vednemesicnik.test'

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
    assert.match(html, /Pozvánky odejdou e-mailem hned po založení\./)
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
      /Odeberte skupinu sefredakce@vednemesicnik\.test z pozvaných\. Pozvat ji teď nejde\./,
    )
    assert.equal(testApp.notices.outbox.length, 0)
  })

  it('saves nothing while the directory cannot expand a group, and says so over the field', async () => {
    let jakub = await organiser()
    testApp.directory.setMode('unavailable')
    let response = await create(jakub)
    assert.equal(response.status, 400)
    let html = await textOf(response)
    assert.match(html, /Adresář spolku teď není dostupný, a tak skupinu nejde rozbalit\./)
    assert.match(html, /Zadejte e-mailovou adresu ručně\. Adresář spolku teď není dostupný\./)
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
    assert.match(page, /Schůzka je založená, ale 2 pozvánky se odeslat nepodařilo\./)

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
    assert.match(await textOf(shown), /Hlasovat můžete do /)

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
