import { redirect } from 'remix/response/redirect'

import {
  ACTIVITY_CHANGED_TOAST,
  ACTIVITY_OVER_TOAST,
  activityConfirmedToast,
  activityOutsideToast,
  activityReopenedToast,
} from '../../../domain/activity-overview-text.ts'
import { filterOf, listedEntries } from '../../../domain/activity-list.ts'
import { UNDO_LABEL } from '../../../domain/review.ts'
import { PERSON_GONE_TOAST } from '../../../domain/roster-list.ts'
import { now, parseStamp } from '../../../domain/time.ts'
import { ActivityOverview } from '../../../middleware/activity-overview.server.ts'
import { flashToast } from '../../../middleware/toasts.server.ts'
import { routes } from '../../../routes.ts'
import { editorAction } from '../../issues/editor-action.ts'
import { notFound } from '../../issues/not-found.ts'
import { personIdOf as rowIdOf, sessionOf } from '../page-context.ts'
import { flashPersonMark, type PersonMark } from '../person-mark.ts'
import { undoAddress } from '../undo-address.ts'
import { activityHref, activityViewOf, confirmHref } from './activity-address.ts'

/*
 * `18d`: the answer holds at once and the person leaves the list, where the focus goes to whoever
 * took their place. The toast's _Vrátit_ takes back that very answer; the store refuses it once
 * anything has changed since.
 */
export const confirmActivityAction = editorAction(
  routes.newsroom.activity.confirm,
  async (context) => {
    let roundId = rowIdOf(context)
    if (roundId === null) return notFound()
    let store = context.get(ActivityOverview)
    let view = activityViewOf(context)
    let at = now()
    let back = (mark: PersonMark) => {
      flashPersonMark(sessionOf(context), mark)
      return redirect(activityHref(view), 303)
    }

    let undone = parseStamp(context.url.searchParams.get('undo'))
    if (undone !== null) {
      let reopened = await store.reopen(roundId, undone)
      if (reopened === null) {
        flashToast(context, ACTIVITY_CHANGED_TOAST, 'error')
        return back({ changedId: null, focusedId: null })
      }
      let overview = await store.read(at)
      let entry = overview?.entries.find(({ person }) => person.id === reopened.personId)
      let filter = entry === undefined ? view.filter : filterOf(entry.state)
      flashToast(context, activityReopenedToast(reopened.name, filter))
      return back({ changedId: reopened.personId, focusedId: reopened.personId })
    }

    let listed = async () => {
      let overview = await store.read(at)
      return listedEntries(overview?.entries ?? [], view.filter)
    }
    let place = (await listed()).findIndex((entry) => entry.roundId === roundId)
    let outcome = await store.confirm(roundId, at)
    switch (outcome.kind) {
      case 'already':
        /* Somebody else did it first, and _Vrátit_ would undo their answer. */
        flashToast(context, activityConfirmedToast(outcome.name, outcome.beginsOn))
        break
      case 'confirmed':
        flashToast(context, activityConfirmedToast(outcome.name, outcome.beginsOn), 'neutral', {
          action: undoAddress(confirmHref(roundId, view), at),
          label: UNDO_LABEL,
        })
        break
      case 'gone':
        flashToast(context, PERSON_GONE_TOAST, 'error')
        break
      case 'outside':
        flashToast(context, activityOutsideToast(outcome.name), 'error')
        break
      case 'over':
        flashToast(context, ACTIVITY_OVER_TOAST)
        break
    }
    let left = await listed()
    let next = place === -1 ? undefined : left[Math.min(place, left.length - 1)]
    return back({ changedId: null, focusedId: next?.person.id ?? null })
  },
)
