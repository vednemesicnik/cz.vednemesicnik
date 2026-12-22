import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createRosterRoleStore, type RosterRoleStore } from '../../../data/roster-roles.server.ts'
import { createRosterStore, type RosterStore } from '../../../data/roster.server.ts'
import type { RosterRole } from '../../../domain/roster.ts'
import { seedRoster } from '../../../seed-roster.server.ts'
import {
  createTestApp,
  seedAdmin,
  type TestApp,
  type TestBrowser,
} from '../../../test-app.server.ts'

export const ROLES_PAGE = '/newsroom/roles'

export type RolesSetting = {
  app: TestApp
  /** Marie, an administrator. */
  browser: TestBrowser
  /** Jakub, an editor-in-chief who is none. */
  editor: TestBrowser
  /** The list of the roles as Marie sees it. */
  page(): Promise<string>
  role(name: string): Promise<RosterRole>
  roles: RosterRoleStore
  roster: RosterStore
}

/** The app with the seeded roster and its eight roles. */
export async function withRoles(run: (setting: RolesSetting) => Promise<void>): Promise<void> {
  let app = await createTestApp()
  try {
    await seedAdmin(app, 'marie@vednemesicnik.test')
    await seedRoster(app)
    let roster = createRosterStore(app.database)
    let browser = app.browser()
    await browser.signInAs('marie@vednemesicnik.test', 'Marie Horáková')
    let editor = app.browser()
    await editor.signInAs('jakub@vednemesicnik.test', 'Jakub Novák')
    await run({
      app,
      browser,
      editor,
      page: () => textOf(browser.get(ROLES_PAGE)),
      async role(name) {
        let found = (await roster.listRoles()).find((one) => one.name === name)
        if (found === undefined) throw new Error(`${name} is not a role of the roster.`)
        return found
      },
      roles: createRosterRoleStore(app.database),
      roster,
    })
  } finally {
    await app.close()
  }
}
