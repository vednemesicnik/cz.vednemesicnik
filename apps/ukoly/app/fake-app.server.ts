import type { Database } from 'remix/data-table'
import { html } from 'remix/html-template'
import { choiceList, fakeControlsPage } from '@vednemesicnik/server-kit/fake-controls.server.ts'
import { FAKE_ENVELOPE_SECRET } from '@vednemesicnik/server-kit/fake-envelope-secret.ts'
import {
  createFakeGoogle,
  FAKE_GOOGLE_SESSIONS,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'

import type { Environment } from './environment.server.ts'
import { FAKE_ACCOUNTS, FAKE_DOMAIN, FAKE_GROUPS } from './fake-people.ts'
import { routes } from './routes.ts'
import { FAKE_FOUNDER, seedBoards } from './seed-boards.server.ts'
import {
  LONG_ARCHIVE,
  LONG_BACKLOG,
  seedTasks,
  SPOLEK_TASKS,
  WEB_TASKS,
} from './seed-tasks.server.ts'
import { createUkoly, type Ukoly } from './ukoly.server.ts'

/*
 * The app on a `:memory:` database, for trying the pages in a browser (`pnpm app:fake`), with a
 * page of controls under `/_fake` that exists only here: `createAppRouter()` knows nothing of it,
 * and nothing in this file is reachable from `createUkoly`. A fake of what the app calls has its
 * switches on this page: the Google sign-in and the group-membership script.
 */

export const CONTROLS_PATH = '/_fake'

type AnswerKey = keyof typeof FAKE_ACCOUNTS | 'fail'

const ANSWERS: readonly { key: AnswerKey; label: string }[] = [
  {
    key: 'administrator',
    label: `${FAKE_ACCOUNTS.administrator.email} (an administrator, not in sefredaktorstvo@)`,
  },
  { key: 'member', label: `${FAKE_ACCOUNTS.member.email} (in vsichni@, redakce@ and web@)` },
  { key: 'editor', label: `${FAKE_ACCOUNTS.editor.email} (in vsichni@ and sefredaktorstvo@)` },
  { key: 'outsider', label: `${FAKE_ACCOUNTS.outsider.email} (on the domain, in no group)` },
  { key: 'personal', label: `${FAKE_ACCOUNTS.personal.email} (not on the domain)` },
  { key: 'fail', label: 'Google fails (the return does not finish)' },
]

type MembershipKey = 'answers' | 'partly' | 'unavailable' | 'unknown-group'

const MEMBERSHIP: readonly { key: MembershipKey; label: string }[] = [
  { key: 'answers', label: 'Answers as its groups say; grafika@ is no longer in allowedGroups' },
  { key: 'partly', label: 'Does not answer about sefredaktorstvo@ alone' },
  { key: 'unavailable', label: 'Does not answer (unavailable)' },
  { key: 'unknown-group', label: 'Knows no group (none in allowedGroups)' },
]

export type FakeApp = {
  /** The controls and the app's first page, as absolute addresses. */
  addresses(): { app: string; controls: string }
  close(): Promise<void>
  /** The controls under `/_fake`; everything else is the app's. */
  fetch(request: Request): Promise<Response>
}

type GoogleSessionKey = (typeof FAKE_GOOGLE_SESSIONS)[number]['key']

function controlsPage(
  current: AnswerKey,
  googleSession: GoogleSessionKey,
  membership: MembershipKey,
  origin: string,
): Response {
  let groups = Object.entries(FAKE_GROUPS).map(
    ([email, { members, name }]) =>
      html`<li><code>${email}</code> (${name}): ${members.join(', ') || 'nobody'}</li>`,
  )
  /* `seedBoards` and `SPOLEK_TASKS` fill the board first, so its tasks have these numbers. */
  let taskLinks = SPOLEK_TASKS.map(
    ({ title }, index) =>
      html`<a
        href="${routes.tasks.show.href({ key: 'spolek', number: String(index + 1) })}"
        title="${title}"
        >#${index + 1}</a
      > `,
  )
  return fakeControlsPage(
    'Úkoly',
    html`<h1>Úkoly on fakes</h1>
      <p>A database in memory, gone when the process stops.</p>
      <section>
        <h2>Google sign-in</h2>
        <p>What <em>Přihlásit se přes Google</em> comes back with.</p>
        <ul>
          ${choiceList(`${CONTROLS_PATH}/google`, 'as', ANSWERS, current)}
        </ul>
        <h3>Google session</h3>
        <p>
          What a request without a session meets when it goes to Google silently, as from another
          app. Once tried, it is not tried again for 10 minutes, nor after <em>Odhlásit se</em>.
        </p>
        <ul>
          ${choiceList(`${CONTROLS_PATH}/google-session`, 'as', FAKE_GOOGLE_SESSIONS, googleSession)}
        </ul>
      </section>
      <section>
        <h2>Group-membership script</h2>
        <p>
          The groups it knows; any other answers <code>unknown-group</code>, as one missing from its
          <code>allowedGroups</code>. Úkoly keeps an answer 10 minutes, asked again in the
          background from 5 on, and a failure 1 minute, so switch it before an account's first
          sign-in.
        </p>
        <ul>
          ${groups}
        </ul>
        <ul>
          ${choiceList(`${CONTROLS_PATH}/membership`, 'mode', MEMBERSHIP, membership)}
        </ul>
      </section>
      <section>
        <h2>Portál</h2>
        <p>
          Portál's fake asks this app for its two cards when it is started with
          <code>SOURCE_URL_UKOLY=${origin} pnpm portal:app:fake</code>. Its Marie, Jana, Tomáš and
          Eva are the ones above, and nobody has to sign in here first.
        </p>
      </section>
      <section>
        <h2>Pages</h2>
        <p>
          <a href="${routes.signIn.href()}">Sign in</a> ·
          <a href="${routes.home.href()}">The overview</a> ·
          <a href="${routes.my.href()}">My tasks</a> ·
          <a href="${routes.board.href({ key: 'spolek' })}">A board</a> ·
          <a href="${routes.tasks.add.href({ key: 'spolek' })}">A new task</a> · its tasks
          ${taskLinks} ·
          <a href="${routes.settings.index.href()}">Settings</a>
        </p>
      </section>`,
  )
}

function answerOf(key: AnswerKey): FakeAccount | Error {
  return key === 'fail' ? new Error('the fake Google is failing') : FAKE_ACCOUNTS[key]
}

/** The key a control sent, when it is one of its own. */
async function sentKey<Key extends string>(
  request: Request,
  name: string,
  options: readonly { key: Key }[],
): Promise<Key | null> {
  let sent = (await request.formData()).get(name)
  return options.find(({ key }) => key === sent)?.key ?? null
}

/**
 * Starts the app on the variables given, with its database in memory whatever `DATABASE_PATH`
 * says and its boards and tasks in it, the fake Google signing in as an administrator and the fake script
 * answering by its groups until the controls say otherwise, and the controls in front of it.
 */
export async function createFakeApp(environment: Environment): Promise<FakeApp> {
  let current: AnswerKey = 'administrator'
  let membershipKey: MembershipKey = 'answers'
  let google = createFakeGoogle(answerOf(current))
  let membership = createFakeMembership(FAKE_GROUPS)
  let origin = environment.APP_ORIGIN ?? 'http://127.0.0.1'
  let database: Database | undefined
  let app: Ukoly = await createUkoly(
    {
      /* Portál's fake signs its question of what waits with the same secret. */
      SOURCE_SECRET_PORTAL: FAKE_ENVELOPE_SECRET,
      ...environment,
      AUTHORIZED_DOMAIN: FAKE_DOMAIN,
      DATABASE_PATH: ':memory:',
      INITIAL_ADMIN_EMAIL: FAKE_FOUNDER.email,
    },
    {
      checkMembership: membership.check,
      fakeGoogle: google,
      lendDatabase: (lent) => {
        database = lent
      },
    },
  )
  try {
    await seedBoards({
      fetch: (request) => app.fetch(request),
      fill: async () => {
        await seedTasks(database!, 'spolek', [...SPOLEK_TASKS, ...LONG_BACKLOG, ...LONG_ARCHIVE])
        await seedTasks(database!, 'sefredakce', SPOLEK_TASKS.slice(4, 5))
        await seedTasks(database!, 'redakce', SPOLEK_TASKS.slice(0, 6))
        await seedTasks(database!, 'web', WEB_TASKS)
      },
      google,
      membership,
      origin,
    })
  } catch (error) {
    await app.close()
    throw error
  }
  google.answerAs(answerOf(current))

  /** Switches what a control names, or returns `false` for a choice it does not have. */
  async function change(control: string, request: Request): Promise<boolean> {
    if (control === 'google') {
      let chosen = await sentKey(request, 'as', ANSWERS)
      if (chosen === null) return false
      current = chosen
      google.answerAs(answerOf(chosen))
      return true
    }
    if (control === 'google-session') {
      let chosen = await sentKey(request, 'as', FAKE_GOOGLE_SESSIONS)
      if (chosen !== null) google.answerSilentlyAs(chosen)
      return chosen !== null
    }
    let chosen = await sentKey(request, 'mode', MEMBERSHIP)
    if (chosen === null) return false
    membershipKey = chosen
    membership.setMode(chosen === 'partly' ? 'answers' : chosen)
    membership.setGroupMode(
      `sefredaktorstvo@${FAKE_DOMAIN}`,
      chosen === 'partly' ? 'unavailable' : null,
    )
    return true
  }

  return {
    addresses: () => ({
      app: new URL(routes.home.href(), origin).href,
      controls: new URL(CONTROLS_PATH, origin).href,
    }),
    close: () => app.close(),
    async fetch(request) {
      let { pathname } = new URL(request.url)
      if (pathname === CONTROLS_PATH) {
        let session = google.googleSession()
        return controlsPage(
          current,
          session instanceof Error ? 'login_required' : session,
          membershipKey,
          origin,
        )
      }
      if (!pathname.startsWith(`${CONTROLS_PATH}/`)) return app.fetch(request)

      let control = pathname.slice(CONTROLS_PATH.length + 1)
      if (
        request.method !== 'POST' ||
        !['google', 'google-session', 'membership'].includes(control)
      ) {
        return new Response('Not Found', { status: 404 })
      }
      return (await change(control, request))
        ? new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
        : new Response('Unknown choice', { status: 400 })
    },
  }
}
