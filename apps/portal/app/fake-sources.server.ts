import { readCappedText } from '@vednemesicnik/server-kit/capped-body.server.ts'
import { FAKE_ENVELOPE_SECRET } from '@vednemesicnik/server-kit/fake-envelope-secret.ts'
import { verifyEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'

import type { Environment } from './environment.server.ts'
import { WAITING_PATH } from './sources/ask-source.server.ts'
import { CATALOGUE, type Catalogue } from './sources/catalogue.ts'

/*
 * The sources of the fake app and the suite (`pnpm app:fake`): each answers Portál's signed
 * question under `/_fake/sources/<name>` as its mode on `/_fake` says, and a card's link leads to a
 * page of its own there. None of it is reachable from `createPortal`, which reaches them through
 * the `fetchSource` it is handed.
 */

export const FAKE_SOURCES_PATH = '/_fake/sources'

/* The secret a source checks in the mode `bad-signature`, which Portál never signs with. */
const OTHER_SECRET = 'another-secret-portal-was-never-given-!!'

/* How long a source in the mode `slow` takes, past what a page waits. */
const SLOW_MS = 3000

/** A source of the real catalogue, by its name, as the fake catalogue places it. */
function realSource(name: string): Catalogue[number] {
  let source = CATALOGUE.find((item) => item.name === name)
  if (source === undefined) throw new Error(`The catalogue has no source ${name}.`)
  return source
}

/*
 * The fake catalogue: the real entries among fake sources of the shapes the design draws
 * (`11c`), a sheet among them, in the order the design draws them. The fake sources' words are
 * the fake's, never the copywriter's.
 */
export const FAKE_CATALOGUE: Catalogue = [
  {
    freshFor: Temporal.Duration.from({ seconds: 30 }),
    isSlow: false,
    kinds: { 'my-tasks': { group: 'waiting', title: 'Moje úkoly' } },
    label: 'Úkoly',
    name: 'ukoly',
  },
  realSource('zadosti'),
  {
    freshFor: Temporal.Duration.from({ minutes: 5 }),
    isSlow: true,
    kinds: {
      applications: { group: 'waiting', title: 'Přihlášky za člena' },
      confirmations: { group: 'waiting', title: 'Žádosti o potvrzení daru' },
    },
    label: 'Tabulka Google',
    name: 'tabulka',
  },
  realSource('publikace'),
  realSource('schuzky'),
]

export const FAKE_SOURCE_MODES = [
  { key: 'answers', label: 'Answers with its cards' },
  { key: 'zero', label: 'Answers that nothing waits (count 0)' },
  { key: 'empty', label: 'Answers an empty list' },
  { key: 'slow', label: `Answers after ${SLOW_MS / 1000} s` },
  { key: 'failing', label: 'Fails (HTTP 500)' },
  { key: 'bad-signature', label: 'Refuses Portál’s signature (HTTP 401)' },
  { key: 'more-than-counts', label: 'Answers names, a title and a link elsewhere too' },
] as const

export type FakeSourceMode = (typeof FAKE_SOURCE_MODES)[number]['key']

export type FakeSources = {
  /** The variables that turn every fake source on, on the fake app's origin. */
  environment(origin: string): Environment
  /** Answers a request under `FAKE_SOURCES_PATH`; Portál's `fetchSource`. */
  fetch(input: Request | string | URL, init?: RequestInit): Promise<Response>
  modeOf(name: string): FakeSourceMode
  setMode(name: string, mode: FakeSourceMode): void
}

/** What each source answers in the mode `answers`, by the days before or after `at`. */
function cardsOf(name: string, work: string, at: Temporal.Instant): Record<string, unknown>[] {
  let ago = (days: number) => at.subtract({ hours: 24 * days }).toString()
  let inDays = (days: number) =>
    at.toZonedDateTimeISO('Europe/Prague').toPlainDate().add({ days }).toString()
  switch (name) {
    case 'ukoly':
      return [{ count: 3, dueOn: inDays(3), href: work, kind: 'my-tasks' }]
    case 'zadosti':
      return [
        { count: 2, href: work, kind: 'requests', oldestAt: ago(4) },
        { count: 1, href: work, kind: 'donations', oldestAt: ago(2) },
        { count: 3, href: work, kind: 'enrolments', oldestAt: ago(14) },
        { count: 2, href: work, kind: 'memberships', oldestAt: ago(45) },
      ]
    case 'schuzky':
      return [{ count: 2, dueOn: inDays(2), href: work, kind: 'meetings' }]
    case 'tabulka':
      return [
        { count: 5, href: work, kind: 'applications', oldestAt: ago(12) },
        { count: 1, dueOn: inDays(-2), href: work, kind: 'confirmations' },
      ]
    default:
      return [
        { count: 9, href: work, kind: 'issue-progress', total: 14 },
        { count: 3, href: work, kind: 'review', oldestAt: ago(2) },
        { count: 1, href: work, kind: 'proofreading', oldestAt: ago(1) },
      ]
  }
}

function pause(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    let timer = setTimeout(resolve, milliseconds)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(signal.reason)
    })
  })
}

/**
 * Every source of `FAKE_CATALOGUE`, each answering in the mode `answers` until the controls say
 * otherwise.
 *
 * @param options.audiences Whom each source has something for, by its name, as a real source
 *   decides by its own rules; anybody else gets an empty list.
 * @param options.waitWhenSlow What the mode `slow` waits for before it answers, `SLOW_MS` unless
 *   given; it rejects once the signal says that Portál gave the question up.
 */
export function createFakeSources(options: {
  audiences: Readonly<Record<string, readonly string[]>>
  waitWhenSlow?: (signal: AbortSignal) => Promise<void>
}): FakeSources {
  let modes = new Map<string, FakeSourceMode>()
  let waitWhenSlow = options.waitWhenSlow ?? ((signal) => pause(SLOW_MS, signal))

  function isFor(name: string, payload: string): boolean {
    let email: unknown
    try {
      email = (JSON.parse(payload) as { email?: unknown }).email
    } catch {
      return false
    }
    return typeof email === 'string' && (options.audiences[name] ?? []).includes(email)
  }

  async function answer(request: Request, name: string): Promise<Response> {
    let mode = modes.get(name) ?? 'answers'
    let body = (await readCappedText(request, 4096)) ?? ''
    let secret = mode === 'bad-signature' ? OTHER_SECRET : FAKE_ENVELOPE_SECRET
    let envelope = verifyEnvelope(body, [{ name: 'portal', secret }], Temporal.Now.instant())
    if (!envelope.ok) return Response.json({ error: 'invalid_signature' }, { status: 401 })
    if (mode === 'failing') return new Response('Internal Server Error', { status: 500 })
    if (mode === 'slow') await waitWhenSlow(request.signal)

    let { origin } = new URL(request.url)
    let work = `${origin}${FAKE_SOURCES_PATH}/${name}/work`
    let isEmpty = mode === 'empty' || !isFor(name, envelope.payload)
    let cards = isEmpty ? [] : cardsOf(name, work, Temporal.Now.instant())
    if (mode === 'zero') cards = cards.map((card) => ({ ...card, count: 0 }))
    if (mode === 'more-than-counts' && cards.length > 0) {
      cards = [
        ...cards.map((card) => ({
          ...card,
          email: 'petr.maly@external.test',
          names: ['Petr Malý'],
          title: 'Žádost Petra Malého',
        })),
        { ...cards[0], href: 'https://elsewhere.external.test/' },
        { count: 1, href: work, kind: 'unknown-kind' },
      ]
    }
    return Response.json({ cards, note: 'a field the contract does not know' })
  }

  return {
    environment(origin) {
      return Object.fromEntries(
        FAKE_CATALOGUE.flatMap(({ name }) => [
          [`SOURCE_URL_${name.toUpperCase()}`, `${origin}${FAKE_SOURCES_PATH}/${name}`],
          [`SOURCE_SECRET_${name.toUpperCase()}`, FAKE_ENVELOPE_SECRET],
        ]),
      )
    },
    async fetch(input, init) {
      let request = new Request(input, init)
      let { pathname } = new URL(request.url)
      let [name, ...rest] = pathname.slice(FAKE_SOURCES_PATH.length + 1).split('/')
      let isKnown = FAKE_CATALOGUE.some((source) => source.name === name)
      if (!pathname.startsWith(`${FAKE_SOURCES_PATH}/`) || name === undefined || !isKnown) {
        return new Response('Not Found', { status: 404 })
      }
      if (request.method === 'POST' && `/${rest.join('/')}` === WAITING_PATH) {
        return answer(request, name)
      }
      if (request.method === 'GET' && rest.join('/') === 'work') {
        return new Response(`Here the fake source “${name}” would show its work.`, {
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        })
      }
      return new Response('Not Found', { status: 404 })
    },
    modeOf: (name) => modes.get(name) ?? 'answers',
    setMode(name, mode) {
      modes.set(name, mode)
    },
  }
}
