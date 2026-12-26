import { choiceList, fakeControlsPage } from '@vednemesicnik/server-kit/fake-controls.server.ts'
import { appAccountSection } from '@vednemesicnik/server-kit/app-account/fake-consent-controls.server.ts'
import type { FakeConsent } from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'
import { type FakeMailer, SLOW_MAIL_MS } from '@vednemesicnik/server-kit/mail/fake-mailer.server.ts'
import { FAKE_GOOGLE_SESSIONS } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import type { FakeMembershipMode } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import { html } from 'remix/html-template'

import {
  FAKE_ACCOUNT_GROUP,
  FAKE_ACCOUNTS,
  FAKE_DONATION_GROUP,
  FAKE_ENROLMENT_GROUP,
  FAKE_GROUPS,
  FAKE_MEMBERSHIP_GROUP,
} from './fake-people.ts'
import type { FakeRegister, FakeRegisterMode } from './google/fake-register.server.ts'
import type { FakeRoster, FakeRosterMode } from './roster/fake-roster.server.ts'
import { routes } from './routes.ts'

/* The page of controls the fake app has under `/_fake`: a switch for each fake the app calls. */

export const CONTROLS_PATH = '/_fake'

/** More than a page of a queue holds, for trying its pages. */
export const SEED_MANY = 25

export const MODES: readonly { key: FakeMembershipMode; label: string }[] = [
  { key: 'answers', label: 'Answers as its groups say' },
  { key: 'unavailable', label: 'Does not answer (unavailable)' },
  { key: 'unknown-group', label: 'Knows no group (none in allowedGroups)' },
]

/** The fake roster's modes, and Publikace's own fake asked over HTTP. */
export type RosterKey = FakeRosterMode | 'publikace'

export const ROSTER_MODES: readonly { key: RosterKey; label: string }[] = [
  { key: 'answers', label: 'Answers and writes' },
  { key: 'changed', label: 'Says the roster has changed' },
  { key: 'refused', label: 'Refuses an acceptance' },
  { key: 'silent', label: 'Answers nothing' },
  { key: 'silent-before-write', label: 'Loses an acceptance before writing it' },
  { key: 'silent-after-write', label: 'Writes an acceptance and loses the answer' },
  { key: 'publikace', label: 'Asks the running fake Publikace' },
]

export const REGISTER_MODES: readonly { key: FakeRegisterMode; label: string }[] = [
  { key: 'answers', label: 'Stores the declaration and writes the row' },
  { key: 'refused', label: 'Refuses everything (no right to the drive)' },
  { key: 'silent', label: 'Answers nothing' },
  { key: 'column-missing', label: 'The sheet lacks a column' },
  { key: 'file-refused', label: 'Refuses the declaration' },
  { key: 'file-lost-before', label: 'Loses the declaration before storing it' },
  { key: 'file-lost-after', label: 'Stores the declaration and loses the answer' },
  { key: 'row-refused', label: 'Refuses the row' },
  { key: 'row-lost-before', label: 'Loses the row before writing it' },
  { key: 'row-lost-after', label: 'Writes the row and loses the answer' },
]

export type AnswerKey = keyof typeof FAKE_ACCOUNTS | 'fail'

export const ANSWERS: readonly { key: AnswerKey; label: string }[] = [
  { key: 'administrator', label: `${FAKE_ACCOUNTS.administrator.email} (an administrator)` },
  {
    key: 'decider',
    label: `${FAKE_ACCOUNTS.decider.email} (in ${FAKE_ACCOUNT_GROUP}, not an administrator)`,
  },
  {
    key: 'donationDecider',
    label: `${FAKE_ACCOUNTS.donationDecider.email} (in ${FAKE_DONATION_GROUP}, not an administrator)`,
  },
  {
    key: 'enrolmentDecider',
    label: `${FAKE_ACCOUNTS.enrolmentDecider.email} (in ${FAKE_ENROLMENT_GROUP}, not an administrator)`,
  },
  {
    key: 'membershipDecider',
    label: `${FAKE_ACCOUNTS.membershipDecider.email} (in ${FAKE_MEMBERSHIP_GROUP}, not an administrator)`,
  },
  { key: 'member', label: `${FAKE_ACCOUNTS.member.email} (on the domain, in no group)` },
  { key: 'personal', label: `${FAKE_ACCOUNTS.personal.email} (not on the domain)` },
  { key: 'fail', label: 'Google fails (the return does not finish)' },
]

/** What the status API answered the controls last, as they show it. */
export type StatusCall = { body: string; email: string; status: number }

export function controlsPage(
  current: AnswerKey,
  googleSession: (typeof FAKE_GOOGLE_SESSIONS)[number]['key'],
  mode: FakeMembershipMode,
  rosterKey: RosterKey,
  roster: FakeRoster,
  mailer: FakeMailer,
  lastStatus: StatusCall | null,
  lastSeed: string | null,
  areScansFailing: boolean,
  consent: FakeConsent,
  register: FakeRegister,
): Response {
  let modes = MODES.map(
    ({ key, label }) =>
      html`<li>
        <form method="post" action="${CONTROLS_PATH}/membership">
          <input type="hidden" name="mode" value="${key}" />
          <button type="submit" ${key === mode ? html`disabled` : ''}>${label}</button>
          ${key === mode ? html`<strong>← now</strong>` : ''}
        </form>
      </li>`,
  )
  let groups = Object.entries(FAKE_GROUPS).map(
    ([email, group]) =>
      html`<li><code>${email}</code> (${group.name}): ${group.members.join(', ')}</li>`,
  )
  let answers = ANSWERS.map(
    ({ key, label }) =>
      html`<li>
        <form method="post" action="${CONTROLS_PATH}/google">
          <input type="hidden" name="as" value="${key}" />
          <button type="submit" ${key === current ? html`disabled` : ''}>${label}</button>
          ${key === current ? html`<strong>← next answer</strong>` : ''}
        </form>
      </li>`,
  )
  let sessions = FAKE_GOOGLE_SESSIONS.map(
    ({ key, label }) =>
      html`<li>
        <form method="post" action="${CONTROLS_PATH}/google-session">
          <input type="hidden" name="as" value="${key}" />
          <button type="submit" ${key === googleSession ? html`disabled` : ''}>${label}</button>
          ${key === googleSession ? html`<strong>← now</strong>` : ''}
        </form>
      </li>`,
  )
  let rosterModes = ROSTER_MODES.map(
    ({ key, label }) =>
      html`<li>
        <form method="post" action="${CONTROLS_PATH}/roster">
          <input type="hidden" name="mode" value="${key}" />
          <button type="submit" ${key === rosterKey ? html`disabled` : ''}>${label}</button>
          ${key === rosterKey ? html`<strong>← now</strong>` : ''}
        </form>
      </li>`,
  )
  let onRoster = roster.people.map(
    ({ emails, isInNewsroom, name, roles }) =>
      html`<li>
        ${name} (${isInNewsroom ? 'in the newsroom' : 'outside'}; ${roles.join(', ') || 'no role'}):
        <code>${emails.join(', ')}</code>
      </li>`,
  )
  let sent = mailer.sent
    .map(
      (message, index) =>
        html`<li>
          <code>${message.to}</code>:
          <a href="${CONTROLS_PATH}/mail/${index}">${message.subject}</a>
          (from
          ${message.name}${message.replyTo ? html`, reply to <code>${message.replyTo}</code>` : ''})
        </li>`,
    )
    .reverse()
  return fakeControlsPage(
    'Žádosti',
    html`
      <h1>Žádosti on fakes</h1>
      <p>A database in memory, gone when the process stops.</p>
      <section>
        <h2>Google sign-in</h2>
        <p>
          What <em>Přihlásit se přes Google</em> comes back with. The administrator is
          ${FAKE_ACCOUNTS.administrator.email}.
        </p>
        <ul>
          ${answers}
        </ul>
        <h3>Google session</h3>
        <p>
          What a page of the administration without a session meets when it goes to Google silently,
          as from another app. Once tried, it is not tried again for 10 minutes, nor after
          <em>Odhlásit se</em>.
        </p>
        <ul>
          ${sessions}
        </ul>
      </section>
      <section>
        <h2>Group-membership script</h2>
        <p>
          The groups it knows; any other answers <code>unknown-group</code>, as one missing from its
          <code>allowedGroups</code>. Žádosti keeps an answer 10 minutes, asked again in the
          background from 5 on, and a failure 1 minute. No queue has a group at the start: sign in
          as the administrator and give <code>${FAKE_ACCOUNT_GROUP}</code> to
          <em>Žádosti o účet</em> in <em>Nastavení</em>, and ${FAKE_ACCOUNTS.decider.name} decides
          them too. Until <em>Potvrzení o daru</em> has <code>${FAKE_DONATION_GROUP}</code> there,
          the donor's form answers 404.
        </p>
        <ul>
          ${groups}
        </ul>
        <ul>
          ${modes}
        </ul>
      </section>
      <section>
        <h2>Requests</h2>
        <p>
          A waiting request, made as an applicant makes one: the form at
          <code>${routes.form.account.index.href()}</code>, then the code from the e-mail. Each
          comes from another applicant and another IP address, so no limit stops the next one. The
          donors' are a person, a sole trader and a company in turn, at
          <code>${routes.form.donation.index.href()}</code>; an enrolment to the newsroom is sent at
          <code>${routes.form.enrolment.index.href()}</code>. An application for membership is made
          at <code>${routes.form.membership.index.href()}</code>, by an adult and by somebody under
          18 in turn, with a PDF or a photo as the signed declaration. Those three forms answer 404
          until Settings give their kind a group.
        </p>
        <form method="post" action="${CONTROLS_PATH}/request">
          <button type="submit">Seed a waiting request</button>
          <button formaction="${CONTROLS_PATH}/request?count=${SEED_MANY}" type="submit">
            Seed ${SEED_MANY}
          </button>
        </form>
        <form method="post" action="${CONTROLS_PATH}/donation">
          <button type="submit">Seed a waiting donation request</button>
          <button formaction="${CONTROLS_PATH}/donation?count=${SEED_MANY}" type="submit">
            Seed ${SEED_MANY}
          </button>
        </form>
        <form method="post" action="${CONTROLS_PATH}/enrolment">
          <button type="submit">Seed a waiting enrolment</button>
          <button formaction="${CONTROLS_PATH}/enrolment?count=${SEED_MANY}" type="submit">
            Seed ${SEED_MANY}
          </button>
        </form>
        <form method="post" action="${CONTROLS_PATH}/membership-application">
          <button type="submit">Seed a waiting application for membership</button>
          <button
            formaction="${CONTROLS_PATH}/membership-application?count=${SEED_MANY}"
            type="submit"
          >
            Seed ${SEED_MANY}
          </button>
        </form>
        ${lastSeed === null ? html`` : html`<p>${lastSeed}</p>`}
      </section>
      <section>
        <h2>Signed declarations</h2>
        <p>
          ${
            areScansFailing
              ? html`Storing one <strong>fails</strong>, as on a full volume.`
              : html`Each is stored in a temporary folder, gone when the process stops.`
          }
        </p>
        <form method="post" action="${CONTROLS_PATH}/scans">
          <input type="hidden" name="fail" value="${areScansFailing ? 'no' : 'yes'}" />
          <button type="submit">
            ${areScansFailing ? 'Store declarations' : 'Fail to store declarations'}
          </button>
        </form>
      </section>
      ${appAccountSection(CONTROLS_PATH, consent)}
      <section>
        <h2>The members' sheet and drive</h2>
        <p>
          Where a recorded admission is written, once the app's account is connected. Its rows, then
          the declarations stored.
        </p>
        <ul>
          ${choiceList(`${CONTROLS_PATH}/register`, 'mode', REGISTER_MODES, register.mode)}
        </ul>
        <ul>
          ${register.rows.map(({ values }) => html`<li>${values.join(' · ')}</li>`)}
        </ul>
        <ul>
          ${register.files.map(({ id, name, size }) => html`<li>${name} (${size} B, <code>${id}</code>)</li>`)}
        </ul>
      </section>
      <section>
        <h2>The newsroom's roster</h2>
        <p>
          Publikace's roster an accepted enrolment is written to. The first seeded enrolment meets
          nobody there, the second somebody who left, the third somebody of another name with its
          address and the fourth two namesakes to choose from.
        </p>
        <ul>
          ${rosterModes}
        </ul>
        <form method="post" action="${CONTROLS_PATH}/roster/erase">
          <button type="submit">Erase everybody accepted</button>
        </form>
        <ul>
          ${onRoster}
        </ul>
      </section>
      <section>
        <h2>Mail service</h2>
        <p>
          ${
            mailer.isFailing
              ? html`Every e-mail <strong>fails</strong>, as when the mail service refuses it.`
              : html`Every e-mail is accepted and listed below; nothing leaves the process.`
          }
        </p>
        <p>
          ${
            mailer.isSlow
              ? html`Every e-mail takes <strong>${SLOW_MAIL_MS / 1000} s</strong> before the answer.`
              : html`Every e-mail is answered at once.`
          }
        </p>
        <form method="post" action="${CONTROLS_PATH}/mail">
          <input type="hidden" name="fail" value="${mailer.isFailing ? 'no' : 'yes'}" />
          <button type="submit">${mailer.isFailing ? 'Accept e-mails' : 'Fail e-mails'}</button>
        </form>
        <form method="post" action="${CONTROLS_PATH}/mail">
          <input type="hidden" name="slow" value="${mailer.isSlow ? 'no' : 'yes'}" />
          <button type="submit">${mailer.isSlow ? 'Answer at once' : 'Answer slowly'}</button>
        </form>
        <h3>Sent, newest first</h3>
        <p>Each subject opens the e-mail's HTML as a mail client gets it.</p>
        ${
          sent.length === 0
            ? html`<p>Nothing yet.</p>`
            : html`<ul>
                ${sent}
              </ul>`
        }
      </section>
      <section>
        <h2>Status API</h2>
        <p>
          Asks <code>${routes.api.requestStatus.href()}</code> as Schůzky's server would, signed
          with the fake deployment's own secret.
        </p>
        <form method="post" action="${CONTROLS_PATH}/status">
          <input type="email" name="email" required value="${lastStatus?.email ?? ''}" />
          <button type="submit">Ask</button>
        </form>
        ${
          lastStatus === null
            ? html``
            : html`<p>
                <code>${lastStatus.email}</code> → ${lastStatus.status}
                <code>${lastStatus.body}</code>
              </p>`
        }
      </section>
      <section>
        <h2>Pages</h2>
        <p>
          <a href="${routes.admin.signIn.href()}">Sign in</a> ·
          <a href="${routes.form.account.index.href()}">The applicant's page</a> ·
          <a href="${routes.form.account.index.href()}?from=schuzky"
            >The applicant's page from Schůzky</a
          >
          · <a href="${routes.form.donation.index.href()}">The donor's page</a> ·
          <a href="${routes.form.enrolment.index.href()}">The enrolment's page</a> ·
          <a href="${routes.form.membership.index.href()}">The membership's page</a>
        </p>
      </section>
    `,
  )
}
