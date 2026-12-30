import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import type { RefusedAdministrator } from '@vednemesicnik/server-kit/sign-in/administrator-steps.server.ts'
import type { AdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import { membership } from '../../auth/membership.server.ts'
import type { BoardStore } from '../../data/boards.server.ts'
import type { TaskStore } from '../../data/tasks.server.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import type { PageContext } from './change-steps.ts'
import type { SettingsQuestion } from './settings-dialog.tsx'
import { SettingsPage } from './settings-page.tsx'

type PageState = {
  /** The dialog over the page. */
  question?: SettingsQuestion
  refusedAdministrator?: RefusedAdministrator
}

/** Draws Settings, with a form as it was refused or a dialog over it. */
export type RenderSettings = (
  context: PageContext,
  person: SignedInPerson,
  state?: PageState,
  init?: ResponseInit,
) => Promise<Response>

/**
 * The page of Settings (`20a`), for every action that answers with it. The administrator's own
 * membership also tells what each row says of its group: that they are not in it, or that the
 * service no longer knows it (`20d`); when the service does not answer, no row says anything.
 */
export function createRenderSettings({
  administrators,
  boards,
  domain,
  host,
  settingsChanges,
  tasks,
}: {
  administrators: AdministratorStore
  boards: BoardStore
  /** Without the `@`. */
  domain: string
  /** The app's own host, which a board's address is shown on. */
  host: string
  settingsChanges: SettingsChangeStore
  tasks: TaskStore
}): RenderSettings {
  return async (context, person, state = {}, init) => {
    let [admins, listed, groups, taskCounts, latestChange] = await Promise.all([
      administrators.list(),
      boards.list(),
      membership(context as Parameters<typeof membership>[0], person),
      tasks.countByBoard(),
      settingsChanges.latest(),
    ])

    return context.render(
      <SettingsPage
        administrators={admins}
        boards={listed}
        domain={domain}
        host={host}
        latestChange={latestChange}
        membership={groups}
        person={person}
        question={state.question}
        refusedAdministrator={state.refusedAdministrator}
        taskCounts={taskCounts}
        toast={takeToast(context)}
      />,
      init,
    )
  }
}
