import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createTestBrowser,
  type TestBrowser,
  textOf,
} from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'

import type { Environment } from './environment.server.ts'
import {
  FAKE_ACCOUNTS,
  FAKE_DOMAIN,
  FAKE_GROUPS,
  FAKE_SOURCE_AUDIENCES,
} from './fake-app.server.ts'
import { createFakeSources, FAKE_CATALOGUE } from './fake-sources.server.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import { createPortal, type Portal } from './portal.server.ts'
import { routes } from './routes.ts'

/*
 * The app as the suite drives it: on a database file of its own, the fake Google, the fake
 * membership script and the fake sources of the fake app, with a browser that keeps cookies and
 * follows no redirect.
 */

export const ORIGIN = 'http://127.0.0.1:44410'

export const DOMAIN = FAKE_DOMAIN

/** The first administrator, in every group. */
export const MARIE: FakeAccount = FAKE_ACCOUNTS.administrator
/** In `vsichni@` only. */
export const JANA: FakeAccount = FAKE_ACCOUNTS.member
/** In `sefredaktorstvo@` only. */
export const TOMAS: FakeAccount = FAKE_ACCOUNTS.editor
/** On the domain, in no group. */
export const EVA: FakeAccount = FAKE_ACCOUNTS.outsider
/** Not on the domain. */
export const PETR: FakeAccount = FAKE_ACCOUNTS.personal

export const ENVIRONMENT: Environment = {
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: DOMAIN,
  INITIAL_ADMIN_EMAIL: MARIE.email,
  NODE_ENV: 'test',
}

export type TestApp = Awaited<ReturnType<typeof startTestApp>>

/**
 * What the sources in the mode `slow` wait for: each question is held until `release()`, so a test
 * tells by the questions still held, and by no clock, whether the page waited for an answer.
 */
function holdQuestions() {
  let held = new Set<() => void>()

  return {
    hold(signal: AbortSignal): Promise<void> {
      return new Promise((resolve, reject) => {
        /* The timeout behind `signal` does not keep the process running. Without a timer of its
           own, a page that waits for a held answer would end the suite before the test fails. */
        let keepRunning = setInterval(() => {}, 1000)
        let answer = () => {
          clearInterval(keepRunning)
          resolve()
        }
        held.add(answer)
        signal.addEventListener('abort', () => {
          clearInterval(keepRunning)
          held.delete(answer)
          reject(signal.reason)
        })
      })
    },
    release(): number {
      let { size } = held
      for (let answer of held) answer()
      held.clear()
      return size
    },
  }
}

/** Starts the app on a temporary database; `close()` removes it. */
export async function startTestApp(prefix: string) {
  let directory = await mkdtemp(join(tmpdir(), `portal-${prefix}-`))
  let databaseFile = join(directory, 'portal.sqlite')
  let google = createFakeGoogle(MARIE)
  let membership = createFakeMembership(FAKE_GROUPS)
  let calls: { email: string; group: string }[] = []
  let questions = holdQuestions()
  let sources = createFakeSources({
    audiences: FAKE_SOURCE_AUDIENCES,
    waitWhenSlow: questions.hold,
  })
  let app: Portal = await createPortal(
    { ...ENVIRONMENT, ...sources.environment(ORIGIN), DATABASE_PATH: databaseFile },
    {
      checkMembership: (email, group) => {
        calls.push({ email, group })
        return membership.check(email, group)
      },
      fakeGoogle: google,
      fetchSource: sources.fetch,
      sources: FAKE_CATALOGUE,
    },
  )

  return {
    app,
    browser: () => browserOf(app, google),
    /** Every question the app put to the membership script, in order. */
    calls,
    async close() {
      await app.close()
      await rm(directory, { force: true, recursive: true })
    },
    databaseFile,
    google,
    membership,
    /**
     * Lets the sources in the mode `slow` answer. Returns how many questions were still held, none
     * of which Portál had given up.
     */
    releaseSlowSources: questions.release,
    /** The fake sources, each answering with its cards until a test switches its mode. */
    sources,
  }
}

/** A browser with a cookie jar, following no redirect, that signs in through the fake Google. */
export function browserOf(app: Portal, google: ReturnType<typeof createFakeGoogle>): TestBrowser {
  return createTestBrowser({
    fetch: (request) => app.fetch(request),
    origin: ORIGIN,
    signIn: { google, page: routes.signIn.href(), start: routes.google.start.href() },
  })
}

export { textOf }
