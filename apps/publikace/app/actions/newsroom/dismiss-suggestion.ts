import { redirect } from 'remix/response/redirect'

import { UNDO_LABEL } from '../../domain/review.ts'
import {
  dismissedToast,
  SUGGESTION_BACK_TOAST,
  SUGGESTION_GONE_TOAST,
} from '../../domain/suggestion-list.ts'
import { type ContributionKind, rosterEmail } from '../../domain/suggestion-rule.ts'
import { now, parseStamp } from '../../domain/time.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { editorAction } from '../issues/editor-action.ts'
import { notFound } from '../issues/not-found.ts'
import { formText } from '../issues/page-context.ts'
import { listHref, listViewOf, withView } from './list-address.ts'
import { backToList, sessionOf } from './page-context.ts'
import {
  backWithoutSuggestion,
  contributionIdOf,
  flashSettled,
  suggestionsOf,
} from './suggestion-context.ts'
import { SUGGESTION_EMAIL_FIELD, SUGGESTION_KIND_FIELD } from './suggestion-fields.ts'
import { undoAddress } from './undo-address.ts'

const KINDS: readonly ContributionKind[] = ['article', 'artworks']

/*
 * `16r`: at once and without a dialog, for the kinds of contribution the card showed. The card
 * stays where it was until the next load, so the queue does not move under the hand, and both it and
 * the toast offer _Vrátit_.
 */
export const dismissSuggestionAction = editorAction(routes.newsroom.dismiss, async (context) => {
  let id = contributionIdOf(context)
  if (id === null) return notFound()
  let suggestions = suggestionsOf(context)
  let view = listViewOf(context)
  let back = () => redirect(listHref(view), 303)
  let at = now()

  let undone = parseStamp(context.url.searchParams.get('undo'))
  if (undone !== null) {
    if (await suggestions.restore({ at, undone })) {
      flashToast(context, SUGGESTION_BACK_TOAST)
      return back()
    }
    flashToast(context, SUGGESTION_GONE_TOAST, 'error')
    return backToList(context, null)
  }

  let sentKinds = context.get(FormData).getAll(SUGGESTION_KIND_FIELD)
  let outcome = await suggestions.dismiss({
    at,
    email: rosterEmail(formText(context, SUGGESTION_EMAIL_FIELD)),
    kinds: KINDS.filter((kind) => sentKinds.includes(kind)),
  })
  if (outcome.kind === 'gone' || outcome.kind === 'taken') {
    return backWithoutSuggestion(context, outcome, false)
  }
  let toast = dismissedToast(outcome.suggestion)
  if (outcome.kind === 'already') {
    /* Somebody else did it first, and _Vrátit_ would undo their step. */
    flashToast(context, toast)
    return backToList(context, null)
  }
  let contributionId = outcome.suggestion.id
  flashSettled(sessionOf(context), { at, id: contributionId })
  flashToast(context, toast, 'neutral', {
    action: undoAddress(withView(routes.newsroom.dismiss.href({ id: contributionId }), view), at),
    label: UNDO_LABEL,
  })
  return back()
})
