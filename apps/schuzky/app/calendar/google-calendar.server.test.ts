import type { AccessToken } from '@vednemesicnik/server-kit/app-account/access-token.server.ts'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it, type TestContext } from 'remix/test'

import type { CalendarEvent } from './calendar.server.ts'
import { createGoogleCalendar } from './google-calendar.server.ts'
import type { SharedCalendars } from './shared-calendars.server.ts'

const CALENDAR_ID = 'c_spolek@group.calendar.vednemesicnik.test'
const REFERENCE = { calendarId: CALENDAR_ID, eventId: 'udalost1' }
/** A delete Google tells the guests of, as cancelling sends it. */
const TOLD = { areGuestsTold: true }
const EVENT_PATH = `/calendar/v3/calendars/${encodeURIComponent(CALENDAR_ID)}/events/udalost1`
const ETAG = '"1"'

const ASKED: CalendarEvent = {
  attendees: ['jakub.novak@vednemesicnik.test', 'host@external.test'],
  calendarId: CALENDAR_ID,
  description: 'Program\n\nStránka schůzky: http://localhost/m/klic',
  end: Temporal.PlainDateTime.from('2026-12-10T19:30'),
  guestsCanSeeOtherGuests: false,
  hasMeet: true,
  id: 'udalost1',
  place: 'Klubovna',
  requestId: 'pozadavek',
  start: Temporal.PlainDateTime.from('2026-12-10T18:00'),
  title: 'Výbor',
}

/** The event as Google answers with it. */
const HELD = {
  end: { dateTime: '2026-12-10T19:30:00+01:00', timeZone: 'Europe/Prague' },
  etag: ETAG,
  hangoutLink: 'https://meet.vednemesicnik.test/abc',
  htmlLink: 'https://calendar.vednemesicnik.test/udalost1',
  id: 'udalost1',
  start: { dateTime: '2026-12-10T18:00:00+01:00', timeZone: 'Europe/Prague' },
  status: 'confirmed',
}

const STORED = {
  calendarId: CALENDAR_ID,
  changeId: null,
  end: ASKED.end,
  etag: ETAG,
  eventId: 'udalost1',
  htmlLink: HELD.htmlLink,
  meetLink: HELD.hangoutLink,
  start: ASKED.start,
}

const TOKEN: AccessToken = {
  accessToken: 'token',
  expiresAt: Temporal.Instant.from('2026-12-10T18:00Z'),
  ok: true,
}

/** An error as the Calendar API writes it, with a message that may name what was asked for. */
function refusal(code: number, reason: string): Response {
  return Response.json(
    { error: { code, errors: [{ domain: 'global', message: 'secret', reason }] } },
    { status: code },
  )
}

type Sent = { body: Record<string, unknown>; headers: Headers; method: string; url: URL }

/** The adapter over Google's `answers`, one for each call, and what it sent and logged. */
function start(
  testContext: TestContext,
  answers: (() => Response | Promise<Response>)[],
  {
    shared = { status: 'unavailable' },
    token = TOKEN,
  }: { shared?: SharedCalendars; token?: AccessToken } = {},
) {
  let sent: Sent[] = []
  let lines: string[] = []
  let reported: string[] = []
  testContext.mock.method(console, 'error', (line: unknown) => lines.push(String(line)))
  let calendar = createGoogleCalendar({
    account: {
      async fetch(input, init) {
        sent.push({
          body: init?.body === undefined ? {} : JSON.parse(String(init.body)),
          headers: new Headers(init?.headers),
          method: init?.method ?? 'GET',
          url: new URL(String(input)),
        })
        let answer = await answers[sent.length - 1]!()
        init?.signal?.throwIfAborted()
        return answer
      },
      token: async () => token,
    },
    limits: { read: 50, write: 50 },
    listCalendars: async () => shared,
    reportError: (error) => reported.push(error instanceof Error ? error.message : ''),
  })
  return { calendar, lines, reported, sent }
}

/** What each write makes of an answer of Google's that is no event. */
const FAILURES: { answer: () => Response; isReported?: boolean; result: object; what: string }[] = [
  {
    answer: () => refusal(404, 'notFound'),
    result: { reason: 'unavailable', status: 'failed' },
    what: 'a calendar out of reach',
  },
  {
    answer: () => refusal(403, 'requiredAccessLevel'),
    result: { reason: 'unavailable', status: 'failed' },
    what: 'a right that is missing',
  },
  {
    answer: () => refusal(403, 'accessNotConfigured'),
    isReported: true,
    result: { reason: 'unavailable', status: 'failed' },
    what: 'an API that is not enabled',
  },
  {
    answer: () => refusal(403, 'rateLimitExceeded'),
    result: { reason: 'refused', status: 'failed' },
    what: 'too many questions',
  },
  {
    answer: () => refusal(429, 'rateLimitExceeded'),
    result: { reason: 'refused', status: 'failed' },
    what: 'too many questions, said by the status',
  },
  {
    answer: () => refusal(401, 'authError'),
    result: { reason: 'refused', status: 'failed' },
    what: 'a token that just ended',
  },
  {
    answer: () => refusal(400, 'invalid'),
    isReported: true,
    result: { reason: 'refused', status: 'failed' },
    what: 'a request Google does not understand',
  },
  {
    answer: () => refusal(503, 'backendError'),
    result: { status: 'lost' },
    what: 'trouble at Google',
  },
  {
    answer: () => {
      throw new TypeError('fetch failed')
    },
    result: { status: 'lost' },
    what: 'a connection that fell',
  },
]

describe('createGoogleCalendar', () => {
  it('inserts the event under its own id, has Google tell the guests and asks for Meet', async (testContext) => {
    let { calendar, sent } = start(testContext, [() => Response.json(HELD)])
    assert.deepEqual(await calendar.insert(ASKED), { event: STORED, status: 'created' })

    let [{ body, method, url }] = sent as [Sent]
    assert.equal(method, 'POST')
    assert.equal(url.pathname, EVENT_PATH.replace('/udalost1', ''))
    assert.equal(url.searchParams.get('sendUpdates'), 'all')
    assert.equal(url.searchParams.get('conferenceDataVersion'), '1')
    assert.deepEqual(body, {
      attendees: [{ email: 'jakub.novak@vednemesicnik.test' }, { email: 'host@external.test' }],
      conferenceData: {
        createRequest: {
          conferenceSolutionKey: { type: 'hangoutsMeet' },
          requestId: 'pozadavek',
        },
      },
      description: ASKED.description,
      end: { dateTime: '2026-12-10T19:30:00', timeZone: 'Europe/Prague' },
      guestsCanSeeOtherGuests: false,
      id: 'udalost1',
      location: 'Klubovna',
      start: { dateTime: '2026-12-10T18:00:00', timeZone: 'Europe/Prague' },
      summary: 'Výbor',
    })
  })

  it('sends a description as it was typed, its angle brackets escaped for Google', async (testContext) => {
    let { calendar, sent } = start(testContext, [
      () => Response.json(HELD),
      () => Response.json(HELD),
    ])
    let typed = '3 < 5 & <b>ne</b>\nhttps://www.vednemesicnik.test/?a=1&b=2'
    await calendar.insert({ ...ASKED, description: typed, title: 'A & B' })
    assert.equal(
      sent[0]!.body['description'],
      '3 &lt; 5 & &lt;b&gt;ne&lt;/b&gt;\nhttps://www.vednemesicnik.test/?a=1&b=2',
    )
    assert.equal(sent[0]!.body['summary'], 'A & B')
    await calendar.change(REFERENCE, { changeId: 'zmena', description: '<i>' }, ETAG)
    assert.equal(sent[1]!.body['description'], '&lt;i&gt;')
  })

  it('asks for no Meet where none is wanted, and takes an event whose link is not made yet', async (testContext) => {
    let { hangoutLink: _, ...withoutLink } = HELD
    let { calendar, sent } = start(testContext, [() => Response.json(withoutLink)])
    assert.deepEqual(await calendar.insert({ ...ASKED, hasMeet: false }), {
      event: { ...STORED, meetLink: null },
      status: 'created',
    })
    assert.equal('conferenceData' in sent[0]!.body, false)
  })

  it('takes an id Google holds already as an answer that was lost', async (testContext) => {
    let { calendar } = start(testContext, [() => refusal(409, 'duplicate')])
    assert.deepEqual(await calendar.insert(ASKED), { status: 'lost' })
  })

  it('says that the calendar has no Meet only when Google says so', async (testContext) => {
    let shared = (hasMeet: boolean): SharedCalendars => ({
      calendars: [
        { canWrite: true, description: null, hasMeet, id: CALENDAR_ID, name: 'Schůzky spolku' },
      ],
      status: 'ok',
    })
    let refuse = () => refusal(400, 'invalid')
    let { calendar, reported } = start(testContext, [refuse], { shared: shared(false) })
    assert.deepEqual(await calendar.insert(ASKED), { reason: 'no-meet', status: 'failed' })
    assert.deepEqual(reported, [])
  })

  for (let [what, shared] of [
    ['allows Meet', [true]],
    ['is not among the calendars', []],
  ] as const) {
    it(`takes a 400 for a refusal when the calendar ${what}`, async (testContext) => {
      let { calendar, reported } = start(testContext, [() => refusal(400, 'invalid')], {
        shared: {
          calendars: shared.map((hasMeet) => ({
            canWrite: true,
            description: null,
            hasMeet,
            id: CALENDAR_ID,
            name: 'Schůzky spolku',
          })),
          status: 'ok',
        },
      })
      assert.deepEqual(await calendar.insert(ASKED), { reason: 'refused', status: 'failed' })
      assert.deepEqual(reported, ['Google answered a new event with HTTP 400 invalid'])
    })
  }

  for (let { answer, isReported = false, result, what } of FAILURES) {
    it(`tells ${what} alike for a new event, a change and a delete`, async (testContext) => {
      let { calendar, lines, reported } = start(testContext, [answer, answer, answer])
      let change = { changeId: 'zmena', title: 'Jinak' }
      assert.deepEqual(await calendar.insert({ ...ASKED, hasMeet: false }), result)
      assert.deepEqual(await calendar.change(REFERENCE, change, ETAG), result)
      assert.deepEqual(await calendar.delete(REFERENCE, TOLD), result)
      assert.equal(reported.length, isReported ? 3 : 0)
      assert.doesNotMatch(lines.join('\n'), /secret|@|udalost1/)
    })
  }

  it('writes nothing without a connected account, and may be asked again without a token', async (testContext) => {
    let alone = start(testContext, [], { token: { ok: false, reason: 'not-connected' } })
    assert.deepEqual(await alone.calendar.insert(ASKED), {
      reason: 'unavailable',
      status: 'failed',
    })
    assert.deepEqual(await alone.calendar.read(REFERENCE, null), { status: 'unavailable' })
    assert.deepEqual(alone.sent, [])
  })

  it('may be asked again when Google gave no token', async (testContext) => {
    let { calendar, sent } = start(testContext, [], { token: { ok: false, reason: 'unavailable' } })
    assert.deepEqual(await calendar.delete(REFERENCE, TOLD), {
      reason: 'refused',
      status: 'failed',
    })
    assert.deepEqual(sent, [])
  })

  it('counts an answer it cannot read as lost, and reports it', async (testContext) => {
    let { calendar, reported } = start(testContext, [
      () => new Response('<html>'),
      () => Response.json({ ...HELD, etag: undefined }),
    ])
    assert.deepEqual(await calendar.insert(ASKED), { status: 'lost' })
    let time = { end: ASKED.end, start: ASKED.start }
    assert.deepEqual(await calendar.change(REFERENCE, time, ETAG), { status: 'lost' })
    assert.equal(reported.length, 2)
  })

  it('gives a write up when Google takes too long', async (testContext) => {
    let { calendar } = start(testContext, [
      () => new Promise((resolve) => setTimeout(() => resolve(Response.json(HELD)), 80)),
    ])
    assert.deepEqual(await calendar.insert(ASKED), { status: 'lost' })
  })

  it('changes only what it is handed, over the version it has read', async (testContext) => {
    let held = { ...HELD, extendedProperties: { private: { schuzkyChange: 'zmena' } } }
    let { calendar, sent } = start(testContext, [
      () => Response.json(HELD),
      () => Response.json(held),
    ])
    let end = Temporal.PlainDateTime.from('2026-12-11T19:30')
    let time = { end, start: Temporal.PlainDateTime.from('2026-12-11T18:00') }
    await calendar.change(REFERENCE, time, ETAG)
    assert.equal(sent[0]!.method, 'PATCH')
    assert.equal(sent[0]!.url.pathname, EVENT_PATH)
    assert.equal(sent[0]!.url.searchParams.get('sendUpdates'), 'all')
    assert.equal(sent[0]!.headers.get('If-Match'), ETAG)
    assert.deepEqual(sent[0]!.body, {
      end: { dateTime: '2026-12-11T19:30:00', timeZone: 'Europe/Prague' },
      start: { dateTime: '2026-12-11T18:00:00', timeZone: 'Europe/Prague' },
    })

    let changed = await calendar.change(REFERENCE, { changeId: 'zmena', place: '' }, ETAG)
    assert.deepEqual(changed, { event: { ...STORED, changeId: 'zmena' }, status: 'changed' })
    assert.deepEqual(sent[1]!.body, {
      extendedProperties: { private: { schuzkyChange: 'zmena' } },
      location: '',
    })
  })

  it('tells an event changed since from one deleted before', async (testContext) => {
    let { calendar, sent } = start(testContext, [
      () => refusal(412, 'failedPrecondition'),
      () => refusal(410, 'deleted'),
      () => refusal(410, 'deleted'),
      () => new Response(null, { status: 204 }),
    ])
    let change = { changeId: 'zmena', title: 'Jinak' }
    assert.deepEqual(await calendar.change(REFERENCE, change, ETAG), { status: 'conflict' })
    assert.deepEqual(await calendar.change(REFERENCE, change, ETAG), { status: 'gone' })
    assert.deepEqual(await calendar.delete(REFERENCE, TOLD), { status: 'gone' })
    assert.deepEqual(await calendar.delete(REFERENCE, { areGuestsTold: false }), {
      status: 'deleted',
    })
    assert.equal(sent[2]!.method, 'DELETE')
    assert.equal(sent[2]!.url.searchParams.get('sendUpdates'), 'all')
    assert.equal(sent[3]!.url.searchParams.get('sendUpdates'), 'none')
  })

  it('strips an event of its guests from outside and its description over the version it read, telling nobody', async (testContext) => {
    let member = { email: 'jakub.novak@vednemesicnik.test', responseStatus: 'accepted' }
    let room = { email: 'c_klubovna@resource.calendar.vednemesicnik.test', resource: true }
    let held = {
      attendees: [member, { email: 'host@external.test', responseStatus: 'accepted' }, room],
      description: ASKED.description,
      etag: ETAG,
      status: 'confirmed',
    }
    let { calendar, sent } = start(testContext, [
      () => Response.json(held),
      () => Response.json({ etag: '"2"' }),
    ])
    let isKept = (email: string) => email.endsWith('@vednemesicnik.test')
    assert.deepEqual(await calendar.strip(REFERENCE, isKept), { status: 'stripped' })

    let [read, patch] = sent as [Sent, Sent]
    assert.equal(read.method, 'GET')
    assert.match(read.url.searchParams.get('fields') ?? '', /attendees/)
    assert.equal(patch.method, 'PATCH')
    assert.equal(patch.url.pathname, EVENT_PATH)
    assert.equal(patch.url.searchParams.get('sendUpdates'), 'none')
    assert.equal(patch.headers.get('If-Match'), ETAG)
    assert.deepEqual(patch.body, { attendees: [member, room], description: '' })
  })

  it('sends no patch to an event with nothing to take off, and lets one deleted go', async (testContext) => {
    let { calendar, sent } = start(testContext, [
      () => Response.json({ attendees: [{ email: 'eva@vednemesicnik.test' }], etag: ETAG }),
      () => Response.json({ etag: ETAG, status: 'cancelled' }),
      () => refusal(410, 'deleted'),
      () => refusal(404, 'notFound'),
      () => Response.json({ accessRole: 'writer' }),
      () => refusal(404, 'notFound'),
      () => Response.json({ accessRole: 'freeBusyReader' }),
    ])
    let isKept = (email: string) => email.endsWith('@vednemesicnik.test')
    assert.deepEqual(await calendar.strip(REFERENCE, isKept), { status: 'bare' })
    for (let round = 0; round < 3; round += 1) {
      assert.deepEqual(await calendar.strip(REFERENCE, isKept), { status: 'gone' })
    }
    assert.deepEqual(await calendar.strip(REFERENCE, isKept), {
      reason: 'unavailable',
      status: 'failed',
    })
    assert.equal(
      sent.some(({ method }) => method === 'PATCH'),
      false,
    )
  })

  for (let { answer, result, what } of [
    {
      answer: () => refusal(412, 'failedPrecondition'),
      result: { status: 'conflict' },
      what: 'an event changed since its read',
    },
    {
      answer: () => refusal(410, 'deleted'),
      result: { status: 'gone' },
      what: 'an event deleted since its read',
    },
    ...FAILURES,
  ]) {
    it(`tells ${what} from a strip`, async (testContext) => {
      let held = { attendees: [{ email: 'host@external.test' }], etag: ETAG }
      let { calendar } = start(testContext, [() => Response.json(held), answer])
      assert.deepEqual(await calendar.strip(REFERENCE, () => false), result)
    })
  }

  it('reads an event, one that has not changed and one deleted in the calendar', async (testContext) => {
    let { calendar, sent } = start(testContext, [
      () => Response.json(HELD),
      () => new Response(null, { status: 304 }),
      () => Response.json({ ...HELD, status: 'cancelled' }),
      () => Response.json({ id: 'udalost1', status: 'cancelled' }),
      () => refusal(410, 'deleted'),
    ])
    assert.deepEqual(await calendar.read(REFERENCE, null), { event: STORED, status: 'found' })
    assert.equal(sent[0]!.headers.get('If-None-Match'), null)
    assert.deepEqual(await calendar.read(REFERENCE, ETAG), { status: 'unchanged' })
    assert.equal(sent[1]!.headers.get('If-None-Match'), ETAG)
    for (let round = 0; round < 3; round += 1) {
      assert.deepEqual(await calendar.read(REFERENCE, ETAG), { status: 'deleted' })
    }
    assert.doesNotMatch(sent[0]!.url.searchParams.get('fields') ?? '', /attendees/)
  })

  it('reads a time set in another zone, and a whole day, on the Prague clock', async (testContext) => {
    let { calendar } = start(testContext, [
      () =>
        Response.json({
          ...HELD,
          end: { dateTime: '2026-07-10T18:30:00Z', timeZone: 'UTC' },
          start: { dateTime: '2026-07-10T12:00:00-04:00', timeZone: 'America/New_York' },
        }),
      () => Response.json({ ...HELD, end: { date: '2026-12-11' }, start: { date: '2026-12-10' } }),
    ])
    let times = []
    for (let round = 0; round < 2; round += 1) {
      let read = await calendar.read(REFERENCE, null)
      if (read.status !== 'found') return assert.fail('an event')
      times.push(`${read.event.start}–${read.event.end}`)
    }
    assert.deepEqual(times, [
      '2026-07-10T18:00:00–2026-07-10T20:30:00',
      '2026-12-10T00:00:00–2026-12-11T00:00:00',
    ])
  })

  it('looks at the calendar before it believes that an event never was', async (testContext) => {
    let { calendar, sent } = start(testContext, [
      () => refusal(404, 'notFound'),
      () => Response.json({ accessRole: 'writer' }),
      () => refusal(404, 'notFound'),
      () => refusal(404, 'notFound'),
      () => refusal(404, 'notFound'),
      () => Response.json({ accessRole: 'freeBusyReader' }),
    ])
    assert.deepEqual(await calendar.read(REFERENCE, null), { status: 'missing' })
    assert.equal(sent[1]!.url.pathname, EVENT_PATH.replace('/udalost1', ''))
    assert.equal(sent[1]!.url.searchParams.get('fields'), 'accessRole')
    assert.deepEqual(await calendar.read(REFERENCE, null), { status: 'unavailable' })
    /* The app sees only when the calendar is busy, so the event may well be there. */
    assert.deepEqual(await calendar.read(REFERENCE, null), { status: 'unavailable' })
  })

  it('never takes trouble at Google for a deleted event', async (testContext) => {
    let { calendar } = start(testContext, [
      () => refusal(503, 'backendError'),
      () => refusal(403, 'forbidden'),
      () => {
        throw new TypeError('fetch failed')
      },
    ])
    for (let round = 0; round < 3; round += 1) {
      assert.deepEqual(await calendar.read(REFERENCE, null), { status: 'unavailable' })
    }
  })
})
