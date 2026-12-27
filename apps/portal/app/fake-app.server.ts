import { fakeControlsPage } from '@vednemesicnik/server-kit/fake-controls.server.ts'
import {
  createFakeGoogle,
  FAKE_GOOGLE_SESSIONS,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { html } from 'remix/html-template'

import type { Environment } from './environment.server.ts'
import {
  createFakeMembership,
  type FakeMembershipMode,
} from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import {
  createFakeSources,
  FAKE_CATALOGUE,
  FAKE_SOURCE_MODES,
  FAKE_SOURCES_PATH,
  type FakeSourceMode,
  type FakeSources,
} from './fake-sources.server.ts'
import { routes } from './routes.ts'
import { createPortal, type Portal } from './portal.server.ts'

/*
 * The app on a `:memory:` database, for trying the pages in a browser (`pnpm app:fake`), with a
 * page of controls under `/_fake` that exists only here: `createAppRouter()` knows nothing of it,
 * and nothing in this file is reachable from `createPortal`. Each fake of what the app calls has
 * its switches on this page: the Google sign-in, the group-membership script and the sources.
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
  member: {
    email: 'jana.novakova@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Jana Nováková',
  },
  editor: {
    email: 'tomas.dvorak@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Tomáš Dvořák',
  },
  outsider: { email: 'eva.mala@vednemesicnik.test', hostedDomain: FAKE_DOMAIN, name: 'Eva Malá' },
  personal: { email: 'petr.svoboda@external.test', hostedDomain: null, name: 'Petr Svoboda' },
} satisfies Record<string, FakeAccount>

/** The groups the fake membership script knows, and who is in each. */
export const FAKE_GROUPS = {
  'sefredaktorstvo@vednemesicnik.test': {
    members: [FAKE_ACCOUNTS.administrator.email, FAKE_ACCOUNTS.editor.email],
    name: 'Šéfredaktorstvo',
  },
  'vsichni@vednemesicnik.test': {
    members: [FAKE_ACCOUNTS.administrator.email, FAKE_ACCOUNTS.member.email],
    name: 'Všichni členové spolku',
  },
  'vybor@vednemesicnik.test': { members: [FAKE_ACCOUNTS.administrator.email], name: 'Výbor' },
}

/**
 * Whom each fake source has something for, as a real one decides by its own rules: the
 * administrator everywhere, a member of the association their tasks, the editor-in-chief the
 * issue and the sheet's queues (`11c`); Eva Malá nothing.
 */
export const FAKE_SOURCE_AUDIENCES: Record<string, readonly string[]> = {
  publikace: [FAKE_ACCOUNTS.administrator.email, FAKE_ACCOUNTS.editor.email],
  schuzky: [FAKE_ACCOUNTS.administrator.email, FAKE_ACCOUNTS.member.email],
  tabulka: [FAKE_ACCOUNTS.administrator.email, FAKE_ACCOUNTS.editor.email],
  zadosti: [FAKE_ACCOUNTS.administrator.email],
  ukoly: [FAKE_ACCOUNTS.administrator.email, FAKE_ACCOUNTS.member.email],
}

type AnswerKey = keyof typeof FAKE_ACCOUNTS | 'fail'

const ANSWERS: readonly { key: AnswerKey; label: string }[] = [
  {
    key: 'administrator',
    label: `${FAKE_ACCOUNTS.administrator.email} (the administrator, in every group)`,
  },
  { key: 'member', label: `${FAKE_ACCOUNTS.member.email} (in vsichni@)` },
  { key: 'editor', label: `${FAKE_ACCOUNTS.editor.email} (in sefredaktorstvo@ only)` },
  { key: 'outsider', label: `${FAKE_ACCOUNTS.outsider.email} (on the domain, in no group)` },
  { key: 'personal', label: `${FAKE_ACCOUNTS.personal.email} (not on the domain)` },
  { key: 'fail', label: 'Google fails (the return does not finish)' },
]

const MODES: readonly { key: FakeMembershipMode; label: string }[] = [
  { key: 'answers', label: 'Answers as its groups say' },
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

function choices<Key extends string>(
  action: string,
  name: string,
  options: readonly { key: Key; label: string }[],
  current: Key,
) {
  return options.map(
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

/**
 * The sources the variables point away from the fake ones, such as a running Publikace's fake, by
 * name: `SOURCE_URL_PUBLIKACE=http://127.0.0.1:44110 pnpm app:fake` asks that app instead,
 * `SOURCE_URL_SCHUZKY=http://127.0.0.1:44310` a running Schůzky's and
 * `SOURCE_URL_UKOLY=http://127.0.0.1:44510` a running Úkoly's.
 */
function sourcesElsewhere(environment: Environment, origin: string): Map<string, string> {
  let own = `${origin}${FAKE_SOURCES_PATH}/`
  return new Map(
    FAKE_CATALOGUE.flatMap(({ name }) => {
      let url = environment[`SOURCE_URL_${name.toUpperCase()}`]
      return url === undefined || url === '' || url.startsWith(own) ? [] : [[name, url]]
    }),
  )
}

function sourceRows(sources: FakeSources, elsewhere: ReadonlyMap<string, string>) {
  return FAKE_CATALOGUE.map(({ label, name }) => {
    let url = elsewhere.get(name)
    return html`<h3>${label} (<code>${name}</code>)</h3>
      ${
        url === undefined
          ? html`<ul>
              ${choices(`${CONTROLS_PATH}/sources/${name}`, 'mode', FAKE_SOURCE_MODES, sources.modeOf(name))}
            </ul>`
          : html`<p>Answered by the app at <code>${url}</code>, not by a fake.</p>`
      }`
  })
}

function controlsPage(
  current: AnswerKey,
  googleSession: (typeof FAKE_GOOGLE_SESSIONS)[number]['key'],
  mode: FakeMembershipMode,
  sources: FakeSources,
  elsewhere: ReadonlyMap<string, string>,
): Response {
  let groups = Object.entries(FAKE_GROUPS).map(
    ([email, group]) =>
      html`<li><code>${email}</code> (${group.name}): ${group.members.join(', ')}</li>`,
  )
  return fakeControlsPage(
    'Portál',
    html`<h1>Portál on fakes</h1>
      <p>A database in memory, gone when the process stops.</p>
      <section>
        <h2>Google sign-in</h2>
        <p>
          What <em>Přihlásit se přes Google</em> comes back with. The first administrator is
          ${FAKE_ACCOUNTS.administrator.email}.
        </p>
        <ul>
          ${choices(`${CONTROLS_PATH}/google`, 'as', ANSWERS, current)}
        </ul>
        <h3>Google session</h3>
        <p>
          What a request without a session meets when it goes to Google silently, as from another
          app. Once tried, it is not tried again for 10 minutes, nor after <em>Odhlásit se</em>.
        </p>
        <ul>
          ${choices(`${CONTROLS_PATH}/google-session`, 'as', FAKE_GOOGLE_SESSIONS, googleSession)}
        </ul>
      </section>
      <section>
        <h2>Group-membership script</h2>
        <p>
          The groups it knows; any other answers <code>unknown-group</code>, as one missing from its
          <code>allowedGroups</code>. Portál keeps an answer 10 minutes, asked again in the
          background from 5 on, and a failure 1 minute.
        </p>
        <ul>
          ${groups}
        </ul>
        <ul>
          ${choices(`${CONTROLS_PATH}/membership`, 'mode', MODES, mode)}
        </ul>
      </section>
      <section>
        <h2>Sources</h2>
        <p>
          What each source answers Portál for any address, under
          <code>${FAKE_SOURCES_PATH}/&lt;name&gt;</code>. Portál keeps the last answer: a source in
          the process is shown again for 30 seconds without asking, the sheet for 5 minutes, and one
          that did not answer is asked again after a minute.
        </p>
        ${sourceRows(sources, elsewhere)}
      </section>
      <section>
        <h2>Pages</h2>
        <p>
          <a href="${routes.signIn.href()}">Sign in</a> ·
          <a href="${routes.home.href()}">The overview</a> ·
          <a href="${routes.links.index.href()}">Links</a> ·
          <a href="${routes.settings.index.href()}">Settings</a>
        </p>
      </section>`,
  )
}

function answerOf(key: AnswerKey): FakeAccount | Error {
  return key === 'fail' ? new Error('the fake Google is failing') : FAKE_ACCOUNTS[key]
}

function isOneOf<Key extends string>(
  options: readonly { key: Key }[],
  value: unknown,
): value is Key {
  return options.some((option) => option.key === value)
}

function backToControls(): Response {
  return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
}

/**
 * Starts the app on the variables given, with its database in memory whatever `DATABASE_PATH`
 * says, the fake Google signing in as the administrator and the fake script answering by its
 * groups until the controls say otherwise, and the controls in front of it.
 */
export async function createFakeApp(
  environment: Environment,
  options: { fetch?: typeof fetch } = {},
): Promise<FakeApp> {
  let current: AnswerKey = 'administrator'
  let google = createFakeGoogle(answerOf(current))
  let membership = createFakeMembership(FAKE_GROUPS)
  let sources = createFakeSources({ audiences: FAKE_SOURCE_AUDIENCES })
  let origin = environment.APP_ORIGIN ?? 'http://127.0.0.1'
  let elsewhere = sourcesElsewhere(environment, origin)
  let send = options.fetch ?? globalThis.fetch
  /* A fake source answers in this process; one pointed elsewhere is asked there, still signed
     with the fakes' shared secret, which that app's fake checks. */
  let fetchSource: typeof fetch = (input, init) => {
    let url = input instanceof Request ? input.url : String(input)
    return url.startsWith(`${origin}${FAKE_SOURCES_PATH}/`)
      ? sources.fetch(input, init)
      : send(input, init)
  }
  let app: Portal = await createPortal(
    {
      AUTHORIZED_DOMAIN: FAKE_DOMAIN,
      INITIAL_ADMIN_EMAIL: FAKE_ACCOUNTS.administrator.email,
      ...sources.environment(origin),
      ...environment,
      DATABASE_PATH: ':memory:',
    },
    {
      checkMembership: membership.check,
      fakeGoogle: google,
      fetchSource,
      sources: FAKE_CATALOGUE,
    },
  )

  return {
    addresses: () => ({
      app: new URL(routes.home.href(), origin).href,
      controls: new URL(CONTROLS_PATH, origin).href,
    }),
    close: () => app.close(),
    async fetch(request) {
      let { pathname } = new URL(request.url)
      if (pathname === CONTROLS_PATH) {
        let googleSession = google.googleSession()
        return controlsPage(
          current,
          googleSession instanceof Error ? 'login_required' : googleSession,
          membership.mode,
          sources,
          elsewhere,
        )
      }
      if (pathname === `${CONTROLS_PATH}/google` && request.method === 'POST') {
        let chosen = (await request.formData()).get('as')
        if (!isOneOf(ANSWERS, chosen)) return new Response('Unknown answer', { status: 400 })
        current = chosen
        google.answerAs(answerOf(chosen))
        return backToControls()
      }
      if (pathname === `${CONTROLS_PATH}/google-session` && request.method === 'POST') {
        let chosen = (await request.formData()).get('as')
        if (!isOneOf(FAKE_GOOGLE_SESSIONS, chosen)) {
          return new Response('Unknown session', { status: 400 })
        }
        google.answerSilentlyAs(chosen)
        return backToControls()
      }
      if (pathname === `${CONTROLS_PATH}/membership` && request.method === 'POST') {
        let chosen = (await request.formData()).get('mode')
        if (!isOneOf(MODES, chosen)) return new Response('Unknown mode', { status: 400 })
        membership.setMode(chosen)
        return backToControls()
      }
      let sourceName = pathname.match(/^\/_fake\/sources\/([a-z0-9]+)$/)?.[1]
      if (sourceName !== undefined && request.method === 'POST') {
        let chosen = (await request.formData()).get('mode')
        let isKnown = FAKE_CATALOGUE.some((source) => source.name === sourceName)
        if (!isKnown || !isOneOf<FakeSourceMode>(FAKE_SOURCE_MODES, chosen)) {
          return new Response('Unknown source or mode', { status: 400 })
        }
        sources.setMode(sourceName, chosen)
        return backToControls()
      }
      if (pathname.startsWith(`${FAKE_SOURCES_PATH}/`)) return sources.fetch(request)
      if (pathname.startsWith(`${CONTROLS_PATH}/`)) {
        return new Response('Not Found', { status: 404 })
      }
      return app.fetch(request)
    },
  }
}
