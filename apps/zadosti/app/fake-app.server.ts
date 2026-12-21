import { fakeControlsPage } from '@vednemesicnik/server-kit/fake-controls.server.ts'
import { FAKE_ENVELOPE_SECRET } from '@vednemesicnik/server-kit/fake-envelope-secret.ts'
import {
  createFakeMailer,
  type FakeMailer,
  SLOW_MAIL_MS,
} from '@vednemesicnik/server-kit/mail/fake-mailer.server.ts'
import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { html } from 'remix/html-template'
import { STAMP_FIELD } from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'

import {
  createFakeGoogle,
  FAKE_GOOGLE_SESSIONS,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import {
  createFakeMembership,
  type FakeMembershipMode,
} from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import { FORM_STAMP_PURPOSE } from './domain/request-form.ts'
import { type Environment, sessionSecrets } from './environment.server.ts'
import { routes } from './routes.ts'
import { createZadosti, type Zadosti } from './zadosti.server.ts'

/*
 * The app on a `:memory:` database, for trying the pages in a browser (`pnpm app:fake`), with a
 * page of controls under `/_fake` that exists only here: `createAppRouter()` knows nothing of it,
 * and nothing in this file is reachable from `createZadosti`. Each fake of what the app calls has its
 * switches on this page: the Google sign-in and the mail service. A fake caller of the status API
 * asks it as Schůzky would.
 */

export const CONTROLS_PATH = '/_fake'

/** The domain of the fake deployment, and its administrator. */
export const FAKE_DOMAIN = 'vednemesicnik.test'

/**
 * The status API's secret for Schůzky in the fake deployment, public like everything here: the
 * controls sign with it to ask as Schůzky would.
 */
export const FAKE_STATUS_SECRET = 'fake-schuzky-status-secret-not-for-production'

/** What the status API answered the controls last, as they show it. */
type StatusCall = { body: string; email: string; status: number }

/** Who the fake Google can come back as, by the key the controls send. */
export const FAKE_ACCOUNTS = {
  administrator: {
    email: 'marie.horakova@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Marie Horáková',
  },
  decider: {
    email: 'jana.novakova@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Jana Nováková',
  },
  member: {
    email: 'jakub.novak@vednemesicnik.test',
    hostedDomain: FAKE_DOMAIN,
    name: 'Jakub Novák',
  },
  personal: { email: 'petr.maly@external.test', hostedDomain: null, name: 'Petr Malý' },
} satisfies Record<string, FakeAccount>

/** The group a kind's queue can be given in Settings, which the fake membership script knows. */
export const FAKE_ACCOUNT_GROUP = 'ucty-spravci@vednemesicnik.test'

/** The groups the fake membership script knows, and who is in each. */
export const FAKE_GROUPS = {
  [FAKE_ACCOUNT_GROUP]: { members: [FAKE_ACCOUNTS.decider.email], name: 'Správci účtů' },
}

const MODES: readonly { key: FakeMembershipMode; label: string }[] = [
  { key: 'answers', label: 'Answers as its groups say' },
  { key: 'unavailable', label: 'Does not answer (unavailable)' },
  { key: 'unknown-group', label: 'Knows no group (none in allowedGroups)' },
]

/** Who the seeded requests come from, in turn; past the last, the addresses take a number. */
const APPLICANTS: readonly { email: string; firstName: string; lastName: string }[] = [
  { email: 'tereza.vlkova', firstName: 'Tereza', lastName: 'Vlková' },
  { email: 'ondrej.benes', firstName: 'Ondřej', lastName: 'Beneš' },
  { email: 'klara.dvorakova', firstName: 'Klára', lastName: 'Dvořáková' },
]

type AnswerKey = keyof typeof FAKE_ACCOUNTS | 'fail'

const ANSWERS: readonly { key: AnswerKey; label: string }[] = [
  { key: 'administrator', label: `${FAKE_ACCOUNTS.administrator.email} (an administrator)` },
  {
    key: 'decider',
    label: `${FAKE_ACCOUNTS.decider.email} (in ${FAKE_ACCOUNT_GROUP}, not an administrator)`,
  },
  { key: 'member', label: `${FAKE_ACCOUNTS.member.email} (on the domain, in no group)` },
  { key: 'personal', label: `${FAKE_ACCOUNTS.personal.email} (not on the domain)` },
  { key: 'fail', label: 'Google fails (the return does not finish)' },
]

export type FakeApp = {
  /** The controls and the app's first pages, as absolute addresses. */
  addresses(): { admin: string; app: string; controls: string }
  close(): Promise<void>
  /** The controls under `/_fake`; everything else is the app's. */
  fetch(request: Request): Promise<Response>
}

function controlsPage(
  current: AnswerKey,
  googleSession: (typeof FAKE_GOOGLE_SESSIONS)[number]['key'],
  mode: FakeMembershipMode,
  mailer: FakeMailer,
  lastStatus: StatusCall | null,
  lastSeed: string | null,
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
          them too.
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
          comes from another applicant and another IP address, so no limit stops the next one.
        </p>
        <form method="post" action="${CONTROLS_PATH}/request">
          <button type="submit">Seed a waiting request</button>
        </form>
        ${lastSeed === null ? html`` : html`<p>${lastSeed}</p>`}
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
        </p>
      </section>
    `,
  )
}

function answerOf(key: AnswerKey): FakeAccount | Error {
  return key === 'fail' ? new Error('the fake Google is failing') : FAKE_ACCOUNTS[key]
}

function isAnswerKey(value: unknown): value is AnswerKey {
  return ANSWERS.some((answer) => answer.key === value)
}

/**
 * Starts the app on the variables given, with its database in memory whatever `DATABASE_PATH`
 * says, the fake Google signing in as the administrator until the controls say otherwise, the
 * fake mail service accepting every e-mail until they say otherwise, and the controls in front
 * of it.
 */
export async function createFakeApp(environment: Environment): Promise<FakeApp> {
  let current: AnswerKey = 'administrator'
  let lastStatus: StatusCall | null = null
  let google = createFakeGoogle(answerOf(current))
  let mailer = createFakeMailer()
  let membership = createFakeMembership(FAKE_GROUPS)
  let app: Zadosti = await createZadosti(
    {
      AUTHORIZED_DOMAIN: FAKE_DOMAIN,
      ADMIN_EMAIL: FAKE_ACCOUNTS.administrator.email,
      ...environment,
      DATABASE_PATH: ':memory:',
      /* Portál's fake signs its question of what waits with the fakes' shared secret, so a
         running Portál fake can ask this one. */
      SOURCE_SECRET_PORTAL: FAKE_ENVELOPE_SECRET,
      STATUS_SECRET_SCHUZKY: FAKE_STATUS_SECRET,
    },
    { fakeGoogle: google, mailer: mailer.send, membership: membership.check },
  )
  let origin = environment.APP_ORIGIN ?? 'http://127.0.0.1'
  let seeds = 0
  let lastSeed: string | null = null

  /** Sends the form and the code it mailed, as an applicant's browser does; says how it ended. */
  async function seedRequest(): Promise<string> {
    let applicant = APPLICANTS[seeds % APPLICANTS.length] ?? APPLICANTS[0]!
    let email = `${applicant.email}${seeds < APPLICANTS.length ? '' : seeds}@external.test`
    /* TEST-NET-1, one bucket a seed; outside production the app counts `X-Forwarded-For`. */
    let headers = new Headers({ Origin: origin, 'X-Forwarded-For': `192.0.2.${(seeds % 250) + 1}` })
    seeds += 1

    let sent = await app.fetch(
      new Request(new URL(routes.form.account.index.href(), origin), {
        body: new URLSearchParams({
          email,
          firstName: applicant.firstName,
          role: 'member',
          lastName: applicant.lastName,
          /* Drawn an hour ago, so the honeypot takes it for a person's. */
          [STAMP_FIELD]: signFormStamp(
            FORM_STAMP_PURPOSE,
            sessionSecrets(environment),
            Temporal.Now.instant().subtract({ hours: 1 }),
          ),
        }),
        headers,
        method: 'POST',
      }),
    )
    let cookie = sent.headers
      .getSetCookie()
      .map((line) => line.split(';')[0] ?? '')
      .join('; ')
    let mailed = mailer.sent.findLast(
      (message) => message.to === email && message.subject.startsWith('Kód '),
    )
    if (sent.status !== 303 || cookie === '' || mailed === undefined) {
      return `The form from ${email} sent no code (${sent.status}); is the mail service failing?`
    }

    headers.set('Cookie', cookie)
    let verified = await app.fetch(
      new Request(new URL(routes.form.account.verify.href(), origin), {
        body: new URLSearchParams({ code: mailed.subject.slice('Kód '.length) }),
        headers,
        method: 'POST',
      }),
    )
    return verified.status === 303
      ? `${applicant.firstName} ${applicant.lastName} (${email}) waits.`
      : `The code from ${email} was refused (${verified.status}).`
  }

  return {
    addresses: () => ({
      admin: new URL(routes.admin.requests.index.href(), origin).href,
      app: new URL(routes.form.account.index.href(), origin).href,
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
          mailer,
          lastStatus,
          lastSeed,
        )
      }
      if (pathname === `${CONTROLS_PATH}/membership` && request.method === 'POST') {
        let chosen = (await request.formData()).get('mode')
        let found = MODES.find((each) => each.key === chosen)
        if (found === undefined) return new Response('Unknown mode', { status: 400 })
        membership.setMode(found.key)
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname === `${CONTROLS_PATH}/request` && request.method === 'POST') {
        lastSeed = await seedRequest()
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname === `${CONTROLS_PATH}/status` && request.method === 'POST') {
        let email = String((await request.formData()).get('email') ?? '')
        let timestamp = Math.floor(Date.now() / 1000)
        let envelope = signEnvelope(FAKE_STATUS_SECRET, JSON.stringify({ email }), timestamp)
        let answer = await app.fetch(
          new Request(new URL(routes.api.requestStatus.href(), request.url), {
            body: JSON.stringify(envelope),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          }),
        )
        lastStatus = { body: await answer.text(), email, status: answer.status }
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname === `${CONTROLS_PATH}/google` && request.method === 'POST') {
        let chosen = (await request.formData()).get('as')
        if (!isAnswerKey(chosen)) return new Response('Unknown answer', { status: 400 })
        current = chosen
        google.answerAs(answerOf(chosen))
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname === `${CONTROLS_PATH}/google-session` && request.method === 'POST') {
        let chosen = (await request.formData()).get('as')
        let session = FAKE_GOOGLE_SESSIONS.find((candidate) => candidate.key === chosen)
        if (session === undefined) return new Response('Unknown session', { status: 400 })
        google.answerSilentlyAs(session.key)
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname === `${CONTROLS_PATH}/mail` && request.method === 'POST') {
        let form = await request.formData()
        if (form.has('fail')) mailer.fail(form.get('fail') === 'yes')
        if (form.has('slow')) mailer.slow(form.get('slow') === 'yes')
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      let shown = new RegExp(`^${CONTROLS_PATH}/mail/(\\d+)$`).exec(pathname)
      if (shown && request.method === 'GET') {
        let message = mailer.sent[Number(shown[1])]
        if (!message) return new Response('Not Found', { status: 404 })
        return new Response(message.htmlBody, {
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        })
      }
      if (pathname.startsWith(`${CONTROLS_PATH}/`))
        return new Response('Not Found', { status: 404 })
      return app.fetch(request)
    },
  }
}
