import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createRosterStore, type RosterStore } from '../../data/roster.server.ts'
import { createSuggestionStore, type SuggestionStore } from '../../data/suggestions.server.ts'
import { now } from '../../domain/time.ts'
import { seedRoster } from '../../seed-roster.server.ts'
import { createTestApp, seedIssue, type TestApp, type TestBrowser } from '../../test-app.server.ts'

export type SuggestionSetting = {
  app: TestApp
  browser: TestBrowser
  issueId: string
  roster: RosterStore
  store: SuggestionStore
}

/** The seeded roster, an empty issue and an editor-in-chief signed in, for the proposals' tests. */
export async function withSuggestions(
  run: (setting: SuggestionSetting) => Promise<void>,
): Promise<void> {
  let app = await createTestApp()
  try {
    await seedRoster(app)
    let issueId = await seedIssue(app)
    let browser = app.browser()
    await browser.signInAs('jakub@vednemesicnik.test', 'Jakub Novák')
    let { database } = app
    let roster = createRosterStore(database)
    await run({ app, browser, issueId, roster, store: createSuggestionStore(database) })
  } finally {
    await app.close()
  }
}

/** The contribution that names the proposal of the address. */
export async function suggestionIdOf(store: SuggestionStore, email: string): Promise<string> {
  let { waiting } = await store.list(now())
  let suggestion = waiting.find((each) => each.email === email)
  if (suggestion === undefined) throw new Error('The address is no proposal.')
  return suggestion.id
}

export const SUGGESTED_LIST = '/newsroom?state=suggested'

/** The proposals' page, its hard spaces read as plain ones. */
export async function suggestedPage(browser: TestBrowser, path = SUGGESTED_LIST): Promise<string> {
  return (await textOf(browser.get(path))).replaceAll('\u00a0', ' ')
}

/** The card of the person, up to the next one. */
export function cardOf(html: string, name: string): string {
  let card = html.split('id="suggestion-').find((each) => each.includes(`>${name}</`))
  if (card === undefined) throw new Error(`No card of ${name}.`)
  return card
}

/** The address the page's _Vrátit_ posts to. */
export function undoOf(html: string): string {
  let found = /action="([^"]*undo=[^"]*)"/.exec(html)
  if (found === null) throw new Error('The page offers no undo.')
  return (found[1] ?? '').replaceAll('&amp;', '&')
}
