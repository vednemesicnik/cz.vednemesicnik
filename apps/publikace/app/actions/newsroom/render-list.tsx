import { viewRoster } from '../../domain/roster.ts'
import { viewSuggestions } from '../../domain/suggestions.ts'
import { now } from '../../domain/time.ts'
import type { Person } from '../../middleware/auth.server.ts'
import { Toasts } from '../../middleware/toasts.server.ts'
import type { ToastMessage } from '../../ui/toast/component.tsx'
import { driveView, type PageContext } from '../issues/render.tsx'
import { type ListView, listViewOf } from './list-address.ts'
import { type NewsroomDialog, NewsroomPage } from './newsroom-page.tsx'
import { rosterOf, sessionOf } from './page-context.ts'
import { takePersonChanged } from './person-mark.ts'
import { suggestionsOf, takeSettled } from './suggestion-context.ts'

/** The list as the address says (`16a`), with a dialog over it where one was asked for. */
export async function renderList(
  context: PageContext,
  editor: Person,
  dialog?: NewsroomDialog,
  init?: ResponseInit,
): Promise<Response> {
  let asked = listViewOf(context)
  let settled = takeSettled(sessionOf(context))
  let [people, roles, suggestions, driveAccount] = await Promise.all([
    rosterOf(context).listPeople(),
    rosterOf(context).listRoles(),
    suggestionsOf(context).list(now(), settled),
    driveView(context),
  ])
  /* Without a role nobody is proposed, so an old address of the proposals shows the people (`16n`). */
  let view: ListView =
    roles.length === 0 && asked.state === 'suggested' ? { ...asked, state: 'newsroom' } : asked
  let mark = takePersonChanged(sessionOf(context))

  return context.render(
    <NewsroomPage
      changedId={mark?.id ?? null}
      dialog={dialog}
      driveAccount={driveAccount}
      hasPeople={people.length > 0}
      hasRoles={roles.length > 0}
      hasSuggestions={suggestions.waiting.length > 0 || suggestions.settled !== null}
      isHeadingFocused={mark !== null}
      person={editor}
      roster={viewRoster(people, view)}
      settledAt={settled?.at ?? null}
      suggestions={viewSuggestions(suggestions, view.query)}
      toasts={context.get(Toasts) as readonly ToastMessage[]}
      view={view}
    />,
    init,
  )
}
