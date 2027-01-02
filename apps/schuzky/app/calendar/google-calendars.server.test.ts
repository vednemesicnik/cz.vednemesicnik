import type { AccountToken } from '@vednemesicnik/server-kit/app-account/access-token.server.ts'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it, type TestContext } from 'remix/test'

import { createGoogleCalendars } from './google-calendars.server.ts'

const DOMAIN = 'vednemesicnik.test'
const MEET = { allowedConferenceSolutionTypes: ['eventHangout', 'hangoutsMeet'] }

const SPOLEK = {
  accessRole: 'writer',
  conferenceProperties: MEET,
  description: 'Schůzky výboru, redakce a celého spolku',
  id: 'c_spolek@group.calendar.vednemesicnik.test',
  summary: 'Schůzky spolku',
  summaryOverride: 'Spolek',
}

/** Google's answers, a page each, and what was asked and logged. */
function start(
  testContext: TestContext,
  pages: (() => Response | Promise<Response>)[],
  isConnected = true,
) {
  let asked: URL[] = []
  let lines: string[] = []
  let reported: string[] = []
  testContext.mock.method(console, 'error', (line: unknown) => lines.push(String(line)))
  let account: AccountToken = {
    async fetch(input, init) {
      asked.push(new URL(String(input)))
      let answer = await pages[asked.length - 1]!()
      init?.signal?.throwIfAborted()
      return answer
    },
    token: async () =>
      isConnected
        ? { accessToken: 'token', expiresAt: Temporal.Now.instant(), ok: true }
        : { ok: false, reason: 'not-connected' },
  }
  let list = createGoogleCalendars({
    account,
    domain: DOMAIN,
    reportError: (error) => reported.push(error instanceof Error ? error.message : ''),
    timeoutMs: 50,
  })
  return { asked, lines, list, reported }
}

describe('createGoogleCalendars', () => {
  it('lists every calendar of every page with its right to write and its Meet', async (testContext) => {
    let { asked, list } = start(testContext, [
      () => Response.json({ items: [SPOLEK], nextPageToken: 'two' }),
      () =>
        Response.json({
          items: [
            { accessRole: 'reader', id: 'c_akce@group.calendar.vednemesicnik.test' },
            {
              accessRole: 'writerWithoutPrivateAccess',
              conferenceProperties: { allowedConferenceSolutionTypes: ['eventHangout'] },
              id: 'c_zkouska@group.calendar.vednemesicnik.test',
              summary: 'Zkušební kalendář',
            },
          ],
        }),
    ])
    assert.deepEqual(await list(), {
      calendars: [
        {
          canWrite: true,
          description: SPOLEK.description,
          hasMeet: true,
          id: SPOLEK.id,
          name: 'Schůzky spolku',
        },
        {
          canWrite: false,
          description: null,
          hasMeet: false,
          id: 'c_akce@group.calendar.vednemesicnik.test',
          name: 'c_akce@group.calendar.vednemesicnik.test',
        },
        {
          canWrite: true,
          description: null,
          hasMeet: false,
          id: 'c_zkouska@group.calendar.vednemesicnik.test',
          name: 'Zkušební kalendář',
        },
      ],
      status: 'ok',
    })
    assert.equal(asked[0]?.searchParams.get('showHidden'), 'true')
    assert.equal(asked[1]?.searchParams.get('pageToken'), 'two')
  })

  it("leaves out everybody's own calendar, however it is shared, and a deleted one", async (testContext) => {
    let { list } = start(testContext, [
      () =>
        Response.json({
          items: [
            { accessRole: 'owner', id: `schuzky.app@${DOMAIN}`, primary: true },
            { accessRole: 'writer', id: `Eva.Mala@${DOMAIN}`, summary: 'Eva Malá' },
            { ...SPOLEK, deleted: true },
          ],
        }),
    ])
    assert.deepEqual(await list(), { calendars: [], status: 'ok' })
  })

  it("lets the own calendar of the app's mailbox through, and no other on the domain", async (testContext) => {
    let mailbox = { ...SPOLEK, id: `schuzky@${DOMAIN}`, summary: 'Schůzky Vedneměsíčník' }
    let { list } = start(testContext, [
      () =>
        Response.json({
          items: [
            mailbox,
            { ...SPOLEK, id: `zadosti@${DOMAIN}` },
            { ...SPOLEK, id: `schuzky.app@${DOMAIN}` },
            { ...SPOLEK, id: `jan.schuzky@${DOMAIN}` },
          ],
        }),
    ])
    assert.deepEqual(await list(), {
      calendars: [
        {
          canWrite: true,
          description: SPOLEK.description,
          hasMeet: true,
          id: mailbox.id,
          name: mailbox.summary,
        },
      ],
      status: 'ok',
    })
  })

  it('does not take an answer without a list for no calendar, and reports it', async (testContext) => {
    let { list, reported } = start(testContext, [
      () => Response.json({ kind: 'calendar#calendarList' }),
    ])
    assert.deepEqual(await list(), { status: 'unavailable' })
    assert.deepEqual(reported, ['Google listed calendars without items'])
  })

  it('reports a list Google refuses, and names no calendar in the log', async (testContext) => {
    let { lines, list, reported } = start(testContext, [
      () => Response.json({ items: [SPOLEK], nextPageToken: 'two' }),
      () => Response.json({ error: { code: 403, message: SPOLEK.summary } }, { status: 403 }),
    ])
    assert.deepEqual(await list(), { status: 'unavailable' })
    assert.deepEqual(reported, ['Google hides the list of calendars'])
    assert.doesNotMatch(lines.join('\n'), /spolek|spolku/)
  })

  it('gives up once the whole list takes too long', async (testContext) => {
    let { list } = start(testContext, [
      () => Response.json({ items: [SPOLEK], nextPageToken: 'two' }),
      async () => {
        await new Promise((resolve) => setTimeout(resolve, 100))
        return Response.json({ items: [] })
      },
    ])
    assert.deepEqual(await list(), { status: 'unavailable' })
  })

  it('says when there is no account to ask with', async (testContext) => {
    let { asked, list } = start(testContext, [], false)
    assert.deepEqual(await list(), { status: 'no-account' })
    assert.equal(asked.length, 0)
  })
})
