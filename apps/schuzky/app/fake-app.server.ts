import { fakeControlsPage } from '@vednemesicnik/server-kit/fake-controls.server.ts'
import {
  createFakeGoogle,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { html } from 'remix/html-template'

import {
  createFakeRequestStatus,
  type FakeRequestStatus,
} from './accounts/fake-request-status.server.ts'
import { createFakeCalendar, type FakeCalendar } from './calendar/fake-calendar.server.ts'
import {
  createFakeDirectory,
  FAKE_DIRECTORY,
  FAKE_INVITABLE_GROUPS,
  type FakeDirectory,
  type FakeDirectoryMode,
} from './directory/fake-directory.server.ts'
import type { Environment } from './environment.server.ts'
import { accountsSection, changeAccounts } from './fake-accounts-controls.server.ts'
import { calendarSection, changeCalendar } from './fake-calendar-controls.server.ts'
import { backToControls, choiceList, CONTROLS_PATH } from './fake-controls.server.ts'
import { changeJobs, type FakeJobFailures, jobsSection } from './fake-jobs-controls.server.ts'
import {
  createFakeMembership,
  type FakeGroup,
  type FakeMembership,
  type FakeMembershipMode,
} from './fake-membership.server.ts'
import {
  createFakeNotices,
  type FakeNotices,
  type FakeNoticesMode,
} from './mail/fake-notices.server.ts'
import type { Notice } from './mail/send-notice.server.ts'
import { routes } from './routes.ts'
import { createSchuzky, type Schuzky } from './schuzky.server.ts'

/*
 * The app on a `:memory:` database, for trying the pages in a browser (`pnpm app:fake`), with a
 * page of controls under `/_fake` that exists only here: `createAppRouter()` knows nothing of it,
 * and nothing in this file is reachable from `createSchuzky`. Each fake of what the app calls has
 * its switches on this page: the Google sign-in, the membership service, the directory, the mail
 * line, the calendars, the association's and everybody's own, and Účty; and the background jobs.
 */

export { CONTROLS_PATH } from './fake-controls.server.ts'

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
  { key: 'unavailable', label: 'Does not answer (unavailable)' },
]

const MAIL_MODES: readonly { key: FakeNoticesMode; label: string }[] = [
  { key: 'answers', label: 'Takes every e-mail into the outbox' },
  { key: 'fails', label: 'Fails every e-mail' },
]

export type FakeApp = {
  /** The controls and the app's first page, as absolute addresses. */
  addresses(): { app: string; controls: string }
  close(): Promise<void>
  /** The controls under `/_fake`; everything else is the app's. */
  fetch(request: Request): Promise<Response>
}

function directorySection(directory: FakeDirectory) {
  let allowed = new Set(FAKE_INVITABLE_GROUPS)
  let groups = Object.entries(FAKE_DIRECTORY.groups).map(
    ([email, group]) =>
      html`<li>
        <code>${email}</code>${group.name === null ? '' : html` — ${group.name}`}
        ${allowed.has(email) ? html`<strong>(may be invited)</strong>` : '(not on the allow-list)'}:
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
      is saved. Only the groups on the allow-list are offered; the allow-list is seeded here until
      Settings picks it (#1300).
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

/**
 * What an e-mail says of the dates, which no screen shows: `+` added and `−` removed ones, the
 * ones a cancellation or a choice names, and the day of an automatic cancellation.
 */
function datesOf(notice: Notice): string {
  if (notice.kind === 'cancellation-warning') return `cancelled on ${notice.cancelsOn}`
  if (notice.kind === 'cancellation' || notice.kind === 'pick-date') {
    return notice.dates.map(({ end, start }) => `${start}–${end.slice(11)}`).join(', ')
  }
  if (notice.kind !== 'dates-changed') return ''
  let removed = notice.removed.map(({ start, vote }) => `−${start} (${vote ?? 'no vote'})`)
  return [...notice.added.map((start) => `+${start}`), ...removed].join(', ')
}

function mailSection(notices: FakeNotices) {
  let sent = [...notices.outbox].reverse().map(
    (notice) =>
      html`<tr>
        <td>${notice.kind}</td>
        <td><code>${notice.to}</code>${'isGuest' in notice && notice.isGuest ? ' (guest)' : ''}</td>
        <td>${'organiser' in notice ? html`<code>${notice.organiser.email}</code>` : ''}</td>
        <td>${notice.meeting.title}</td>
        <td>${datesOf(notice)}</td>
        <td><code>${notice.link}</code></td>
      </tr>`,
  )
  return html`<section>
    <h2>Mail</h2>
    <p>
      The e-mails the app hands its mail line, newest first: what each says as data, which the app
      will render (#1302).
    </p>
    <ul>
      ${choiceList(`${CONTROLS_PATH}/mail`, 'mode', MAIL_MODES, notices.mode)}
    </ul>
    <h3>Outbox</h3>
    ${
      sent.length === 0
        ? html`<p>Nothing sent yet.</p>`
        : html`<table>
            <thead>
              <tr>
                <th>Kind</th>
                <th>To</th>
                <th>Reply-To</th>
                <th>Meeting</th>
                <th>Dates</th>
                <th>Link</th>
              </tr>
            </thead>
            <tbody>
              ${sent}
            </tbody>
          </table>`
    }
  </section>`
}

function controlsPage(
  current: AnswerKey,
  membership: FakeMembership,
  directory: FakeDirectory,
  notices: FakeNotices,
  calendar: FakeCalendar,
  ucty: FakeRequestStatus,
  jobFailures: FakeJobFailures,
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
      </section>
      ${directorySection(directory)} ${mailSection(notices)} ${calendarSection(calendar)}
      ${accountsSection(ucty)} ${jobsSection(jobFailures)}`,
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
  let membership = createFakeMembership(FAKE_GROUPS)
  let directory = createFakeDirectory(FAKE_DIRECTORY, FAKE_DOMAIN)
  let notices = createFakeNotices()
  let calendar = createFakeCalendar()
  let ucty = createFakeRequestStatus()
  let jobFailures: FakeJobFailures = new Set()
  let app: Schuzky = await createSchuzky(
    {
      AUTHORIZED_DOMAIN: FAKE_DOMAIN,
      INITIAL_ADMIN_EMAIL: FAKE_ACCOUNTS.administrator.email,
      ...environment,
      DATABASE_PATH: ':memory:',
    },
    {
      askRequestStatus: ucty.ask,
      calendar: calendar.calendar,
      checkMembership: membership.check,
      directory: directory.directory,
      failsJob: (job) => jobFailures.has(job),
      fakeGoogle: google,
      invitableGroups: FAKE_INVITABLE_GROUPS,
      sendNotice: notices.send,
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
        return controlsPage(current, membership, directory, notices, calendar, ucty, jobFailures)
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
        let key = await formField(request, 'mode')
        let mode = MAIL_MODES.find((candidate) => candidate.key === key)
        if (mode !== undefined) notices.setMode(mode.key)
        return backToControls()
      }

      if (pathname === `${CONTROLS_PATH}/ucty` && request.method === 'POST') {
        await changeAccounts(request, ucty)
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
        if (!(await changeJobs(pathname, request, jobFailures, app.runJob))) {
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
