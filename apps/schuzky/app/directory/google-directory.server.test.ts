import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it, type TestContext } from 'remix/test'

import { createFakeWorkspace, googleError } from './fake-workspace.server.ts'
import { createGoogleDirectory } from './google-directory.server.ts'

const DOMAIN = 'vednemesicnik.test'
const EVA = { email: `eva.kralova@${DOMAIN}`, name: 'Eva Králová' }
const JAKUB = { email: `jakub.novak@${DOMAIN}`, name: 'Jakub Novák' }
const PEOPLE = [
  EVA,
  JAKUB,
  { email: `schuzky.app@${DOMAIN}`, name: 'Schůzky' },
  { aliases: [`tom@${DOMAIN}`], email: `Tomas.Benes@${DOMAIN}`, name: 'Tomáš Beneš' },
  { email: `recepce@${DOMAIN}` },
]
const RADA = `rada@${DOMAIN}`

type Workspace = Parameters<typeof createFakeWorkspace>[0]

function start(workspace: Workspace) {
  let google = createFakeWorkspace({ people: PEOPLE, ...workspace })
  let at = Temporal.Instant.from('2026-12-14T10:00:00Z')
  let reported: string[] = []
  let directory = createGoogleDirectory({
    account: google.account,
    domain: DOMAIN,
    now: () => at,
    reportError: (error) => reported.push(error instanceof Error ? error.message : ''),
  })
  return {
    directory,
    google,
    later(duration: Temporal.DurationLike) {
      at = at.add(duration)
    },
    reported,
  }
}

/** What the adapter logs, kept off the suite's output. */
function errorLines(testContext: TestContext): string[] {
  let lines: string[] = []
  testContext.mock.method(console, 'error', (line: unknown) => lines.push(String(line)))
  return lines
}

describe('createGoogleDirectory: people', () => {
  it('finds a person without diacritics, from every page, and no account of an app', async () => {
    let { directory } = start({})
    assert.deepEqual(await directory.searchPeople('kral'), [EVA])
    assert.deepEqual(await directory.searchPeople('benes'), [
      { email: `tomas.benes@${DOMAIN}`, name: 'Tomáš Beneš' },
    ])
    assert.deepEqual(await directory.searchPeople('schuzky'), [])
  })

  it('knows people by their main address, with or without a name, and nobody else', async () => {
    let { directory } = start({})
    let found = await directory.lookup([
      EVA.email,
      `recepce@${DOMAIN}`,
      `tom@${DOMAIN}`,
      `schuzky.app@${DOMAIN}`,
      `nikdo@${DOMAIN}`,
    ])
    assert.deepEqual(
      [...(found ?? [])],
      [
        [EVA.email, EVA.name],
        [`recepce@${DOMAIN}`, null],
      ],
    )
  })

  it('reads the list once for ten minutes, also for callers at once', async () => {
    let { directory, google, later } = start({})
    await Promise.all([directory.searchPeople('eva'), directory.lookup([EVA.email])])
    later({ minutes: 9 })
    await directory.searchPeople('jakub')
    assert.equal(google.asked.length, 3)
    later({ minutes: 1 })
    await directory.searchPeople('jakub')
    assert.equal(google.asked.length, 6)
  })

  it('does not answer after a failure, asks again in a minute, and logs no address', async (testContext) => {
    let lines = errorLines(testContext)
    let { directory, google, later, reported } = start({})
    google.answerWith('listDirectoryPeople', () => googleError(503))
    assert.equal(await directory.searchPeople('eva'), null)
    assert.equal(await directory.lookup([EVA.email]), null)
    assert.equal(google.asked.length, 1)
    assert.deepEqual(lines, ['[directory] Google answered the list of people with HTTP 503'])
    assert.deepEqual(reported, [])

    google.recover()
    later({ seconds: 60 })
    assert.deepEqual(await directory.searchPeople('eva'), [EVA])
  })

  it('reports an API that is not enabled', async (testContext) => {
    errorLines(testContext)
    let { directory, google, reported } = start({})
    google.answerWith('listDirectoryPeople', () => googleError(403, 'SERVICE_DISABLED'))
    assert.equal(await directory.searchPeople('eva'), null)
    assert.deepEqual(reported, [
      'Google answered the list of people with HTTP 403 SERVICE_DISABLED',
    ])
  })

  it('takes a directory of nobody for one that does not answer', async (testContext) => {
    let lines = errorLines(testContext)
    let { directory, google, later, reported } = start({ people: [] })
    assert.equal(await directory.lookup([EVA.email]), null)
    assert.match(lines.join('\n'), /Contact sharing is off/)

    google.answerWith('listDirectoryPeople', () => googleError(403))
    later({ seconds: 60 })
    assert.equal(await directory.lookup([EVA.email]), null)
    assert.deepEqual(reported, [
      'Google listed nobody: Contact sharing is off',
      'Google hides the list of people',
    ])
  })

  it('answers as soon as the account is connected', async () => {
    let { directory, google } = start({})
    google.connect(false)
    assert.equal(await directory.searchPeople('eva'), null)
    google.connect(true)
    assert.deepEqual(await directory.searchPeople('eva'), [EVA])
  })
})

describe('createGoogleDirectory: groups', () => {
  it('expands nested groups, also in a circle, everybody once and by name where known', async () => {
    let { directory } = start({
      groups: {
        [RADA]: {
          members: [
            { email: EVA.email },
            { email: `web@${DOMAIN}`, type: 'GROUP' },
            // As Google gives a member outside the domain.
            { email: 'publikace@external.test', type: 'OTHER' },
          ],
          name: 'Redakční rada',
        },
        [`web@${DOMAIN}`]: {
          members: [
            { email: EVA.email },
            { email: JAKUB.email },
            { email: RADA, type: 'GROUP' },
            { email: `schuzky.app@${DOMAIN}` },
            { email: `robot@projekt.external.test`, type: 'SERVICE_ACCOUNT' },
          ],
          name: 'Redakce webu',
        },
      },
    })
    assert.deepEqual(await directory.members('Rada@Vednemesicnik.test'), {
      members: [EVA, { email: 'publikace@external.test', name: null }, JAKUB],
      name: 'Redakční rada',
      status: 'ok',
    })
  })

  it('answers a missing and a closed group alike, and names a closed one nested in it', async (testContext) => {
    let lines = errorLines(testContext)
    let { directory, reported } = start({
      groups: {
        [RADA]: { members: [{ email: `vedeni@${DOMAIN}`, type: 'GROUP' }] },
        [`vedeni@${DOMAIN}`]: { closed: true, members: [{ email: EVA.email }] },
      },
    })
    let closed = { closedGroup: null, status: 'unknown-group' }
    assert.deepEqual(await directory.members(`nikdo@${DOMAIN}`), closed)
    assert.deepEqual(await directory.members(`vedeni@${DOMAIN}`), closed)
    assert.deepEqual(await directory.members(RADA), {
      closedGroup: `vedeni@${DOMAIN}`,
      status: 'unknown-group',
    })
    assert.deepEqual([lines, reported], [[], []])
  })

  it('logs a reason it does not know, and still takes the group for a closed one', async (testContext) => {
    let lines = errorLines(testContext)
    let { directory, google } = start({ groups: { [RADA]: { members: [] } } })
    google.answerWith('memberships', () => googleError(403, 'BILLING_DISABLED'))
    assert.equal((await directory.members(RADA)).status, 'unknown-group')
    assert.deepEqual(lines, ['[directory] Google hid the members of a group: BILLING_DISABLED'])
  })

  it('takes no group in part: a member that is nobody in particular refuses it', async () => {
    let { directory } = start({
      groups: {
        [RADA]: { members: [{ email: EVA.email }, { email: 'C01abcdef', type: 'OTHER' }] },
        [`web@${DOMAIN}`]: {
          members: [{ email: EVA.email }, { email: JAKUB.email, type: 'OTHER' }],
        },
      },
    })
    assert.equal((await directory.members(RADA)).status, 'unknown-group')
    // Only a member outside the domain has been seen as `OTHER`; one on the domain is refused until it is.
    assert.equal((await directory.members(`web@${DOMAIN}`)).status, 'unknown-group')
  })

  it('asks Google nothing about an address no group can have', async () => {
    let { directory, google } = start({})
    await directory.lookup([])
    let asked = google.asked.length
    assert.equal((await directory.members(`žlutá@${DOMAIN}`)).status, 'unknown-group')
    assert.equal(google.asked.length, asked)
  })

  it('is unavailable, not closed, when the fault is the app’s or Google’s', async (testContext) => {
    let lines = errorLines(testContext)
    let { directory, google, reported } = start({
      groups: { [RADA]: { members: [{ email: EVA.email }] } },
    })
    google.answerWith('memberships', () => googleError(403, 'ACCESS_TOKEN_SCOPE_INSUFFICIENT'))
    assert.deepEqual(await directory.members(RADA), { status: 'unavailable' })
    assert.equal(reported.length, 1)

    google.answerWith('groups:lookup', () => {
      throw new Error(`no route to ${RADA}`)
    })
    assert.deepEqual(await directory.members(RADA), { status: 'unavailable' })
    assert.equal(reported.length, 1)
    assert.doesNotMatch(lines.join('\n'), /@/)

    google.recover()
    assert.equal((await directory.members(RADA)).status, 'ok')
  })

  it('gives the members without names while the list of people does not answer', async (testContext) => {
    errorLines(testContext)
    let { directory, google } = start({ groups: { [RADA]: { members: [{ email: EVA.email }] } } })
    google.answerWith('listDirectoryPeople', () => googleError(500))
    assert.deepEqual(await directory.members(RADA), {
      members: [{ email: EVA.email, name: null }],
      name: null,
      status: 'ok',
    })
  })
})
