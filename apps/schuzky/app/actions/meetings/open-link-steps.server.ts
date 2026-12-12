import { routes } from '../../routes.ts'
import type { Browser } from './meeting-steps.server.ts'

/*
 * What the tests of the open link do in the app: read its path and answer its dialogs. Every step
 * works in `testApp`, the app of the running test.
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
  let replacing = /name="replacing" type="hidden" value="(\d+)"/.exec(html)?.[1]
  return browser.post(action, {
    _csrf: csrf,
    ...(replacing === undefined ? {} : { replacing }),
    ...fields,
  })
}
