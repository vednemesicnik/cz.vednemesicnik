import type { Database } from 'remix/data-table'
import { html } from 'remix/html-template'
import {
  appAccountSection,
  changeAppAccount,
} from '@vednemesicnik/server-kit/app-account/fake-consent-controls.server.ts'
import { withFakeApis } from '@vednemesicnik/server-kit/app-account/connected-account.server.ts'
import type { FakeConsent } from '@vednemesicnik/server-kit/app-account/fake-consent.server.ts'
import {
  choiceList,
  fakeControlsPage,
  sentChoice,
} from '@vednemesicnik/server-kit/fake-controls.server.ts'
import {
  createFakeJobControls,
  type FakeJobControls,
} from '@vednemesicnik/server-kit/jobs/fake-job-controls.server.ts'
import {
  createFakeGoogle,
  FAKE_GOOGLE_SESSIONS,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'

import { createInvoiceRepository } from './data/invoice-repository.server.ts'
import type { InvoiceRepository } from './data/invoice-repository.ts'
import type { Environment } from './environment.server.ts'
import { createFakturace, type Fakturace } from './fakturace.server.ts'
import { createFakeAccountConsent } from './fake-account-consent.server.ts'
import { listFakeAccess } from './fake-access.server.ts'
import { FAKE_ACCOUNTS, FAKE_DOMAIN, FAKE_GROUP, FAKE_GROUPS } from './fake-people.ts'
import { createFakeGasServices, type FakeGasServices } from './gas/fake-services.server.ts'
import {
  createFakeAccountingSheet,
  type FakeAccountingSheet,
  fakeCellText,
  type FakeSheetMode,
} from './google/fake-accounting-sheet.server.ts'
import { type JobKey, JOBS } from './jobs/jobs.ts'
import { createFakeRegistry } from './registry/fake-registry.server.ts'
import { routes } from './routes.ts'

/*
 * The app on a `:memory:` database of made-up invoices, for trying the pages in a browser
 * (`pnpm app:fake`) and for the browser tests, with a page of controls under `/_fake` that exists
 * only here: `createAppRouter()` knows nothing of it, and nothing in this file is reachable from
 * `createFakturace`. A fake of what the app calls has its switches or its record on this page.
 */

export const CONTROLS_PATH = '/_fake'
const DOCUMENTS_PATH = `${CONTROLS_PATH}/documents`
const MAIL_PATH = `${CONTROLS_PATH}/mail`

const JOBS_EXAMPLE =
  'a standing order due on the 1st is issued by a run as many days ahead, and dated on its own day.'

type AnswerKey = keyof typeof FAKE_ACCOUNTS | 'fail'

const ANSWERS: readonly { key: AnswerKey; label: string }[] = [
  { key: 'editor', label: `${FAKE_ACCOUNTS.editor.email} (in the group, administers)` },
  { key: 'colleague', label: `${FAKE_ACCOUNTS.colleague.email} (in the group)` },
  {
    key: 'administrator',
    label: `${FAKE_ACCOUNTS.administrator.email} (administers, not in the group)`,
  },
  { key: 'outsider', label: `${FAKE_ACCOUNTS.outsider.email} (on the domain, not in the group)` },
  { key: 'personal', label: `${FAKE_ACCOUNTS.personal.email} (not on the domain)` },
  { key: 'fail', label: 'Google fails (the return does not finish)' },
]

type MembershipKey = 'answers' | 'nobody' | 'unavailable' | 'unknown-group'

const MEMBERSHIP: readonly { key: MembershipKey; label: string }[] = [
  { key: 'answers', label: 'Answers as the group says' },
  { key: 'nobody', label: 'Answers that nobody is in the group' },
  { key: 'unavailable', label: 'Does not answer (unavailable)' },
  { key: 'unknown-group', label: 'Does not know the group' },
]

const SHEET_MODES: readonly { key: FakeSheetMode; label: string }[] = [
  { key: 'answers', label: 'Answers' },
  { key: 'write-refused', label: 'Refuses a write' },
  { key: 'refused', label: 'Refuses everything: not shared with the account, or not there' },
  { key: 'lost', label: 'Writes, and its answer is lost' },
  { key: 'silent', label: 'Does not answer' },
]

type GoogleSessionKey = (typeof FAKE_GOOGLE_SESSIONS)[number]['key']

export type FakeApp = {
  /** The controls and the app's first page, as absolute addresses. */
  addresses(): { app: string; controls: string }
  close(): Promise<void>
  /** The controls under `/_fake`; everything else is the app's. */
  fetch(request: Request): Promise<Response>
  google: ReturnType<typeof createFakeGoogle>
  /** The app's own invoices, for a test that needs the id of one or reads what a page wrote. */
  repository: InvoiceRepository
  services: FakeGasServices
}

type Choices = { google: AnswerKey; googleSession: GoogleSessionKey; membership: MembershipKey }

function controlsPage(
  choices: Choices,
  jobControls: FakeJobControls<JobKey>,
  services: FakeGasServices,
  consent: FakeConsent,
  sheet: FakeAccountingSheet,
): Response {
  let mail = services.sent.map(
    ({ attachment, cc, subject, to }, index) =>
      html`<li>
        <a href="${MAIL_PATH}/${index}">${subject}</a> to ${to}${cc === undefined ? '' : `, ${cc}`}
        (${attachment === undefined ? 'nothing attached' : attachment.name})
        <form action="${MAIL_PATH}/${index}/return" method="post">
          <button type="submit">Return it as undeliverable</button>
        </form>
      </li>`,
  )
  let documents = [...services.documents.keys()].map(
    (fileId) =>
      html`<li><a href="${DOCUMENTS_PATH}/${encodeURIComponent(fileId)}">${fileId}</a></li>`,
  )
  let tabs = [...sheet.tabs].map(
    ([name, { rows }]) =>
      html`<li>
        <details>
          <summary>${name}: ${rows.length - 1} documents</summary>
          <table>
            ${rows.map(
              (row) =>
                html`<tr>
                  ${row.map((cell) => html`<td>${fakeCellText(cell)}</td>`)}
                </tr>`,
            )}
          </table>
        </details>
      </li>`,
  )

  return fakeControlsPage(
    'Fakturace',
    html`<h1>Fakturace on fakes</h1>
      <p>
        A database in memory with made-up invoices, gone when the process stops. None of them has a
        filed document, so only an invoice issued or edited here can be sent.
      </p>
      <section>
        <h2>Google sign-in</h2>
        <p>What <em>Přihlásit se přes Google</em> comes back with.</p>
        <ul>
          ${choiceList(`${CONTROLS_PATH}/google`, 'as', ANSWERS, choices.google)}
        </ul>
        <h3>Google session</h3>
        <p>
          What a request without a session meets when it goes to Google silently, as from another
          app. Once tried, it is not tried again for 10 minutes, nor after <em>Odhlásit se</em>.
        </p>
        <ul>
          ${choiceList(
            `${CONTROLS_PATH}/google-session`,
            'as',
            FAKE_GOOGLE_SESSIONS,
            choices.googleSession,
          )}
        </ul>
      </section>
      <section>
        <h2>Group-membership script</h2>
        <p>
          Asked about every group listed in Settings, which is <code>${FAKE_GROUP}</code> until
          somebody changes it, on every request. Fakturace keeps an answer 10 minutes, asked again
          in the background from 5 on, and a failure 1 minute; a sign-in always asks anew. So a
          change reaches somebody signed in with a delay, and a new sign-in at once.
        </p>
        <ul>
          ${choiceList(`${CONTROLS_PATH}/membership`, 'mode', MEMBERSHIP, choices.membership)}
        </ul>
      </section>
      <section>
        <h2>What left the app</h2>
        <h3>E-mails</h3>
        <p>
          A returned one marks its invoice once <em>Nedoručené e‑maily</em> runs, at the next
          quarter of an hour or below.
        </p>
        <ul>
          ${mail.length === 0 ? html`<li>none yet</li>` : mail}
        </ul>
        <h3>Documents on Drive</h3>
        <p>The document itself, as HTML: the converter to PDF is Google's.</p>
        <ul>
          ${documents.length === 0 ? html`<li>none yet</li>` : documents}
        </ul>
      </section>
      ${appAccountSection(CONTROLS_PATH, consent)}
      <section>
        <h2>The accountant's sheet</h2>
        <p>
          Written by <em>Tabulka pro účetní</em> on the hour or below, once the app's account is
          connected. A date stands as the number the sheet counts it by.
        </p>
        <ul>
          ${choiceList(`${CONTROLS_PATH}/sheet`, 'mode', SHEET_MODES, sheet.mode)}
        </ul>
        <ul>
          ${tabs.length === 0 ? html`<li>nothing written yet</li>` : tabs}
        </ul>
      </section>
      ${jobControls.section(JOBS_EXAMPLE)}
      <section>
        <h2>Business register</h2>
        <p>
          <code>10101013</code> is found with a DIČ, <code>20202020</code> without one,
          <code>30303030</code> cannot be reached, and any other IČO is not there.
        </p>
      </section>
      <section>
        <h2>Pages</h2>
        <p>
          <a href="${routes.auth.signIn.href()}">Sign in</a> ·
          <a href="${routes.invoices.index.href()}">Invoices</a> ·
          <a href="${routes.customers.index.href()}">Customers</a> ·
          <a href="${routes.settings.index.href()}">Settings</a>
        </p>
      </section>`,
  )
}

function answerOf(key: AnswerKey): FakeAccount | Error {
  return key === 'fail' ? new Error('the fake Google is failing') : FAKE_ACCOUNTS[key]
}

/** A filed document or a sent message, as it would be read; `null` for one there is not. */
function keptPage(pathname: string, services: FakeGasServices): Response | null {
  let name = decodeURIComponent(pathname.slice(pathname.lastIndexOf('/') + 1))
  let body: BodyInit | undefined
  if (pathname.startsWith(`${DOCUMENTS_PATH}/`)) {
    body = services.documents.get(name)?.bytes.toString('utf8')
  } else if (pathname.startsWith(`${MAIL_PATH}/`)) {
    body = services.sent[Number(name)]?.htmlBody
  }
  if (body === undefined) return null
  return new Response(body, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}

/**
 * Starts the app on the variables given, with its database in memory whatever `DATABASE_PATH` says,
 * the fake Google signing in somebody of the group and the fake services answering, and the
 * controls in front of it.
 */
export async function createFakeApp(environment: Environment): Promise<FakeApp> {
  let google = createFakeGoogle(answerOf('editor'))
  let membership = createFakeMembership(FAKE_GROUPS)
  let choices: Omit<Choices, 'googleSession'> = { google: 'editor', membership: 'answers' }
  let origin = environment.APP_ORIGIN ?? 'http://127.0.0.1'
  let services = createFakeGasServices(`${origin}${DOCUMENTS_PATH}`)
  let consent = createFakeAccountConsent(`fakturace.app@${FAKE_DOMAIN}`)
  let sheet = createFakeAccountingSheet()
  let jobControls = createFakeJobControls(CONTROLS_PATH, JOBS)
  let database: Database | undefined
  let app: Fakturace = await createFakturace(
    {
      ...environment,
      ACCOUNTING_SPREADSHEET_ID: 'fake-accounting-sheet',
      AUTHORIZED_DOMAIN: FAKE_DOMAIN,
      DATABASE_PATH: ':memory:',
      INITIAL_ADMIN_EMAIL: FAKE_ACCOUNTS.editor.email,
    },
    {
      checkMembership: membership.check,
      failsJob: jobControls.fails,
      fakeConsent: withFakeApis(consent, { 'sheets.googleapis.com': sheet.fetch }),
      fakeGoogle: google,
      fakeRegistry: createFakeRegistry(),
      fakeServices: services,
      lendDatabase: (lent) => {
        database = lent
      },
    },
  )

  await listFakeAccess(database!)

  /** Switches what a control names, or returns `false` for a choice it does not have. */
  async function change(control: string, request: Request): Promise<boolean> {
    if (control === 'google') {
      let chosen = await sentChoice(request, 'as', ANSWERS)
      if (chosen === null) return false
      choices.google = chosen
      google.answerAs(answerOf(chosen))
      return true
    }
    if (control === 'google-session') {
      let chosen = await sentChoice(request, 'as', FAKE_GOOGLE_SESSIONS)
      if (chosen !== null) google.answerSilentlyAs(chosen)
      return chosen !== null
    }
    if (control === 'sheet') {
      let chosen = await sentChoice(request, 'mode', SHEET_MODES)
      if (chosen !== null) sheet.setMode(chosen)
      return chosen !== null
    }
    let chosen = await sentChoice(request, 'mode', MEMBERSHIP)
    if (chosen === null) return false
    choices.membership = chosen
    membership.setMode(chosen === 'nobody' ? 'answers' : chosen)
    membership.setMembers(FAKE_GROUP, chosen === 'nobody' ? [] : FAKE_GROUPS[FAKE_GROUP]!.members)
    return true
  }

  async function answerControls(pathname: string, request: Request): Promise<Response> {
    if (request.method === 'GET') {
      if (pathname !== CONTROLS_PATH) {
        return keptPage(pathname, services) ?? new Response('Not Found', { status: 404 })
      }
      let session = google.googleSession()
      let googleSession = session instanceof Error ? 'login_required' : session
      return controlsPage({ ...choices, googleSession }, jobControls, services, consent, sheet)
    }

    let backToControls = new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
    let returned = new RegExp(`^${MAIL_PATH}/(\\d+)/return$`).exec(pathname)?.[1]
    if (returned !== undefined && services.returnMessage(Number(returned))) return backToControls
    if (pathname.startsWith(`${CONTROLS_PATH}/jobs/`)) {
      if (await jobControls.change(pathname, request, app.runJob)) return backToControls
    }

    if (await changeAppAccount(CONTROLS_PATH, request, consent, app.refreshAccount)) {
      return backToControls
    }

    let control = pathname.slice(CONTROLS_PATH.length + 1)
    if (!['google', 'google-session', 'membership', 'sheet'].includes(control)) {
      return new Response('Not Found', { status: 404 })
    }
    return (await change(control, request))
      ? backToControls
      : new Response('Unknown choice', { status: 400 })
  }

  return {
    addresses: () => ({
      app: new URL(routes.home.href(), origin).href,
      controls: new URL(CONTROLS_PATH, origin).href,
    }),
    close: () => app.close(),
    async fetch(request) {
      let { pathname } = new URL(request.url)
      return pathname === CONTROLS_PATH || pathname.startsWith(`${CONTROLS_PATH}/`)
        ? answerControls(pathname, request)
        : app.fetch(request)
    },
    google,
    repository: createInvoiceRepository(database!),
    services,
  }
}
