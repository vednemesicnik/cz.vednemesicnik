import type { AccountToken } from '@vednemesicnik/server-kit/app-account/access-token.server.ts'

/*
 * Google's directory for the adapter's own tests: the two APIs' answers in the shapes their
 * references give, two records a page, so every list is read by pages.
 */

type FakeMember = { email: string; type?: string }

export type FakeWorkspaceGroup = { closed?: true; members: FakeMember[]; name?: string }

type FakePerson = { aliases?: string[]; email: string; name?: string }

const PAGE = 2

/** The error body of Google's APIs, with the machine-readable reason where one is given. */
export function googleError(status: number, reason?: string): Response {
  let details = reason === undefined ? [] : [{ '@type': 'ErrorInfo', reason }]
  return Response.json({ error: { code: status, details, message: 'secret' } }, { status })
}

function paged<T>(url: URL, key: string, records: readonly T[]): Response {
  let from = Number(url.searchParams.get('pageToken') ?? 0)
  let next = from + PAGE
  return Response.json({
    [key]: records.slice(from, next),
    ...(next < records.length ? { nextPageToken: String(next) } : {}),
  })
}

export function createFakeWorkspace({
  groups = {},
  people = [],
}: {
  groups?: Record<string, FakeWorkspaceGroup>
  people?: FakePerson[]
}) {
  let addresses = Object.keys(groups)
  let asked: URL[] = []
  let isConnected = true
  /* An answer in place of the API's own, for a part of it. */
  let overrides: { answer: () => Response | Promise<Response>; part: string }[] = []

  function answer(url: URL): Response {
    if (url.pathname === '/v1/people:listDirectoryPeople') {
      return paged(
        url,
        'people',
        people.map(({ aliases = [], email, name }) => ({
          emailAddresses: [
            ...aliases.map((value) => ({ metadata: {}, value })),
            { metadata: { primary: true }, value: email },
          ],
          ...(name === undefined ? {} : { names: [{ displayName: name }] }),
        })),
      )
    }
    if (url.pathname === '/v1/groups:lookup') {
      let index = addresses.indexOf(url.searchParams.get('groupKey.id') ?? '')
      return index < 0 ? googleError(403) : Response.json({ name: `groups/g${index}` })
    }
    let [, id = '', rest] = /^\/v1\/groups\/g(\d+)(\/memberships)?$/.exec(url.pathname) ?? []
    let group = groups[addresses[Number(id)] ?? '']
    if (id === '' || group === undefined) return googleError(404)
    if (rest === undefined) return Response.json({ displayName: group.name })
    if (group.closed === true) return googleError(403)
    let isFull = url.searchParams.get('view') === 'FULL'
    return paged(
      url,
      'memberships',
      group.members.map(({ email, type = 'USER' }) => ({
        preferredMemberKey: { id: email },
        ...(isFull ? { type } : {}),
      })),
    )
  }

  let account: AccountToken = {
    fetch: (async (input, init) => {
      let url = new URL(String(input))
      asked.push(url)
      init?.signal?.throwIfAborted()
      let override = overrides.find(({ part }) => url.href.includes(part))
      return override === undefined ? answer(url) : override.answer()
    }) satisfies typeof globalThis.fetch,
    token: async () =>
      isConnected
        ? { accessToken: 'token', expiresAt: Temporal.Now.instant(), ok: true }
        : { ok: false, reason: 'not-connected' },
  }

  return {
    account,
    asked,
    /** Answers every request whose address has `part` in it with this instead. */
    answerWith(part: string, next: () => Response | Promise<Response>) {
      overrides = [{ answer: next, part }]
    },
    connect(next: boolean) {
      isConnected = next
    },
    recover() {
      overrides = []
    },
  }
}
