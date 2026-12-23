import { viewActivity } from '../../../domain/activity-list.ts'
import { today } from '../../../domain/roster-list.ts'
import { now } from '../../../domain/time.ts'
import { ActivityOverview } from '../../../middleware/activity-overview.server.ts'
import { Toasts } from '../../../middleware/toasts.server.ts'
import { routes } from '../../../routes.ts'
import type { ToastMessage } from '../../../ui/toast/component.tsx'
import { editorAction } from '../../issues/editor-action.ts'
import { driveView } from '../../issues/render.tsx'
import { sessionOf } from '../page-context.ts'
import { takePersonMark } from '../person-mark.ts'
import { activityViewOf } from './activity-address.ts'
import { ActivityPage } from './activity-page.tsx'

/** `18a`: how everybody stands in the round that runs, under the filter of the address. */
export const showActivityAction = editorAction(routes.newsroom.activity.index, async (context) => {
  let { filter, page } = activityViewOf(context)
  let [overview, driveAccount] = await Promise.all([
    context.get(ActivityOverview).read(now()),
    driveView(context),
  ])
  let list = overview === null ? null : viewActivity(overview.entries, { filter, page })
  let mark = takePersonMark(sessionOf(context))
  let focusedId = list?.shown.find(({ person }) => person.id === mark?.focusedId)?.person.id
  return context.render(
    <ActivityPage
      changedId={mark?.changedId ?? null}
      driveAccount={driveAccount}
      focusedId={focusedId ?? null}
      isHeadingFocused={mark !== null && focusedId === undefined}
      overview={
        overview === null || list === null
          ? null
          : { beginsOn: overview.beginsOn, filter, list, today: today() }
      }
      person={context.auth.identity}
      toasts={context.get(Toasts) as readonly ToastMessage[]}
    />,
  )
})
