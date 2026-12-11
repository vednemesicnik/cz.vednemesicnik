import * as assert from 'remix/assert'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { openDatabase } from '../data/database.server.ts'
import { ARCHIVE_PAGE_SIZE, createMeetingStore } from '../data/meetings.server.ts'
import { now, pragueDate } from '../domain/time.ts'
import { routes } from '../routes.ts'
import { EVA, JAKUB, MARIE, startTestApp, type TestApp } from '../test-app.server.ts'

let testApp: TestApp

type Browser = ReturnType<TestApp['browser']>

const GUEST = 'ondra.cerny@external.test'

function inDays(days: number): string {
  return pragueDate(now()).add({ days }).toString()
}

/** The page's text with `tied`'s non-breaking spaces as plain ones. */
async function textOf(response: Response | Promise<Response>): Promise<string> {
  return (await (await response).text()).replaceAll(' ', ' ')
}

async function signedIn(account = EVA): Promise<Browser> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return browser
}

/** Jakub, a member of Výbor spolku, which Marie lists as an organiser group first. */
async function organiser(): Promise<Browser> {
  let marie = await signedIn(MARIE)
  let token = await marie.csrfToken(routes.settings.index.href())
  await marie.post(routes.settings.addAccess.href(), {
    _csrf: token,
    email: 'vybor@vednemesicnik.test',
    kind: 'group',
  })
  return signedIn(JAKUB)
}

/** _Nová schůzka_ from Jakub, inviting Eva and a guest. */
async function create(browser: Browser, title: string): Promise<string> {
  let html = await (await browser.get(routes.meetings.new.href())).text()
  let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
  let submission = /name="submission" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
  let response = await browser.post(routes.meetings.create.href(), {
    _csrf: csrf,
    deadline: inDays(5),
    duration: '90',
    invitee: [EVA.email, GUEST],
    slot_day: [inDays(7), inDays(14)],
    slot_time: ['18:00', '18:00'],
    submission,
    title,
    votes_visible: 'on',
  })
  return /^\/m\/([A-Za-z0-9_-]+)$/.exec(response.headers.get('Location') ?? '')?.[1] ?? ''
}

async function setState(key: string, state: string): Promise<void> {
  let opened = openDatabase(testApp.databaseFile)
  try {
    await opened.database.exec(sql`UPDATE meetings SET state = ${state} WHERE key = ${key}`)
  } finally {
    await opened.close()
  }
}

async function vote(browser: Browser, key: string): Promise<void> {
  let show = routes.meetings.show.href({ key })
  let html = await (await browser.get(show)).text()
  let ids = [...new Set([...html.matchAll(/name="slot-(\d+)"/g)].map((match) => match[1]))]
  let fields: Record<string, string> = { _csrf: await browser.csrfToken(show) }
  for (let id of ids) fields[`slot-${id}`] = 'yes'
  await browser.post(routes.meetings.vote.href({ key }), fields)
}

describe('the overview (11a–11c)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('overview')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('shows an organiser the empty state with the way to Nová schůzka, and somebody else without it (11b)', async () => {
    let jakub = await organiser()
    let own = await textOf(jakub.get(routes.home.href()))
    assert.match(own, /Žádné aktuální schůzky/)
    assert.match(own, /Vlastní schůzku založíte tlačítkem Nová schůzka\./)

    let eva = await textOf((await signedIn(EVA)).get(routes.home.href()))
    assert.match(eva, /Žádné aktuální schůzky/)
    assert.doesNotMatch(eva, /Vlastní schůzku založíte/)
    assert.doesNotMatch(eva, /href="\/new"/)
  })

  it('lists each meeting with the tag it has for the one who looks, and counts what waits in the panel', async () => {
    let jakub = await organiser()
    let key = await create(jakub, 'Redakční rada · prosinec')
    let eva = await signedIn(EVA)

    let own = await textOf(jakub.get(routes.home.href()))
    assert.match(own, /Hledá se termín <span[^>]*>1<\/span>/)
    assert.match(own, /Organizujete vy · 2 termíny · hlasovalo 0 z 3 · do /)
    assert.match(own, />Hlasuje se</)
    assert.match(own, new RegExp(`href="/m/${key}"`))

    let invited = await textOf(eva.get(routes.home.href()))
    assert.match(invited, /Čeká na vás <span[^>]*>1<\/span>/)
    assert.match(invited, />Čeká na váš hlas</)
    assert.match(invited, /Jakub Novák · 2 termíny · hlasujte do /)
    assert.match(invited, /data-count="1"/)

    await vote(eva, key)
    let voted = await textOf(eva.get(routes.home.href()))
    assert.match(voted, /Hledá se termín/)
    assert.match(voted, /hlasovalo 1 z 3 · váš hlas je odeslaný/)
    assert.doesNotMatch(voted, /Čeká na vás/)
    assert.match(voted, /data-count="0"/)
  })

  it('keeps the count in the panel when a refused vote draws its page again', async () => {
    let jakub = await organiser()
    let key = await create(jakub, 'Redakční rada · prosinec')
    let eva = await signedIn(EVA)
    let show = routes.meetings.show.href({ key })

    let refused = await eva.post(routes.meetings.vote.href({ key }), {
      _csrf: await eva.csrfToken(show),
    })
    assert.equal(refused.status, 400)
    assert.match(await refused.text(), /data-count="1"/)
  })

  it('shows nobody a meeting that does not invite them, nor a guest’s address', async () => {
    let jakub = await organiser()
    await create(jakub, 'Redakční rada · prosinec')

    let marie = await textOf((await signedIn(MARIE)).get(routes.home.href()))
    assert.doesNotMatch(marie, /Redakční rada · prosinec/)
    assert.match(marie, /Žádné aktuální schůzky/)

    for (let page of [await textOf(jakub.get(routes.home.href())), marie]) {
      assert.doesNotMatch(page, /external\.test/)
    }
  })

  it('keeps past and cancelled meetings in the archive alone (11d)', async () => {
    let jakub = await organiser()
    let past = await create(jakub, 'Schůze výboru · listopad')
    let cancelled = await create(jakub, 'Výlet redakce')
    let current = await create(jakub, 'Redakční rada · prosinec')
    await setState(past, 'past')
    await setState(cancelled, 'cancelled')

    let eva = await signedIn(EVA)
    let overview = await textOf(eva.get(routes.home.href()))
    assert.match(overview, /Redakční rada · prosinec/)
    assert.doesNotMatch(overview, /Schůze výboru · listopad|Výlet redakce/)

    let archive = await textOf(eva.get(routes.archive.href()))
    assert.match(archive, /<h1[^>]*>Proběhlé a zrušené<\/h1>/)
    assert.match(archive, /<title>Proběhlé a zrušené · Schůzky<\/title>/)
    assert.match(archive, /Schůze výboru · listopad/)
    assert.match(archive, /Výlet redakce/)
    assert.match(archive, /2 navržené termíny · Jakub Novák/)
    assert.match(archive, />Proběhlo</)
    assert.match(archive, />Zrušeno</)
    assert.doesNotMatch(archive, new RegExp(`/m/${current}`))
    assert.doesNotMatch(archive, /Stránkování/)
  })

  it('shows the empty archive (11e)', async () => {
    let archive = await textOf((await signedIn(EVA)).get(routes.archive.href()))
    assert.match(archive, /Žádné proběhlé ani zrušené schůzky/)
    assert.match(archive, /Zůstane tu 12 měsíců\./)
  })

  it('pages the archive by twenty and answers 404 past the last page', async () => {
    let opened = openDatabase(testApp.databaseFile)
    try {
      let meetings = createMeetingStore(opened.database)
      let at = Temporal.Instant.from('2026-10-01T10:00:00Z')
      for (let index = 1; index <= ARCHIVE_PAGE_SIZE + 1; index += 1) {
        let result = await meetings.create({
          areVotesVisible: true,
          at: at.add({ hours: 24 * index }),
          deadline: Temporal.PlainDate.from('2026-10-31'),
          description: '',
          durationMinutes: 60,
          hasMeet: false,
          hasOpenLink: false,
          invitees: [
            { email: JAKUB.email, kind: 'domain', name: 'Jakub Novák', viaGroup: null },
            { email: EVA.email, kind: 'domain', name: 'Eva Malá', viaGroup: null },
          ],
          organiser: JAKUB.email,
          place: '',
          slots: [Temporal.PlainDateTime.from({ day: index, hour: 18, month: 11, year: 2026 })],
          submissionKey: `archive-${index}-abcdefgh`,
          title: `Schůzka ${index}`,
        })
        if (result.status === 'created') {
          await opened.database.exec(
            sql`UPDATE meetings SET state = 'past' WHERE key = ${result.key}`,
          )
        }
      }
    } finally {
      await opened.close()
    }

    let eva = await signedIn(EVA)
    let first = await textOf(eva.get(routes.archive.href()))
    assert.equal([...first.matchAll(/>Schůzka \d+</g)].length, ARCHIVE_PAGE_SIZE)
    assert.match(first, /<nav aria-label="Stránkování"/)
    assert.match(first, /href="\/past\?page=2"/)

    let second = await textOf(eva.get(`${routes.archive.href()}?page=2`))
    assert.deepEqual(
      [...second.matchAll(/>(Schůzka \d+)</g)].map((match) => match[1]),
      ['Schůzka 1'],
    )

    for (let page of ['3', '0', 'x', '01']) {
      let response = await eva.get(`${routes.archive.href()}?page=${page}`)
      assert.equal(response.status, 404, page)
    }
  })
})
