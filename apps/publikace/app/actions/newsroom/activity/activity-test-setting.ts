import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'

import { activityRounds, rosterPeople } from '../../../data/schema.generated.ts'
import { seedActivityStates } from '../../../seed-activity-states.server.ts'
import { seedRoster } from '../../../seed-roster.server.ts'
import { createTestApp, type TestApp, type TestBrowser } from '../../../test-app.server.ts'

export type ActivitySetting = {
  app: TestApp
  browser: TestBrowser
  /** The person's round and how it ended. */
  roundOf(name: string): Promise<{ id: string; outcome: string | null }>
}

/** Somebody in every state the page shows, and an editor-in-chief signed in. */
export async function withActivityStates(
  run: (setting: ActivitySetting) => Promise<void>,
): Promise<void> {
  let app = await createTestApp()
  try {
    await seedRoster(app)
    await seedActivityStates(app)
    let browser = app.browser()
    await browser.signInAs('jakub@vednemesicnik.test', 'Jakub Novák')
    await run({
      app,
      browser,
      async roundOf(name) {
        let person = await app.database.findOne(rosterPeople, { where: { name } })
        let round = await app.database.findOne(activityRounds, {
          where: { person_id: person?.id ?? '' },
        })
        if (round === null) throw new Error(`${name} has no round.`)
        return round
      },
    })
  } finally {
    await app.close()
  }
}

/** The page, its hard spaces read as plain ones and without the marks that hold a word together. */
export async function activityPage(
  browser: TestBrowser,
  path = '/newsroom/activity',
): Promise<string> {
  let html = await textOf(browser.get(path))
  return html.replaceAll('\u00a0', ' ').replaceAll('\u2060', '')
}

/** The table's row of the person, without the list the phone shows after the table. */
export function rowOf(html: string, name: string): string {
  let table = html.split('<ul aria-label')[0] ?? ''
  let row = table.split(/(?=<div [^>]*role="row")/).find((each) => each.includes(`>${name}</a>`))
  if (row === undefined) throw new Error(`No row of ${name}.`)
  return row
}

/** The names in the table, in its order. */
export function namesOf(html: string): string[] {
  let cells = html.matchAll(/<div role="cell"[^>]*><a [^>]*>([^<]+)<\/a>/g)
  return [...cells].map(([, name]) => name ?? '')
}
