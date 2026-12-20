import { now } from '../domain/time.ts'
import { type AskRequestStatus, createRequestStatus } from './request-status.server.ts'

/** How the fake Žádosti answers: a request waits since `since`, none waits, or no answer comes. */
export type FakeRequestStatusMode = 'none' | 'pending' | 'silent'

/** No deployment's secret: the fake reads no signature. */
const FAKE_SECRET = 'fake-status-secret-of-no-deployment'

/**
 * A response that comes only as the caller giving up. The timer stands for the open connection: the
 * limit of `AbortSignal.timeout` alone would not keep the process running.
 */
export function neverAnswer(signal?: AbortSignal | null): Promise<never> {
  return new Promise((_resolve, reject) => {
    let connection = setInterval(() => {}, 1000)
    signal?.addEventListener('abort', () => {
      clearInterval(connection)
      reject(signal.reason)
    })
  })
}

/**
 * Žádosti for the suite and the fake app: the app's own client over a transport that answers as the
 * mode says, so a silent Žádosti costs a page the real limit. Switching the mode starts the client
 * anew, without the pause after the last failure, so the next page shows the switch.
 */
export function createFakeRequestStatus() {
  let mode: FakeRequestStatusMode = 'none'
  let since = '2026-11-23'
  let asked: string[] = []
  let client = createClient()

  function createClient(): AskRequestStatus {
    return createRequestStatus({
      fetch: async (_input, init) => {
        let { payload } = JSON.parse(String(init?.body)) as { payload: string }
        asked.push((JSON.parse(payload) as { email: string }).email)
        if (mode === 'silent') {
          return neverAnswer(init?.signal)
        }
        return Response.json(
          mode === 'pending' ? { ok: true, pending: true, since } : { ok: true, pending: false },
        )
      },
      now,
      origin: 'http://zadosti.vednemesicnik.test',
      secret: FAKE_SECRET,
    })
  }

  return {
    ask: ((email) => client(email)) satisfies AskRequestStatus,
    /** Every address the app asked about, in order. */
    asked,
    get mode() {
      return mode
    },
    setMode(next: FakeRequestStatusMode, day = since) {
      mode = next
      since = day
      client = createClient()
    },
    get since() {
      return since
    },
  }
}

export type FakeRequestStatus = ReturnType<typeof createFakeRequestStatus>
