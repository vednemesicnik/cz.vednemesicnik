import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readPageChange } from '@vednemesicnik/server-kit/fixtures/page-change.ts'
import { readSectionHeadings } from '@vednemesicnik/server-kit/fixtures/section-headings.ts'
import {
  createTestBrowser,
  type TestBrowser,
} from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createFakeMailer } from '@vednemesicnik/server-kit/mail/fake-mailer.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import {
  createFakeMembership,
  type FakeMembershipMode,
} from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import type { Database } from 'remix/data-table'
import { after, describe, it } from 'remix/test'

import { type OpenDatabase, openDatabase } from '../../data/database.server.ts'
import {
  kindGroups,
  people,
  requestEvents,
  requests,
  settingsChanges,
} from '../../data/schema.generated.ts'
import { ACCOUNT_KIND, type RequestKind } from '../../domain/request-kinds.ts'
import type { Environment } from '../../environment.server.ts'
import { routes } from '../../routes.ts'
import { createZadosti, type Zadosti } from '../../zadosti.server.ts'

/*
 * The per-kind rule, end to end: a second kind that exists only here, decided by its own group,
 * beside the account. Whoever decides one kind must meet nothing of the other: no list, no panel
 * item, no request page, no action, no card for Portál, no answer to Schůzky.
 */

const ORIGIN = 'http://127.0.0.1:44210'
const PORTAL_SECRET = 'portal-secret-of-at-least-thirty-two-characters'
const STATUS_SECRET = 'schuzky-secret-of-at-least-32-chars'

const ACCOUNT_GROUP = 'ucty-spravci@vednemesicnik.test'
const TEST_GROUP = 'testeri@vednemesicnik.test'

/** A kind that only the suite has, decided by its group alone. */
const TEST_KIND: RequestKind = {
  formPath: '/form/test',
  id: 'test',
  isDecidedByAdministrator: false,
  portalCard: 'tests',
  queueLabel: 'Zkušební žádosti',
  queueObject: 'zkoušku',
  shareSentence: 'O zkoušku požádáte tady:',
}

function account(email: string, name: string): FakeAccount {
  return { email, hostedDomain: 'vednemesicnik.test', name }
}

/** The administrator, in neither group. */
const MARIE = account('marie.horakova@vednemesicnik.test', 'Marie Horáková')
/** In the account's group. */
const JANA = account('jana.novakova@vednemesicnik.test', 'Jana Nováková')
/** In the test kind's group. */
const TOMAS = account('tomas.dvorak@vednemesicnik.test', 'Tomáš Dvořák')
/** On the domain, in no group. */
const JAKUB = account('jakub.novak@vednemesicnik.test', 'Jakub Novák')

const ENVIRONMENT: Environment = {
  ADMIN_EMAIL: MARIE.email,
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  NODE_ENV: 'test',
  SOURCE_SECRET_PORTAL: PORTAL_SECRET,
  STATUS_SECRET_SCHUZKY: STATUS_SECRET,
}

const directories: string[] = []
const connections: OpenDatabase[] = []

type Setup = {
  app: Zadosti
  database: Database
  google: ReturnType<typeof createFakeGoogle>
}

/**
 * The app with both kinds, both groups set and one waiting request of each kind, the membership
 * script answering as `mode` says.
 */
async function start(mode: FakeMembershipMode = 'answers') {
  let directory = await mkdtemp(join(tmpdir(), 'zadosti-kinds-'))
  directories.push(directory)
  let path = join(directory, 'zadosti.sqlite')
  let google = createFakeGoogle(MARIE)
  let membership = createFakeMembership({
    [ACCOUNT_GROUP]: { members: [JANA.email], name: 'Správci účtů' },
    [TEST_GROUP]: { members: [TOMAS.email], name: 'Testeři' },
  })
  membership.setMode(mode)
  let app = await createZadosti(
    { ...ENVIRONMENT, DATABASE_PATH: path },
    {
      fakeGoogle: google,
      kinds: [ACCOUNT_KIND, TEST_KIND],
      mailer: createFakeMailer().send,
      membership: membership.check,
    },
  )
  let opened = openDatabase(path)
  connections.push(opened)
  let { database } = opened
  for (let [kind, group] of [
    ['account', ACCOUNT_GROUP],
    ['test', TEST_GROUP],
  ] as const) {
    await database.create(kindGroups, { group_email: group, id: newRowId(), kind })
  }
  let accountRequest = await waiting(
    database,
    'account',
    'Olga',
    'Účtová',
    'olga.uctova@external.test',
  )
  let testRequest = await waiting(
    database,
    'test',
    'Petra',
    'Zkušební',
    'petra.zkusebni@external.test',
  )
  return { accountRequest, app, database, google, testRequest }
}

/** A verified request of `kind` that waits; only an account request has a role. */
async function waiting(
  database: Database,
  kind: string,
  firstName: string,
  lastName: string,
  email: string,
): Promise<string> {
  let id = newRowId()
  await database.create(requests, {
    account_role: kind === 'account' ? 'member' : null,
    contact_email: email,
    created_at: '2026-12-15T09:14:00.000Z',
    first_name: firstName,
    id,
    kind,
    last_name: lastName,
    verified_at: '2026-12-15T09:14:00.000Z',
  })
  return id
}

function browserOf({ app, google }: Pick<Setup, 'app' | 'google'>): TestBrowser {
  return createTestBrowser({
    fetch: (request) => app.fetch(request),
    origin: ORIGIN,
    signIn: {
      google,
      page: routes.admin.signIn.href(),
      start: routes.admin.google.start.href(),
    },
  })
}

/** A browser signed in as `person`, which the sign-in has let in. */
async function signedIn(setup: Pick<Setup, 'app' | 'google'>, person: FakeAccount) {
  setup.google.answerAs(person)
  let browser = browserOf(setup)
  let response = await browser.signIn()
  assert.equal(response.headers.get('Location'), routes.admin.requests.index.href(), person.email)
  return browser
}

/** What the request's row and its history hold, to prove an action wrote nothing. */
async function rowOf(database: Database, id: string): Promise<string> {
  let request = await database.find(requests, id)
  let events = await database.findMany(requestEvents, { where: { request_id: id } })
  return JSON.stringify({ events, request })
}

/** Every page and action of one request, as `[method, path, fields]`. */
function everyPathOf(id: string): [string, string, Record<string, string>][] {
  let { donations, requests } = routes.admin
  return [
    ['GET', requests.show.href({ id }), {}],
    ['GET', requests.askCorrectName.href({ id }), {}],
    ['GET', requests.askMarkDone.href({ id }), {}],
    ['GET', requests.askDecline.href({ id }), {}],
    ['POST', requests.correctName.href({ id }), { firstName: 'Jiná', lastName: 'Jménová' }],
    ['POST', requests.markDone.href({ id }), {}],
    ['POST', requests.decline.href({ id }), { reason: 'Neznáme.' }],
    ['POST', requests.resendMail.href({ id }), {}],
    ['GET', donations.askSent.href({ id }), {}],
    ['GET', donations.askEnd.href({ id }), {}],
    ['POST', donations.markSent.href({ id }), {}],
    ['POST', donations.end.href({ id }), { reason: 'Nenašli jsme ho.' }],
  ]
}

/** Asks Portál's question for `email`, as Portál does, and answers its cards. */
async function portalCards(app: Zadosti, email: string) {
  let envelope = signEnvelope(
    PORTAL_SECRET,
    JSON.stringify({ email }),
    Math.floor(Date.now() / 1000),
  )
  let response = await app.fetch(
    new Request(new URL(routes.api.portal.waiting.href(), ORIGIN), {
      body: JSON.stringify(envelope),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    }),
  )
  assert.equal(response.status, 200)
  return ((await response.json()) as { cards: { count: number; href: string; kind: string }[] })
    .cards
}

/** _Změny Nastavení_ as text, since an address in it is divided by the elements that let it break. */
async function changesText(browser: TestBrowser): Promise<string> {
  let response = await browser.get(routes.admin.settings.changes.href())
  assert.equal(response.status, 200)
  return (await response.text()).replace(/<[^>]*>/g, '')
}

after(async () => {
  for (let connection of connections.splice(0)) await connection.close()
  for (let directory of directories) await rm(directory, { force: true, recursive: true })
})

describe('the queues by kind', () => {
  it('shows a member of the account group the account queue and nothing of another kind', async () => {
    let setup = await start()
    try {
      let browser = await signedIn(setup, JANA)
      let list = await (await browser.get(routes.admin.requests.index.href())).text()
      assert.match(list, /Olga Účtová/)
      assert.doesNotMatch(list, /Zkušební|Petra/)
      assert.doesNotMatch(list, /kind=test/)
      /* Settings are the administrator's alone. */
      assert.doesNotMatch(list, /href="\/settings"/)

      assert.equal((await browser.get('/requests?kind=test')).status, 404)
      assert.equal((await browser.get('/requests?kind=nothing')).status, 404)
      let token = await browser.csrfToken(routes.admin.requests.index.href())
      let before = await rowOf(setup.database, setup.testRequest)
      for (let [method, path, fields] of everyPathOf(setup.testRequest)) {
        let response =
          method === 'GET'
            ? await browser.get(path)
            : await browser.post(path, { _csrf: token, ...fields })
        assert.equal(response.status, 404, `${method} ${path}`)
        assert.doesNotMatch(await response.text(), /Petra|Zkušební/, `${method} ${path}`)
      }
      assert.equal(await rowOf(setup.database, setup.testRequest), before)

      assert.equal((await browser.get(routes.admin.settings.index.href())).status, 404)
      assert.equal((await browser.get(routes.admin.settings.changes.href())).status, 404)
      assert.equal(
        (await browser.get(routes.admin.settings.askGroup.href({ kind: 'account' }))).status,
        404,
      )
      let saved = await browser.post(routes.admin.settings.setGroup.href({ kind: 'account' }), {
        _csrf: token,
        group: 'jina-skupina@vednemesicnik.test',
      })
      assert.equal(saved.status, 404)
      assert.equal(await setup.database.count(settingsChanges), 0)
    } finally {
      await setup.app.close()
    }
  })

  it('lets a member of the account group decide an account request, recorded as theirs', async () => {
    let setup = await start()
    try {
      let browser = await signedIn(setup, JANA)
      let token = await browser.csrfToken(
        routes.admin.requests.show.href({ id: setup.accountRequest }),
      )
      let done = await browser.post(
        routes.admin.requests.markDone.href({ id: setup.accountRequest }),
        { _csrf: token },
      )
      assert.equal(done.status, 303)
      let decided = await setup.database.find(requests, setup.accountRequest)
      let jana = await setup.database.findOne(people, { where: { email: JANA.email } })
      assert.ok(jana !== null)
      assert.equal(decided?.decided_by, jana.id)
    } finally {
      await setup.app.close()
    }
  })

  it('shows a member of the test group the test queue first, and nothing of the accounts', async () => {
    let setup = await start()
    try {
      let browser = await signedIn(setup, TOMAS)
      let list = await (await browser.get(routes.admin.requests.index.href())).text()
      assert.match(list, /Zkušební žádosti/)
      assert.match(list, /Petra Zkušební/)
      assert.doesNotMatch(list, /Olga|Účtová|Žádosti o\u00a0účet/)
      assert.equal((await browser.get('/requests?kind=account')).status, 404)
      let token = await browser.csrfToken(routes.admin.requests.index.href())
      let before = await rowOf(setup.database, setup.accountRequest)
      for (let [method, path, fields] of everyPathOf(setup.accountRequest)) {
        let response =
          method === 'GET'
            ? await browser.get(path)
            : await browser.post(path, { _csrf: token, ...fields })
        assert.equal(response.status, 404, `${method} ${path}`)
      }
      assert.equal(await rowOf(setup.database, setup.accountRequest), before)
    } finally {
      await setup.app.close()
    }
  })

  it('gives the administrator the account queue and Settings, but no kind whose group they are not in', async () => {
    let setup = await start()
    try {
      let browser = await signedIn(setup, MARIE)
      let list = await (await browser.get(routes.admin.requests.index.href())).text()
      assert.match(list, /Olga Účtová/)
      assert.doesNotMatch(list, /kind=test|Zkušební/)
      assert.match(list, /href="\/settings"/)
      assert.equal((await browser.get('/requests?kind=test')).status, 404)
      assert.equal(
        (await browser.get(routes.admin.requests.show.href({ id: setup.testRequest }))).status,
        404,
      )
    } finally {
      await setup.app.close()
    }
  })

  it('lets nobody in who decides no kind, and tells whom the groups could not be asked to try again', async () => {
    let setup = await start()
    try {
      setup.google.answerAs(JAKUB)
      let refused = await browserOf(setup).signIn()
      assert.match(refused.headers.get('Location') ?? '', /error=not-admin/)
    } finally {
      await setup.app.close()
    }
    let unsure = await start('unavailable')
    try {
      unsure.google.answerAs(JANA)
      let refused = await browserOf(unsure).signIn()
      assert.match(refused.headers.get('Location') ?? '', /error=unavailable/)
      let page = await browserOf(unsure).get(refused.headers.get('Location') ?? '')
      assert.match(await page.text(), /Přístup se teď nepodařilo ověřit\./)
    } finally {
      await unsure.app.close()
    }
  })

  it('shows nothing of a kind whose group could not be asked, only the strip, and writes nothing', async () => {
    let setup = await start('unavailable')
    try {
      /* The administrator decides the accounts without asking; the test kind stays unknown. */
      let browser = await signedIn(setup, MARIE)
      let list = await (await browser.get(routes.admin.requests.index.href())).text()
      assert.match(list, /Olga Účtová/)
      assert.match(list, /V\u00a0panelu mohou chybět některé druhy žádostí/)
      assert.match(list, /href="\/requests\?retry=1"/)

      let queue = await browser.get('/requests?kind=test')
      let queueText = await queue.text()
      assert.equal(queue.status, 200)
      assert.match(queueText, /V\u00a0panelu mohou chybět některé druhy žádostí/)
      assert.doesNotMatch(queueText, /Petra|Zkušební<\/span>/)

      let token = await browser.csrfToken(routes.admin.requests.index.href())
      let before = await rowOf(setup.database, setup.testRequest)
      for (let [method, path, fields] of everyPathOf(setup.testRequest)) {
        let response =
          method === 'GET'
            ? await browser.get(path)
            : await browser.post(path, { _csrf: token, ...fields })
        let text = await response.text()
        assert.equal(response.status, 200, `${method} ${path}`)
        assert.match(text, /Žádost teď nejde ukázat/, `${method} ${path}`)
        /* An action answers with the request's page too, so _Zkusit znovu_ asks again there. */
        assert.ok(
          text.includes(
            `href="${routes.admin.requests.show.href({ id: setup.testRequest })}?retry=1"`,
          ),
          `${method} ${path}`,
        )
        assert.equal(
          readPageChange(text).failure?.pageHref,
          routes.admin.requests.show.href({ id: setup.testRequest }),
          `${method} ${path}`,
        )
        assert.doesNotMatch(text, /Petra|petra\.zkusebni/, `${method} ${path}`)
      }
      assert.equal(await rowOf(setup.database, setup.testRequest), before)
    } finally {
      await setup.app.close()
    }
  })

  it('signs out at the next request whoever no longer decides any kind', async () => {
    let setup = await start()
    try {
      let jana = await signedIn(setup, JANA)
      assert.equal((await jana.get(routes.admin.requests.index.href())).status, 200)
      await setup.database.deleteMany(kindGroups, { where: { kind: 'account' } })
      assert.equal((await jana.get(routes.admin.requests.index.href())).status, 303)
    } finally {
      await setup.app.close()
    }
  })
})

describe('the groups in Settings', () => {
  it('sets, refuses and takes away a kind’s group, and writes every change', async () => {
    let setup = await start()
    try {
      await setup.database.deleteMany(kindGroups, { where: { kind: 'account' } })
      await setup.database.deleteMany(kindGroups, { where: { kind: 'test' } })
      let browser = await signedIn(setup, MARIE)
      let settings = await (await browser.get(routes.admin.settings.index.href())).text()
      assert.match(settings, /bez skupiny/)
      assert.match(
        settings,
        />Upravit<span class="vdm-sr-only"> výběr skupiny pro žádosti o\u00a0účet<\/span>/,
      )
      assert.doesNotMatch(settings, /Změny Nastavení/)
      assert.match(await changesText(browser), /Zatím tu nejsou žádné záznamy\./)
      let token = await browser.csrfToken(routes.admin.settings.index.href())
      let save = (kind: string, group: string) =>
        browser.post(routes.admin.settings.setGroup.href({ kind }), { _csrf: token, group })

      let dialog = await browser.get(routes.admin.settings.askGroup.href({ kind: 'account' }))
      assert.match(await dialog.text(), /Skupina pro žádosti o\u00a0účet/)

      let offDomain = await save('account', 'skupina@external.test')
      assert.match(await offDomain.text(), /Použijte adresu na doméně spolku\./)
      let unknown = await save('account', 'neznama@vednemesicnik.test')
      assert.match(
        await unknown.text(),
        /Na adrese neznama@vednemesicnik\.test není žádná skupina\./,
      )
      let missing = await save('test', '')
      assert.match(await missing.text(), /Zadejte adresu skupiny\./)
      assert.equal(await setup.database.count(settingsChanges), 0)

      assert.equal((await save('account', ` ${ACCOUNT_GROUP.toUpperCase()} `)).status, 303)
      let saved = await (await browser.get(routes.admin.settings.index.href())).text()
      assert.match(saved, /Skupina je uložená\./)
      assert.match(saved, /Rozhodovat může i\u00a0správce\./)
      assert.match(saved, /href="\/settings\/changes"/)
      assert.match(
        await changesText(browser),
        /Nastavena skupina pro žádosti o\u00a0účet: ucty-spravci@vednemesicnik\.test · Marie Horáková/,
      )

      assert.deepEqual(readSectionHeadings(saved), [
        'Kdo rozhoduje o\u00a0žádostech',
        'Správce',
        'Upozornění na žádosti',
        'Účty aplikace Žádosti',
        'Změny Nastavení',
      ])

      /* The same group again writes nothing and reports nothing. */
      assert.equal((await save('account', ACCOUNT_GROUP)).status, 303)
      assert.equal(await setup.database.count(settingsChanges), 1)
      assert.doesNotMatch(
        await (await browser.get(routes.admin.settings.index.href())).text(),
        /Skupina je uložená\./,
      )

      /* Jana is in the group now, and decides the accounts. */
      await signedIn(setup, JANA)

      assert.equal((await save('account', '')).status, 303)
      let cleared = await (await browser.get(routes.admin.settings.index.href())).text()
      assert.match(cleared, /Skupina je odebraná\./)
      /* Somebody else of her name signed in: from now on the name alone does not tell who it was. */
      await setup.database.create(people, {
        email: 'marie.horakova.ml@vednemesicnik.test',
        display_name: MARIE.name,
        first_seen_at: '2026-12-01T08:00:00.000Z',
        id: newRowId(),
      })
      assert.match(
        await changesText(browser),
        /Odebrána skupina pro žádosti o\u00a0účet: ucty-spravci@vednemesicnik\.test · Marie Horáková, marie\.horakova@vednemesicnik\.test/,
      )
      let marie = await setup.database.findOne(people, { where: { email: MARIE.email } })
      assert.ok(marie !== null)
      let changes = await setup.database.findMany(settingsChanges)
      assert.deepEqual(
        changes.map((change) => change.person_id),
        [marie.id, marie.id],
      )
      assert.equal((await save('nothing', ACCOUNT_GROUP)).status, 404)
    } finally {
      await setup.app.close()
    }
  })

  it('notes a group the membership service does not know under its kind', async () => {
    let setup = await start()
    try {
      await setup.database.updateMany(
        kindGroups,
        { group_email: 'zapomenuta@vednemesicnik.test' },
        { where: { kind: 'test' } },
      )
      let browser = await signedIn(setup, MARIE)
      let settings = await (await browser.get(routes.admin.settings.index.href())).text()
      assert.match(settings, /Na adrese zapomenuta@vednemesicnik\.test není žádná skupina\./)
      assert.match(settings, /Žádosti o\u00a0zkoušku teď nikdo nevidí\./)
    } finally {
      await setup.app.close()
    }
  })
})

describe('the APIs by kind', () => {
  it('gives Portál a card for each kind the address decides, and none of another', async () => {
    let setup = await start()
    try {
      assert.deepEqual(
        (await portalCards(setup.app, JANA.email)).map((card) => [card.kind, card.count]),
        [['requests', 1]],
      )
      assert.deepEqual(
        (await portalCards(setup.app, TOMAS.email)).map((card) => [card.kind, card.count]),
        [['tests', 1]],
      )
      assert.deepEqual(
        (await portalCards(setup.app, MARIE.email)).map((card) => [card.kind, card.count]),
        [['requests', 1]],
      )
      assert.deepEqual(await portalCards(setup.app, JAKUB.email), [])
    } finally {
      await setup.app.close()
    }
  })

  it('gives Portál no card for a kind whose group could not be asked', async () => {
    let setup = await start('unavailable')
    try {
      assert.deepEqual(await portalCards(setup.app, TOMAS.email), [])
    } finally {
      await setup.app.close()
    }
  })

  it('tells Schůzky only of a waiting account request, never of another kind', async () => {
    let setup = await start()
    try {
      let ask = async (email: string) => {
        let envelope = signEnvelope(
          STATUS_SECRET,
          JSON.stringify({ email }),
          Math.floor(Date.now() / 1000),
        )
        let response = await setup.app.fetch(
          new Request(new URL(routes.api.requestStatus.href(), ORIGIN), {
            body: JSON.stringify(envelope),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        return ((await response.json()) as { pending: boolean }).pending
      }
      assert.equal(await ask('olga.uctova@external.test'), true)
      assert.equal(await ask('petra.zkusebni@external.test'), false)
    } finally {
      await setup.app.close()
    }
  })
})
