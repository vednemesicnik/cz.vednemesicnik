import { viewRoster } from '../../domain/roster.ts'
import type { Person } from '../../middleware/auth.server.ts'
import { Toasts } from '../../middleware/toasts.server.ts'
import type { ToastMessage } from '../../ui/toast/component.tsx'
import { driveView, type PageContext } from '../issues/render.tsx'
import { listViewOf } from './list-address.ts'
import { type NewsroomDialog, NewsroomPage } from './newsroom-page.tsx'
import { rosterOf, sessionOf } from './page-context.ts'
import { takePersonChanged } from './person-mark.ts'

/** The list as the address says (`16a`), with a dialog over it where one was asked for. */
export async function renderList(
  context: PageContext,
  editor: Person,
  dialog?: NewsroomDialog,
  init?: ResponseInit,
): Promise<Response> {
  let view = listViewOf(context)
  let [people, roles, driveAccount] = await Promise.all([
    rosterOf(context).listPeople(),
    rosterOf(context).listRoles(),
    driveView(context),
  ])
  let mark = takePersonChanged(sessionOf(context))

  return context.render(
    <NewsroomPage
      changedId={mark?.id ?? null}
      dialog={dialog}
      driveAccount={driveAccount}
      hasPeople={people.length > 0}
      hasRoles={roles.length > 0}
      isHeadingFocused={mark !== null}
      person={editor}
      roster={viewRoster(people, view)}
      toasts={context.get(Toasts) as readonly ToastMessage[]}
      view={view}
    />,
    init,
  )
}
