import type { ActivityOverviewStore } from '../../data/activity-overview.server.ts'
import { viewRoster } from '../../domain/roster.ts'
import { viewSuggestions } from '../../domain/suggestions.ts'
import { now } from '../../domain/time.ts'
import { ActivityOverview } from '../../middleware/activity-overview.server.ts'
import type { Person } from '../../middleware/auth.server.ts'
import { Toasts } from '../../middleware/toasts.server.ts'
import type { ToastMessage } from '../../ui/toast/component.tsx'
import { driveView, type PageContext } from '../issues/render.tsx'
import { type ListView, listViewOf } from './list-address.ts'
import { type NewsroomDialog, NewsroomPage } from './newsroom-page.tsx'
import { rosterOf, sessionOf } from './page-context.ts'
import { takePersonMark } from './person-mark.ts'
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
  let [people, roles, suggestions, driveAccount, warned] = await Promise.all([
    rosterOf(context).listPeople(),
    rosterOf(context).listRoles(),
    suggestionsOf(context).list(now(), settled),
    driveView(context),
    (context.get(ActivityOverview) as ActivityOverviewStore).warned(now()),
  ])
  /* Without a role nobody is proposed, so an old address of the proposals shows the people (`16n`). */
  let offered: ListView =
    roles.length === 0 && asked.state === 'suggested' ? { ...asked, state: 'newsroom' } : asked
  let roster = viewRoster(people, offered)
  /* With the page there is, when the one asked for is gone (`16y`). */
  let view: ListView = { ...offered, page: roster.page }
  let mark = takePersonMark(sessionOf(context))
  let focusedId = roster.shown.find(({ id }) => id === mark?.focusedId)?.id ?? null

  return context.render(
    <NewsroomPage
      changedId={mark?.changedId ?? null}
      dialog={dialog}
      driveAccount={driveAccount}
      focusedId={focusedId}
      hasPeople={people.length > 0}
      hasRoles={roles.length > 0}
      hasSuggestions={suggestions.waiting.length > 0 || suggestions.settled !== null}
      isHeadingFocused={mark !== null && focusedId === null}
      person={editor}
      roster={roster}
      settledAt={settled?.at ?? null}
      suggestions={viewSuggestions(suggestions, view.query)}
      toasts={context.get(Toasts) as readonly ToastMessage[]}
      view={view}
      warned={warned}
    />,
    init,
  )
}
