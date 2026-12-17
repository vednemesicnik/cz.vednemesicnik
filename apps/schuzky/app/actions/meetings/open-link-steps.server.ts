import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'

import { now } from '../../domain/time.ts'
import { sessionSecrets } from '../../environment.server.ts'
import { routes } from '../../routes.ts'
import { ENVIRONMENT } from '../../test-app.server.ts'
import { type Browser, create, GUEST, keyOf, organiser, testApp } from './meeting-steps.server.ts'
import { VISITOR_FORM_PURPOSE } from './render-visitor.tsx'

/*
 * What the tests of the open link do in the app: read its path, answer its dialogs and send its
 * form. Every step works in `testApp`, the app of the running test.
 */

/** The open link's path as the organiser's block shows it, `''` while there is none. */
export async function sharedPathOf(browser: Browser, key: string): Promise<string> {
  let html = await (await browser.get(routes.meetings.show.href({ key }))).text()
  return new RegExp(`/m/${key}/o/[A-Za-z0-9_-]{43}`).exec(html)?.[0] ?? ''
}

/** Sends one of the open link's dialogs as the page at `ask` draws it. */
export async function answerDialog(
  browser: Browser,
  ask: string,
  action: string,
  fields: Record<string, string> = {},
): Promise<Response> {
  let html = await (await browser.get(ask)).text()
  let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
  let replacing = /name="replacing" type="hidden" value="([a-z0-9]+)"/.exec(html)?.[1]
  return browser.post(action, {
    _csrf: csrf,
    ...(replacing === undefined ? {} : { replacing }),
    ...fields,
  })
}

export const VISITOR = 'klara.benesova@external.test'

/** The open link's form as a visitor sends it, drawn an hour ago so the honeypot lets it by. */
export async function visitorSend(
  browser: Browser,
  path: string,
  fields: Record<string, string> = {},
  values: string[] = ['yes', 'no'],
): Promise<Response> {
  let html = await (await browser.get(path)).text()
  /* The card after a send is drawn once; the next reading is the form. */
  if (!/name="slot-/.test(html)) html = await (await browser.get(path)).text()
  return sendDrawn(browser, path, html, fields, values)
}

/** The visitor's form as drawn in `html`, sent with its own token and slots. */
export function sendDrawn(
  browser: Browser,
  path: string,
  html: string,
  fields: Record<string, string> = {},
  values: string[] = ['yes', 'no'],
): Promise<Response> {
  let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
  let ids = [...new Set([...html.matchAll(/name="slot-([a-z0-9]+)"/g)].map((match) => match[1]))]
  let body: Record<string, string> = {
    _csrf: csrf,
    drawnAt: signFormStamp(
      VISITOR_FORM_PURPOSE,
      sessionSecrets(ENVIRONMENT),
      now().subtract({ hours: 1 }),
    ),
    email: VISITOR,
    intent: 'send',
    name: 'Klára Benešová',
  }
  ids.forEach((id, index) => {
    if (values[index] !== undefined) body[`slot-${id}`] = values[index]
  })
  return browser.post(path, { ...body, ...fields })
}

/** The path of the newest confirmation link to `email`. */
export function confirmationPath(email = VISITOR): string {
  let notice = [...testApp.notices.outbox]
    .reverse()
    .find((each) => each.kind === 'vote-confirmation' && each.to === email)
  return notice === undefined ? '' : new URL(notice.link).pathname
}

/** A meeting with the open link, Ondra invited, and the link's path. */
export async function meetingWithLink(fields: Record<string, string | string[]> = {}) {
  let jakub = await organiser()
  let key = keyOf(await create(jakub, { group: [], invitee: [GUEST], open_link: 'on', ...fields }))
  return { jakub, key, path: await sharedPathOf(jakub, key) }
}
