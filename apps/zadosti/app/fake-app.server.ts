import { FAKE_ENVELOPE_SECRET } from '@vednemesicnik/server-kit/fake-envelope-secret.ts'
import { createFakeMailer } from '@vednemesicnik/server-kit/mail/fake-mailer.server.ts'
import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { STAMP_FIELD } from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'

import {
  createFakeGoogle,
  FAKE_GOOGLE_SESSIONS,
  type FakeAccount,
} from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import { changeAppAccount } from '@vednemesicnik/server-kit/app-account/fake-consent-controls.server.ts'
import { createFakeRegister, withFakeRegister } from './google/fake-register.server.ts'
import { createFakeAccountConsent } from './fake-account-consent.server.ts'
import { DONATION_FORM_STAMP_PURPOSE } from './domain/donation-form.ts'
import { ENROLMENT_FORM_STAMP_PURPOSE } from './domain/enrolment-form.ts'
import { FORM_STAMP_PURPOSE } from './domain/request-form.ts'
import { type Environment, sessionSecrets } from './environment.server.ts'
import {
  ANSWERS,
  type AnswerKey,
  CONTROLS_PATH,
  controlsPage,
  MODES,
  REGISTER_MODES,
  ROSTER_MODES,
  type RosterKey,
  SEED_MANY,
  type StatusCall,
} from './fake-controls-page.ts'
import { FAKE_DONORS } from './fake-donors.ts'
import {
  APPLICANTS,
  CANDIDATES,
  ENROLLEES,
  FAKE_ACCOUNTS,
  FAKE_DOMAIN,
  FAKE_GROUPS,
  FAKE_ROSTER,
} from './fake-people.ts'
import { DECLARATION_FIELD, DETAILS_FIELD } from './actions/form/membership/upload-form.tsx'
import { createScanFiles, type ScanFiles } from './data/scan-files.server.ts'
import { MEMBERSHIP_FORM_STAMP_PURPOSE } from './domain/membership-form.ts'
import { now } from './domain/time.ts'
import { fakePdf, fakePhoto, shownDetailsIn } from './fake-declarations.server.ts'
import { createFakeRoster } from './roster/fake-roster.server.ts'
import { createRoster } from './roster/roster.server.ts'
import { routes } from './routes.ts'
import { createZadosti, type Zadosti } from './zadosti.server.ts'

/*
 * The app on a `:memory:` database, for trying the pages in a browser (`pnpm app:fake`), with a
 * page of controls under `/_fake` that exists only here: `createAppRouter()` knows nothing of it,
 * and nothing in this file is reachable from `createZadosti`. Each fake of what the app calls has its
 * switches on this page: the Google sign-in, the membership script, the mail service, the
 * newsroom's roster and the members' sheet with its shared drive. A fake caller of the status API
 * asks it as Schůzky would.
 */

/**
 * The status API's secret for Schůzky in the fake deployment, public like everything here: the
 * controls sign with it to ask as Schůzky would.
 */
export const FAKE_STATUS_SECRET = 'fake-schuzky-status-secret-not-for-production'

/* Where Publikace's fake listens, whose roster an accepted enrolment is written to. */
const FAKE_ROSTER_URL = 'http://127.0.0.1:44110'

export type FakeApp = {
  /** The controls and the app's first pages, as absolute addresses. */
  addresses(): { admin: string; app: string; controls: string }
  close(): Promise<void>
  /** The controls under `/_fake`; everything else is the app's. */
  fetch(request: Request): Promise<Response>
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
  let consent = createFakeAccountConsent(`zadosti.app@${FAKE_DOMAIN}`)
  let register = createFakeRegister()
  let mailer = createFakeMailer()
  let membership = createFakeMembership(FAKE_GROUPS)
  let fakeRoster = createFakeRoster(FAKE_ROSTER)
  let publikace = createRoster({
    now,
    source: { origin: FAKE_ROSTER_URL, secret: FAKE_ENVELOPE_SECRET, url: FAKE_ROSTER_URL },
  })
  let rosterKey: RosterKey = 'answers'
  let areScansFailing = false
  let storedScans = createScanFiles(':memory:')
  let scanFiles: ScanFiles = {
    ...storedScans,
    async write(id, bytes) {
      if (areScansFailing) throw new Error('the fake folder of declarations is failing')
      await storedScans.write(id, bytes)
    },
  }
  let asked = () => (rosterKey === 'publikace' ? publikace : fakeRoster.roster)
  let app: Zadosti = await createZadosti(
    {
      AUTHORIZED_DOMAIN: FAKE_DOMAIN,
      ADMIN_EMAIL: FAKE_ACCOUNTS.administrator.email,
      /* Every seeded request takes one e-mail of the day. */
      PUBLIC_MAIL_PER_DAY: '10000',
      ...environment,
      DATABASE_PATH: ':memory:',
      MEMBERSHIP_FOLDER_ID: 'fake-membership-folder',
      MEMBERSHIP_SPREADSHEET_ID: 'fake-membership-sheet',
      ROSTER_SOURCE_SECRET: FAKE_ENVELOPE_SECRET,
      ROSTER_SOURCE_URL: FAKE_ROSTER_URL,
      /* Portál's fake signs its question of what waits with the fakes' shared secret, so a
         running Portál fake can ask this one. */
      SOURCE_SECRET_PORTAL: FAKE_ENVELOPE_SECRET,
      STATUS_SECRET_SCHUZKY: FAKE_STATUS_SECRET,
    },
    {
      fakeConsent: withFakeRegister(consent, register),
      fakeGoogle: google,
      mailer: mailer.send,
      membership: membership.check,
      roster: {
        accept: (question) => asked().accept(question),
        lookUp: (question) => asked().lookUp(question),
      },
      scanFiles,
    },
  )
  let origin = environment.APP_ORIGIN ?? 'http://127.0.0.1'
  let seeds = 0
  let lastSeed: string | null = null

  function seedRequest(): Promise<string> {
    let applicant = APPLICANTS[seeds % APPLICANTS.length] ?? APPLICANTS[0]!
    let { firstName, lastName } = applicant
    return seed(routes.form.account, FORM_STAMP_PURPOSE, applicant.email, {
      firstName,
      lastName,
      role: 'member',
    })
  }

  function seedDonation(): Promise<string> {
    let { email, ...fields } = FAKE_DONORS[seeds % FAKE_DONORS.length] ?? FAKE_DONORS[0]!
    return seed(routes.form.donation, DONATION_FORM_STAMP_PURPOSE, email, {
      ...fields,
      year: String(Temporal.Now.zonedDateTimeISO('Europe/Prague').year - 1),
    })
  }

  function seedEnrolment(): Promise<string> {
    let { email, ...fields } = ENROLLEES[seeds % ENROLLEES.length] ?? ENROLLEES[0]!
    return seed(routes.form.enrolment, ENROLMENT_FORM_STAMP_PURPOSE, email, fields)
  }

  function seedMembership(): Promise<string> {
    let candidate = CANDIDATES[seeds % CANDIDATES.length] ?? CANDIDATES[0]!
    let { age, email, ...fields } = candidate
    let born = Temporal.Now.plainDateISO('Europe/Prague').subtract({ days: 60, years: age })
    let declaration = seeds % 2 === 0 ? fakePdf() : fakePhoto()
    return seed(
      routes.form.membership,
      MEMBERSHIP_FORM_STAMP_PURPOSE,
      email,
      { ...fields, birthDate: `${born.day}. ${born.month}. ${born.year}` },
      declaration,
    )
  }

  /** Seeds one, or as many as the button says; the report is of the last one. */
  async function seedAsked(request: Request, seedOne: () => Promise<string>): Promise<string> {
    let isMany = new URL(request.url).searchParams.get('count') === String(SEED_MANY)
    let report = ''
    for (let left = isMany ? SEED_MANY : 1; left > 0; left -= 1) report = await seedOne()
    return report
  }

  /**
   * Sends a form and the code it mailed, as its visitor's browser does; says how it ended.
   *
   * @param declaration The signed declaration, which an application for membership ends with.
   * @param name What the address is before its `@`; past the first few it takes a number.
   */
  async function seed(
    form: (typeof routes.form)[keyof typeof routes.form],
    stampPurpose: string,
    name: string,
    fields: Record<string, string | readonly string[]>,
    declaration?: Uint8Array<ArrayBuffer>,
  ): Promise<string> {
    let email = `${name}${seeds < APPLICANTS.length ? '' : seeds}@external.test`
    /* TEST-NET-1, one bucket a seed; outside production the app counts `X-Forwarded-For`. */
    let headers = new Headers({ Origin: origin, 'X-Forwarded-For': `192.0.2.${(seeds % 250) + 1}` })
    seeds += 1

    let body = new URLSearchParams({
      email,
      /* Drawn an hour ago, so the honeypot takes it for a person's. */
      [STAMP_FIELD]: signFormStamp(
        stampPurpose,
        sessionSecrets(environment),
        Temporal.Now.instant().subtract({ hours: 1 }),
      ),
    })
    for (let [field, value] of Object.entries(fields)) {
      for (let each of [value].flat()) body.append(field, each)
    }
    let sent = await app.fetch(
      new Request(new URL(form.index.href(), origin), {
        body,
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
      return `The form from ${email} sent no code (${sent.status}); is the mail service failing, or has the kind no group?`
    }

    headers.set('Cookie', cookie)
    let verified = await app.fetch(
      new Request(new URL(form.verify.href(), origin), {
        body: new URLSearchParams({ code: mailed.subject.slice('Kód '.length) }),
        headers,
        method: 'POST',
      }),
    )
    if (verified.status !== 303) {
      return `The code from ${email} was refused (${verified.status}).`
    }
    if (declaration !== undefined) {
      /* The cookie of a proved draft carries the token the code step's did. */
      let signature = await app.fetch(
        new Request(new URL(routes.form.membership.signature.href(), origin), { headers }),
      )
      let upload = new FormData()
      upload.set(DETAILS_FIELD, shownDetailsIn(await signature.text()))
      upload.set(DECLARATION_FIELD, new File([declaration], 'declaration'))
      let sentWhole = await app.fetch(
        new Request(new URL(routes.form.membership.submit.href(), origin), {
          body: upload,
          headers,
          method: 'POST',
        }),
      )
      if (sentWhole.headers.get('Location') !== routes.form.membership.sent.href()) {
        return `The declaration from ${email} was not stored (${sentWhole.status}).`
      }
    }
    return `The request from ${email} waits.`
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
          rosterKey,
          fakeRoster,
          mailer,
          lastStatus,
          lastSeed,
          areScansFailing,
          consent,
          register,
        )
      }
      if (pathname === `${CONTROLS_PATH}/membership` && request.method === 'POST') {
        let chosen = (await request.formData()).get('mode')
        let found = MODES.find((each) => each.key === chosen)
        if (found === undefined) return new Response('Unknown mode', { status: 400 })
        membership.setMode(found.key)
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname === `${CONTROLS_PATH}/roster` && request.method === 'POST') {
        let chosen = (await request.formData()).get('mode')
        let found = ROSTER_MODES.find((each) => each.key === chosen)
        if (found === undefined) return new Response('Unknown mode', { status: 400 })
        rosterKey = found.key
        if (found.key !== 'publikace') fakeRoster.setMode(found.key)
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname === `${CONTROLS_PATH}/register` && request.method === 'POST') {
        let chosen = (await request.formData()).get('mode')
        let found = REGISTER_MODES.find((each) => each.key === chosen)
        if (found === undefined) return new Response('Unknown mode', { status: 400 })
        register.setMode(found.key)
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname === `${CONTROLS_PATH}/roster/erase` && request.method === 'POST') {
        fakeRoster.eraseAccepted()
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname === `${CONTROLS_PATH}/request` && request.method === 'POST') {
        lastSeed = await seedAsked(request, seedRequest)
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname === `${CONTROLS_PATH}/donation` && request.method === 'POST') {
        lastSeed = await seedAsked(request, seedDonation)
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname === `${CONTROLS_PATH}/enrolment` && request.method === 'POST') {
        lastSeed = await seedAsked(request, seedEnrolment)
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname === `${CONTROLS_PATH}/membership-application` && request.method === 'POST') {
        lastSeed = await seedAsked(request, seedMembership)
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname === `${CONTROLS_PATH}/scans` && request.method === 'POST') {
        areScansFailing = (await request.formData()).get('fail') === 'yes'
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
      if (
        request.method === 'POST' &&
        (await changeAppAccount(CONTROLS_PATH, request, consent, app.refreshAccount))
      ) {
        return new Response(null, { headers: { Location: CONTROLS_PATH }, status: 303 })
      }
      if (pathname.startsWith(`${CONTROLS_PATH}/`))
        return new Response('Not Found', { status: 404 })
      return app.fetch(request)
    },
  }
}
