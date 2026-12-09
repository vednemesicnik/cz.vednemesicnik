import { fakeControlsPage } from '@vednemesicnik/server-kit/fake-controls.server.ts'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { html } from 'remix/html-template'

import type { Environment } from './environment.server.ts'
import {
  createFakeMembership,
  type FakeGroup,
  type FakeMembership,
  type FakeMembershipMode,
} from './fake-membership.server.ts'
import { routes } from './routes.ts'
import { createSchuzky, type Schuzky } from './schuzky.server.ts'

/*
 * The app on a `:memory:` database, for trying the pages in a browser (`pnpm app:fake`), with a
 * page of controls under `/_fake` that exists only here: `createAppRouter()` knows nothing of it,
 * and nothing in this file is reachable from `createSchuzky`. Each fake of what the app calls has
 * its switches on this page: so far the Google sign-in and the membership service. Calendar,
 * People, Groups and the mail service join it with the issues that make the app call them.
 */

export const CONTROLS_PATH = '/_fake'

/** The domain of the fake deployment. */
export const FAKE_DOMAIN = 'vednemesicnik.test'

/** Who the fake Google can come back as, by the key the controls send. */
export const FAKE_ACCOUNTS = {
  administrator: {
    email: 'marie.horakova@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Marie Horáková',
  },
  organiser: {
    email: 'jakub.novak@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Jakub Novák',
  },
  member: {
    email: 'eva.mala@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Eva Malá',
  },
  personal: { email: 'petr.maly@external.test', hostedDomain: null, name: 'Petr Malý' },
} satisfies Record<string, FakeAccount>

/** The groups the fake membership service knows, to be listed in Settings by hand. */
export const FAKE_GROUPS: Readonly<Record<string, FakeGroup>> = {
  'vybor@vednemesicnik.test': {
    members: [FAKE_ACCOUNTS.organiser.email],
    name: 'Výbor spolku',
  },
  'sefredakce@vednemesicnik.test': {
    members: [FAKE_ACCOUNTS.administrator.email],
    name: 'Šéfredakce',
  },
  'redakcni-rada@vednemesicnik.test': { members: [], name: null },
}

type AnswerKey = keyof typeof FAKE_ACCOUNTS | 'fail'

const ANSWERS: readonly { key: AnswerKey; label: string }[] = [
  {
    key: 'administrator',
    label: `${FAKE_ACCOUNTS.administrator.email} (the first administrator)`,
  },
  {
    key: 'organiser',
    label: `${FAKE_ACCOUNTS.organiser.email} (on the domain, in Výbor spolku)`,
  },
  { key: 'member', label: `${FAKE_ACCOUNTS.member.email} (on the domain, in no group)` },
  { key: 'personal', label: `${FAKE_ACCOUNTS.personal.email} (a Gmail, not on the domain)` },
  { key: 'fail', label: 'Google fails (the return does not finish)' },
]

const MODES: readonly { key: FakeMembershipMode; label: string }[] = [
  { key: 'answers', label: 'Answers as the groups below say' },
  { key: 'unavailable', label: 'Does not answer (unavailable)' },
  { key: 'unknown-group', label: 'Knows no group (unknown-group)' },
]

export type FakeApp = {
  /** The controls and the app's first page, as absolute addresses. */
  addresses(): { app: string; controls: string }
  close(): Promise<void>
  /** The controls under `/_fake`; everything else is the app's. */
  fetch(request: Request): Promise<Response>
}

function choiceList<Key extends string>(
  action: string,
  name: string,
  choices: readonly { key: Key; label: string }[],
  current: Key,
) {
  return choices.map(
    ({ key, label }) =>
      html`<li>
        <form method="post" action="${action}">
          <input type="hidden" name="${name}" value="${key}" />
          <button type="submit" ${key === current ? html`disabled` : ''}>${label}</button>
          ${key === current ? html`<strong>← now</strong>` : ''}
        </form>
      </li>`,
  )
}

function controlsPage(current: AnswerKey, membership: FakeMembership): Response {
  let groups = Object.entries(FAKE_GROUPS).map(
    ([email, group]) =>
      html`<li>
        <code>${email}</code>${group.name === null ? ' (no name)' : html` — ${group.name}`}:
        ${group.members.length === 0 ? 'nobody' : group.members.join(', ')}
      </li>`,
  )
  return fakeControlsPage(
    'Schůzky',
    html`<h1>Schůzky on fakes</h1>
      <p>A database in memory, gone when the process stops.</p>
      <p><a href="${routes.home.href()}">Open the app</a></p>
      <section>
        <h2>Google sign-in</h2>
        <p>What <em>Přihlásit se přes Google</em> comes back with next.</p>
        <ul>
          ${choiceList(`${CONTROLS_PATH}/google`, 'as', ANSWERS, current)}
        </ul>
      </section>
      <section>
        <h2>Group membership</h2>
        <p>
          What <code>SCRIPT__Auth__Group_Membership</code> answers, when a group is added in
          Settings and when the app asks who may create meetings. An answer is kept 10 minutes in
          the session, a "don't know" 1 minute: sign in again to ask at once.
        </p>
        <ul>
          ${choiceList(`${CONTROLS_PATH}/membership`, 'mode', MODES, membership.mode)}
        </ul>
        <h3>The groups it knows</h3>
        <ul>
          ${groups}
        </ul>
        <p>Any other address is a group it does not know (<code>unknown-group</code>).</p>
      </section>`,
  )
}

/** The form's one field, or `''`. */
async function formField(request: Request, name: string): Promise<string> {
  let value = (await request.formData()).get(name)
  return typeof value === 'string' ? value : ''
}

function backToControls(): Response {
  return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
}

/**
 * Starts the app on the variables given, with its database in memory whatever `DATABASE_PATH`
 * says, a fake Google, a fake membership service and the controls in front of it. The first
 * administrator is Marie Horáková, on the fake domain.
 */
export async function createFakeApp(environment: Environment): Promise<FakeApp> {
  let current: AnswerKey = 'administrator'
  let google = createFakeGoogle(FAKE_ACCOUNTS.administrator)
  let membership = createFakeMembership(FAKE_GROUPS)
  let app: Schuzky = await createSchuzky(
    {
      AUTHORIZED_DOMAIN: FAKE_DOMAIN,
      INITIAL_ADMIN_EMAIL: FAKE_ACCOUNTS.administrator.email,
      ...environment,
      DATABASE_PATH: ':memory:',
    },
    { checkMembership: membership.check, fakeGoogle: google },
  )
  let origin = environment.APP_ORIGIN ?? 'http://127.0.0.1'

  return {
    addresses: () => ({
      app: new URL(routes.home.href(), origin).href,
      controls: new URL(CONTROLS_PATH, origin).href,
    }),
    close: () => app.close(),
    async fetch(request) {
      let { pathname } = new URL(request.url)
      if (pathname === CONTROLS_PATH) return controlsPage(current, membership)

      if (pathname === `${CONTROLS_PATH}/google` && request.method === 'POST') {
        let key = await formField(request, 'as')
        let answer = ANSWERS.find((candidate) => candidate.key === key)
        if (answer !== undefined) {
          current = answer.key
          google.answerAs(
            answer.key === 'fail'
              ? new Error('The fake Google failed on purpose')
              : FAKE_ACCOUNTS[answer.key],
          )
        }
        return backToControls()
      }

      if (pathname === `${CONTROLS_PATH}/membership` && request.method === 'POST') {
        let key = await formField(request, 'mode')
        let mode = MODES.find((candidate) => candidate.key === key)
        if (mode !== undefined) membership.setMode(mode.key)
        return backToControls()
      }

      if (pathname.startsWith(`${CONTROLS_PATH}/`)) {
        return new Response('Not Found', { status: 404 })
      }
      return app.fetch(request)
    },
  }
}
