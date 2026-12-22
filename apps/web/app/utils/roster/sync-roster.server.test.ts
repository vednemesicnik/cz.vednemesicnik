import { createHmac } from 'node:crypto'

import * as Sentry from '@sentry/react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  applyRoster: vi.fn(),
  publishAccountEvent: vi.fn(),
}))

vi.mock('./apply-roster.server', () => ({ applyRoster: mocks.applyRoster }))
vi.mock('~/utils/sse/publish-account-event.server', () => ({
  publishAccountEvent: mocks.publishAccountEvent,
}))
vi.mock('@sentry/react-router', () => ({
  captureException: vi.fn(),
  captureMessage: vi.fn(),
}))

import { syncRoster } from './sync-roster.server'

const SOURCE = {
  secret: 'a-secret-used-only-in-this-test',
  url: 'https://publikace.vednemesicnik.test',
}

const ROSTER = {
  people: [
    { id: 'p1', isInNewsroom: true, name: 'Jakub Novák', roleIds: ['r1'] },
  ],
  removedIds: [],
  roles: [{ id: 'r1', name: 'Redaktorka/redaktor', webLabel: 'Redakce' }],
}

const fetchMock = vi.fn<typeof fetch>()

describe('syncRoster', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', fetchMock)
    vi.stubEnv('SENTRY_DSN', 'https://key@sentry.test/1')
    for (const method of ['error', 'info', 'warn'] as const) {
      vi.spyOn(console, method).mockImplementation(() => {})
    }
    mocks.applyRoster.mockResolvedValue({
      changes: [],
      links: [],
      missingRosterIds: [],
      releasedAuthorIds: [],
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  test('asks with a signed envelope that does not carry the secret', async () => {
    fetchMock.mockResolvedValue(Response.json(ROSTER))

    await syncRoster(SOURCE)

    const [url, init] = fetchMock.mock.calls[0]
    const body = String(init?.body)
    const { payload, signature, timestamp } = JSON.parse(body)
    expect(String(url)).toBe(
      'https://publikace.vednemesicnik.test/api/v1/web/roster',
    )
    expect(signature).toBe(
      createHmac('sha256', SOURCE.secret)
        .update(`${timestamp}.${payload}`)
        .digest('hex'),
    )
    expect(body).not.toContain(SOURCE.secret)
    expect(mocks.applyRoster).toHaveBeenCalledWith(ROSTER)
  })

  test('tells the open pages of every changed author', async () => {
    fetchMock.mockResolvedValue(Response.json(ROSTER))
    mocks.applyRoster.mockResolvedValue({
      changes: [{ change: 'create', entityId: 'a1' }],
      links: [],
      missingRosterIds: [],
      releasedAuthorIds: [],
    })

    await syncRoster(SOURCE)

    expect(mocks.publishAccountEvent).toHaveBeenCalledExactlyOnceWith({
      change: 'create',
      entity: 'author',
      entityId: 'a1',
    })
  })

  test('logs which authors it tied, untied and deleted', async () => {
    fetchMock.mockResolvedValue(Response.json(ROSTER))
    mocks.applyRoster.mockResolvedValue({
      changes: [{ change: 'delete', entityId: 'a1' }],
      links: [{ authorId: 'a2', rosterId: 'p1' }],
      missingRosterIds: [],
      releasedAuthorIds: ['a3'],
    })

    await syncRoster(SOURCE)

    const lines = vi.mocked(console.info).mock.calls.map(([line]) => line)
    expect(lines).toEqual([
      '[roster] author a1 deleted',
      '[roster] author a3 untied',
      '[roster] author a2 is person p1',
      '[roster] 1 authors changed',
    ])
  })

  test('reports the people the roster lost, by id', async () => {
    fetchMock.mockResolvedValue(Response.json(ROSTER))
    mocks.applyRoster.mockResolvedValue({
      changes: [],
      links: [],
      missingRosterIds: ['p2'],
      releasedAuthorIds: [],
    })

    await syncRoster(SOURCE)

    expect(Sentry.captureMessage).toHaveBeenCalledExactlyOnceWith(
      '[roster] people are missing from the roster',
      { extra: { missingRosterIds: ['p2'] }, level: 'warning' },
    )
  })

  test.each([
    ['Publikace is out of reach', () => Promise.reject(new TypeError('fetch'))],
    [
      'Publikace refuses',
      async () =>
        Response.json({ error: 'invalid_signature' }, { status: 401 }),
    ],
    ['the answer is not JSON', async () => new Response('<html>')],
    [
      'the roster is empty',
      async () => Response.json({ ...ROSTER, people: [] }),
    ],
  ])('writes nothing and reports when %s', async (_case, answer) => {
    fetchMock.mockImplementation(answer)

    await syncRoster(SOURCE)

    expect(mocks.applyRoster).not.toHaveBeenCalled()
    expect(mocks.publishAccountEvent).not.toHaveBeenCalled()
    expect(Sentry.captureException).toHaveBeenCalledOnce()
  })

  test('names no person in what it reports', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        ...ROSTER,
        people: [{ ...ROSTER.people[0], roleIds: ['unknown'] }],
      }),
    )

    await syncRoster(SOURCE)

    const [error] = vi.mocked(Sentry.captureException).mock.calls[0]
    expect(String(error)).toContain('Publikace answered no roster')
    expect(String(error)).not.toContain('Jakub')
  })
})
