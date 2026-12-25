import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { createTestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import type { FakeAccount } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { STAMP_FIELD } from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'

import { DECLARATION_FIELD, DETAILS_FIELD } from '../actions/form/membership/upload-form.tsx'
import { requests } from '../data/schema.generated.ts'
import { MEMBERSHIP_FORM_STAMP_PURPOSE } from '../domain/membership-form.ts'
import { sessionSecrets } from '../environment.server.ts'
import { fakePdf, shownDetailsIn } from '../fake-declarations.server.ts'
import { routes } from '../routes.ts'
import {
  ENVIRONMENT,
  lastCodeTo,
  ORIGIN,
  type QueueApp,
  type QueueAppOptions,
  startQueueApp,
} from './queue-app.ts'

/*
 * The app for the suites of applications for membership, with the leadership's group set, and an
 * applicant's way through the form. Only tests import it.
 */

export const MEMBERSHIP_GROUP = 'vedeni@vednemesicnik.test'

/** In the leadership's group. */
export const VERA: FakeAccount = {
  email: 'vera.mala@vednemesicnik.test',
  hostedDomain: 'vednemesicnik.test',
  name: 'Věra Malá',
}

/** An adult; `birthDate` is overridden for a minor. */
export const ADAM = {
  address: 'Květná 12, 370 01 České Budějovice',
  birthDate: '14. 5. 2001',
  email: 'adam.rezek@external.test',
  firstName: 'Adam',
  lastName: 'Řezek',
  phone: '604 123 456',
}

/** What of `ADAM` must be nowhere but in the app. */
export const ADAM_DATA = /Řezek|adam\.rezek|604 ?123|Květná|2001/

const { membership } = routes.form

type Browser = ReturnType<typeof createTestBrowser>

export function startMemberships(options: QueueAppOptions = {}): Promise<QueueApp> {
  return startQueueApp({ decider: VERA, group: MEMBERSHIP_GROUP, kind: 'membership' }, options)
}

/** The form as a browser sends it, drawn an hour ago, so nobody takes it for a bot's. */
export function membershipForm(fields: Record<string, string> = {}) {
  return {
    ...ADAM,
    [STAMP_FIELD]: signFormStamp(
      MEMBERSHIP_FORM_STAMP_PURPOSE,
      sessionSecrets(ENVIRONMENT),
      Temporal.Now.instant().subtract({ hours: 1 }),
    ),
    ...fields,
  }
}

/** Fills the form in and enters the code, and answers with what the code led to. */
export async function prove(
  { mailer }: QueueApp,
  browser: Browser,
  fields: Record<string, string> = {},
): Promise<Response> {
  let form = membershipForm(fields)
  let sent = await browser.post(membership.create.href(), form)
  assert.equal(sent.status, 303, await sent.clone().text())
  return browser.post(membership.verify.href(), { code: lastCodeTo(mailer, form.email) })
}

/** A browser whose application waits for the signed declaration. */
export async function withDraft(
  zadosti: QueueApp,
  fields: Record<string, string> = {},
): Promise<Browser> {
  let browser = zadosti.browser()
  let proven = await prove(zadosti, browser, fields)
  assert.equal(proven.headers.get('Location'), membership.signature.href())
  return browser
}

/** Sends the signature page's form with a file, a PDF unless said otherwise; `null` for none. */
export async function upload(
  browser: Browser,
  bytes: Uint8Array<ArrayBuffer> | null = fakePdf(),
  details?: string,
): Promise<Response> {
  let body = new FormData()
  body.set(DETAILS_FIELD, details ?? (await shownDetails(browser)))
  body.set(DECLARATION_FIELD, new File(bytes === null ? [] : [bytes], 'prohlaseni.pdf'))
  return browser.request(membership.submit.href(), {
    body,
    headers: { Origin: ORIGIN },
    method: 'POST',
  })
}

/** What the signature page's form carries of the details it shows; empty without the page. */
export async function shownDetails(browser: Browser): Promise<string> {
  return shownDetailsIn(await (await browser.get(membership.signature.href())).text())
}

/** The request from an address, `ADAM`'s unless said otherwise, or `null`. */
export function requestFrom({ database }: QueueApp, email = ADAM.email) {
  return database.findOne(requests, { where: { contact_email: email } })
}
