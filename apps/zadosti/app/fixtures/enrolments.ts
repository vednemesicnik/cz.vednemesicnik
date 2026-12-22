import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import type { FakeAccount } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { STAMP_FIELD } from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'

import { requests } from '../data/schema.generated.ts'
import { ENROLMENT_FORM_STAMP_PURPOSE } from '../domain/enrolment-form.ts'
import { type Environment, sessionSecrets } from '../environment.server.ts'
import { routes } from '../routes.ts'
import {
  ENVIRONMENT,
  lastCodeTo,
  type QueueApp,
  type QueueAppOptions,
  startQueueApp,
} from './queue-app.ts'

/*
 * The app for the enrolments' suites, with a roster to write to and the editors-in-chief's group
 * set, and an applicant's way through the form. Only tests import it.
 */

export const ENROLMENT_GROUP = 'sefredakce@vednemesicnik.test'

/** In the editors-in-chief's group. */
export const EVA: FakeAccount = {
  email: 'eva.kralova@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Eva Králová',
}

/** What makes a deployment take enrolments. */
export const ROSTER: Environment = {
  ROSTER_SOURCE_SECRET: 'roster-secret-of-at-least-32-characters',
  ROSTER_SOURCE_URL: 'https://publikace.vednemesicnik.test',
}

export const JAN = {
  email: 'jan.kovar@external.test',
  firstName: 'Jan',
  interest: 'Psaní reportáží, občas focení.',
  lastName: 'Kovář',
  phone: '604 123 456',
}

/** What of `JAN` must be nowhere but in the app. */
export const JAN_DATA = /Kovář|jan\.kovar|604 ?123|reportáž/

/** @param options.roster The roster in place of one nobody answers for. */
export function startEnrolments(options: QueueAppOptions = {}): Promise<QueueApp> {
  return startQueueApp(
    { decider: EVA, group: ENROLMENT_GROUP, kind: 'enrolment' },
    { ...options, environment: { ...ROSTER, ...options.environment } },
  )
}

/** The form as a browser sends it, drawn an hour ago, so nobody takes it for a bot's. */
export function enrolmentForm(fields: Record<string, string> = {}) {
  return {
    ...JAN,
    [STAMP_FIELD]: signFormStamp(
      ENROLMENT_FORM_STAMP_PURPOSE,
      sessionSecrets(ENVIRONMENT),
      Temporal.Now.instant().subtract({ hours: 1 }),
    ),
    ...fields,
  }
}

/** Sends an enrolment and proves its address, to the page after the code. */
export async function enrol(
  { browser: newBrowser, mailer }: QueueApp,
  fields: Record<string, string> = {},
): Promise<string> {
  let browser = newBrowser()
  let form = enrolmentForm(fields)
  let sent = await browser.post(routes.form.enrolment.create.href(), form)
  assert.equal(sent.status, 303, await sent.clone().text())
  let verified = await browser.post(routes.form.enrolment.verify.href(), {
    code: lastCodeTo(mailer, form.email),
  })
  assert.equal(verified.status, 303)
  assert.equal(verified.headers.get('Location'), routes.form.enrolment.sent.href())
  return (await browser.get(routes.form.enrolment.sent.href())).text()
}

/** The id of the enrolment from an address, `JAN`'s unless said otherwise. */
export async function enrolmentId({ database }: QueueApp, email = JAN.email): Promise<string> {
  let request = await database.findOne(requests, { where: { contact_email: email } })
  assert.ok(request !== null)
  return request.id
}

/** A page's words as a person reads them: without its head and tags, every space a plain one. */
export async function wordsOf(response: Response): Promise<string> {
  let page = await response.text()
  return page
    .slice(page.indexOf('<body'))
    .replace(/<(script|style)\b.*?<\/\1>/gs, '')
    .replace(/<\/?(b|span|strong|wbr)\b[^>]*>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
}
