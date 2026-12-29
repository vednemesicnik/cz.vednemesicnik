import { fakeControlsPage } from '@vednemesicnik/server-kit/fake-controls.server.ts'
import { FAKE_ENVELOPE_SECRET } from '@vednemesicnik/server-kit/fake-envelope-secret.ts'
import {
  createFakeGoogle,
  FAKE_GOOGLE_SESSIONS,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import {
  createFakeMembership,
  type FakeGroup,
  type FakeMembership,
  type FakeMembershipMode,
} from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import {
  createFakeJobControls,
  type FakeJobControls,
} from '@vednemesicnik/server-kit/jobs/fake-job-controls.server.ts'
import { html } from 'remix/html-template'

import {
  createFakeRequestStatus,
  type FakeRequestStatus,
} from './accounts/fake-request-status.server.ts'
import type { FakeConsent } from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'
import { createFakeAccountConsent } from './fake-account-consent.server.ts'
import { createFakeCalendar, type FakeCalendar } from './calendar/fake-calendar.server.ts'
import { createFakeCalendars, type FakeCalendars } from './calendar/fake-calendars.server.ts'
import {
  createFakeDirectory,
  FAKE_DIRECTORY,
  FAKE_INVITABLE_GROUPS,
  type FakeDirectory,
  type FakeDirectoryMode,
} from './directory/fake-directory.server.ts'
import type { Environment } from './environment.server.ts'
import { accountsSection, changeAccounts } from './fake-accounts-controls.server.ts'
import {
  appAccountSection,
  changeAppAccount,
} from '@vednemesicnik/server-kit/app-account/fake-consent-controls.server.ts'
import { calendarSection, changeCalendar } from './fake-calendar-controls.server.ts'
import {
  changeSharedCalendars,
  SHARED_CALENDARS_PATH,
  sharedCalendarsSection,
} from './fake-calendars-controls.server.ts'
import { choiceList } from '@vednemesicnik/server-kit/fake-controls.server.ts'
import { backToControls, CONTROLS_PATH } from './fake-controls.server.ts'
import { changeMail, mailSection, shownMail } from './fake-mail-controls.server.ts'
import { type JobKey, JOBS } from './jobs/jobs.ts'
import { createFakeNotices, type FakeNotices } from './mail/fake-notices.server.ts'
import { routes } from './routes.ts'
import { createSchuzky, type Schuzky } from './schuzky.server.ts'

/*
 * The app on a `:memory:` database, for trying the pages in a browser (`pnpm app:fake`), with a
 * page of controls under `/_fake` that exists only here: `createAppRouter()` knows nothing of it,
 * and nothing in this file is reachable from `createSchuzky`. Each fake of what the app calls has
 * its switches on this page: the Google sign-in, the consent for the app's account, the membership service, the directory, the mail
 * line, the calendars shared with the account, the association's and everybody's own, and Žádosti; and the background jobs.
 */

export { CONTROLS_PATH } from './fake-controls.server.ts'

const JOBS_EXAMPLE =
  'a meeting whose voting ends in five days is reminded of it four days later. Two failures in a row put the banner over the administrators’ screens.'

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

const DIRECTORY_MODES: readonly { key: FakeDirectoryMode; label: string }[] = [
  { key: 'answers', label: 'Answers as the people and groups below say' },
  { key: 'answers-late', label: 'Answers the same after 4 seconds' },
  { key: 'unavailable', label: 'Does not answer (unavailable)' },
]

export type FakeApp = {
  /** The controls and the app's first page, as absolute addresses. */
  addresses(): { app: string; controls: string }
  close(): Promise<void>
  /** The controls under `/_fake`; everything else is the app's. */
  fetch(request: Request): Promise<Response>
}

function directorySection(directory: FakeDirectory) {
  let allowed = new Set(FAKE_INVITABLE_GROUPS.map((group) => group.email))
  let groups = Object.entries(FAKE_DIRECTORY.groups).map(
    ([email, group]) =>
      html`<li>
        <code>${email}</code>${group.name === null ? '' : html` — ${group.name}`}
        ${group.isClosed === true ? html`<strong>(hides its members from the domain)</strong>` : ''}
        ${allowed.has(email) ? html`<strong>(may be invited at start)</strong>` : ''}:
        ${group.members.join(', ')}
      </li>`,
  )
  let people = FAKE_DIRECTORY.people.map(
    (person) => html`<li><code>${person.email}</code> — ${person.name ?? '(no name)'}</li>`,
  )
  return html`<section>
    <h2>Directory</h2>
    <p>
      What the invitee search of <em>Nová schůzka</em> finds and how a group expands when a meeting
      is saved, and which groups <em>Nastavení</em> lets an administrator add. Only the groups on
      the list in Settings are offered; some are on it from the start. Any address that is not below
      is nobody and no group.
    </p>
    <ul>
      ${choiceList(`${CONTROLS_PATH}/directory`, 'mode', DIRECTORY_MODES, directory.mode)}
    </ul>
    <h3>Groups</h3>
    <ul>
      ${groups}
    </ul>
    <h3>People</h3>
    <ul>
      ${people}
    </ul>
  </section>`
}

function controlsPage(
  current: AnswerKey,
  googleSession: (typeof FAKE_GOOGLE_SESSIONS)[number]['key'],
  consent: FakeConsent,
  membership: FakeMembership,
  directory: FakeDirectory,
  notices: FakeNotices,
  sharedCalendars: FakeCalendars,
  calendar: FakeCalendar,
  zadosti: FakeRequestStatus,
  jobControls: FakeJobControls<JobKey>,
  origin: string,
): Response {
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
        <h3>Google session</h3>
        <p>
          What a request without a session meets when it goes to Google silently, as from another
          app. Once tried, it is not tried again for 10 minutes, nor after <em>Odhlásit se</em>.
        </p>
        <ul>
          ${choiceList(`${CONTROLS_PATH}/google-session`, 'as', FAKE_GOOGLE_SESSIONS, googleSession)}
        </ul>
      </section>
      ${appAccountSection(CONTROLS_PATH, consent)}
      <section>
        <h2>Group membership</h2>
        <p>
          What <code>SCRIPT__Auth__Group_Membership</code> answers, when a group is added in
          Settings and when the app asks who may create meetings. An answer is kept 10 minutes and
          asked again in the background from 5 on, a "don't know" 1 minute. Signing in again asks at
          once, and a "don't know" then leaves an answer that still holds.
        </p>
        <ul>
          ${choiceList(`${CONTROLS_PATH}/membership`, 'mode', MODES, membership.mode)}
        </ul>
        <h3>The groups it knows</h3>
        <ul>
          ${groups}
        </ul>
        <p>Any other address is a group it does not know (<code>unknown-group</code>).</p>
      </section>
      ${directorySection(directory)} ${mailSection(notices)}
      ${sharedCalendarsSection(sharedCalendars)} ${calendarSection(calendar)}
      ${accountsSection(zadosti)} ${jobControls.section(JOBS_EXAMPLE)}
      <section>
        <h2>Portál</h2>
        <p>
          Portál's fake asks this app what waits for its person when it is started with
          <code>SOURCE_URL_SCHUZKY=${origin} pnpm portal:app:fake</code>. Its Marie Horáková is the
          administrator here too: she sees the meetings that wait for her vote, and a date to pick
          for the meetings she organises once voting has ended.
        </p>
      </section>`,
  )
}

/** The form's one field, or `''`. */
async function formField(request: Request, name: string): Promise<string> {
  let value = (await request.formData()).get(name)
  return typeof value === 'string' ? value : ''
}

/**
 * Starts the app on the variables given, with its database in memory whatever `DATABASE_PATH`
 * says, a fake Google, a fake membership service and the controls in front of it. The first
 * administrator is Marie Horáková, on the fake domain.
 */
export async function createFakeApp(environment: Environment): Promise<FakeApp> {
  let current: AnswerKey = 'administrator'
  let google = createFakeGoogle(FAKE_ACCOUNTS.administrator)
  let consent = createFakeAccountConsent(`schuzky.app@${FAKE_DOMAIN}`)
  let membership = createFakeMembership(FAKE_GROUPS)
  let directory = createFakeDirectory(FAKE_DIRECTORY, FAKE_DOMAIN)
  let notices = createFakeNotices()
  let sharedCalendars = createFakeCalendars()
  let calendar = createFakeCalendar({ accessTo: sharedCalendars.accessTo })
  let zadosti = createFakeRequestStatus()
  let jobControls = createFakeJobControls(CONTROLS_PATH, JOBS)
  let app: Schuzky = await createSchuzky(
    {
      AUTHORIZED_DOMAIN: FAKE_DOMAIN,
      INITIAL_ADMIN_EMAIL: FAKE_ACCOUNTS.administrator.email,
      /* Portál's fake signs its question of what waits with the same secret. */
      SOURCE_SECRET_PORTAL: FAKE_ENVELOPE_SECRET,
      ...environment,
      DATABASE_PATH: ':memory:',
    },
    {
      askRequestStatus: zadosti.ask,
      calendar: calendar.calendar,
      checkMembership: membership.check,
      directory: directory.directory,
      failsJob: jobControls.fails,
      fakeConsent: consent,
      fakeGoogle: google,
      invitableGroups: FAKE_INVITABLE_GROUPS,
      listCalendars: sharedCalendars.list,
      sendNotice: notices.send,
      unpickedCalendar: sharedCalendars.unpicked,
    },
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
      if (pathname === CONTROLS_PATH) {
        let googleSession = google.googleSession()
        return controlsPage(
          current,
          googleSession instanceof Error ? 'login_required' : googleSession,
          consent,
          membership,
          directory,
          notices,
          sharedCalendars,
          calendar,
          zadosti,
          jobControls,
          origin,
        )
      }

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

      if (pathname === `${CONTROLS_PATH}/google-session` && request.method === 'POST') {
        let key = await formField(request, 'as')
        let session = FAKE_GOOGLE_SESSIONS.find((candidate) => candidate.key === key)
        if (session !== undefined) google.answerSilentlyAs(session.key)
        return backToControls()
      }

      if (pathname.startsWith(`${CONTROLS_PATH}/account`) && request.method === 'POST') {
        if (!(await changeAppAccount(CONTROLS_PATH, request, consent, app.refreshAccount))) {
          return new Response('Not Found', { status: 404 })
        }
        return backToControls()
      }

      if (pathname === `${CONTROLS_PATH}/membership` && request.method === 'POST') {
        let key = await formField(request, 'mode')
        let mode = MODES.find((candidate) => candidate.key === key)
        if (mode !== undefined) membership.setMode(mode.key)
        return backToControls()
      }

      if (pathname === `${CONTROLS_PATH}/directory` && request.method === 'POST') {
        let key = await formField(request, 'mode')
        let mode = DIRECTORY_MODES.find((candidate) => candidate.key === key)
        if (mode !== undefined) directory.setMode(mode.key)
        return backToControls()
      }

      if (pathname === `${CONTROLS_PATH}/mail` && request.method === 'POST') {
        await changeMail(request, notices)
        return backToControls()
      }

      if (pathname.startsWith(`${CONTROLS_PATH}/mail/`) && request.method === 'GET') {
        return shownMail(pathname, notices)
      }

      if (pathname === `${CONTROLS_PATH}/zadosti` && request.method === 'POST') {
        await changeAccounts(request, zadosti)
        return backToControls()
      }

      if (pathname.startsWith(SHARED_CALENDARS_PATH) && request.method === 'POST') {
        if (!(await changeSharedCalendars(pathname, request, sharedCalendars))) {
          return new Response('Not Found', { status: 404 })
        }
        return backToControls()
      }

      if (pathname.startsWith(`${CONTROLS_PATH}/calendar`) && request.method === 'POST') {
        if (!(await changeCalendar(pathname, request, calendar))) {
          return new Response('Not Found', { status: 404 })
        }
        /* What the app remembers of the calendars would hide the change for ten minutes. */
        app.forgetFreeBusy()
        return backToControls()
      }

      if (pathname.startsWith(`${CONTROLS_PATH}/jobs/`) && request.method === 'POST') {
        if (!(await jobControls.change(pathname, request, app.runJob))) {
          return new Response('Not Found', { status: 404 })
        }
        return backToControls()
      }

      if (pathname.startsWith(`${CONTROLS_PATH}/`)) {
        return new Response('Not Found', { status: 404 })
      }
      return app.fetch(request)
    },
  }
}
