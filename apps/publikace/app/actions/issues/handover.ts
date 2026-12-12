import { redirect } from 'remix/response/redirect'

import type { HandoverOutcome } from '../../data/articles.server.ts'
import {
  ALREADY_CANCELLED_TOAST,
  alreadyHandedOverToast,
  alreadyProofreadingToast,
  CANCEL_FAILED_TOAST,
  cancelTooLateToast,
  closedCancelToast,
  closedHandOverToast,
  HAND_OVER_FAILED_TOAST,
  HANDED_OVER_TOAST,
  HANDOVER_CANCELLED_TOAST,
} from '../../domain/handover.ts'
import { UNDO_LABEL } from '../../domain/review.ts'
import { now, parseStamp, stamp } from '../../domain/time.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { detailHref, filterOf } from './detail-href.ts'
import { flashSettled } from './detail-marks.ts'
import { editorAction } from './editor-action.ts'
import { articleOf } from './find-article.ts'
import { notFound } from './not-found.ts'
import { articlesOf } from './page-context.ts'
import { flashRace } from './race-toast.ts'
import { issuesOf, type PageContext } from './render.tsx'

/** The undo's stamp from the address, or `null` for a step that is not one. */
function undoOf(context: PageContext): Temporal.Instant | null {
  return parseStamp(context.url.searchParams.get('undo'))
}

/*
 * `12k`, `12l`: the handover at once, then back to the detail with a toast whose _Vrátit_
 * cancels this very handover. With `?undo=`, it is that _Vrátit_ after a cancellation: the
 * cancelled handover stands again whole, its own time and its place in the digest included.
 */
export const handOverAction = editorAction(routes.issues.handOver, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  let article = issue === null ? null : await articleOf(context, issue, context.params.id)
  if (issue === null || article === null) return notFound()
  let back = () => redirect(detailHref(issue, filterOf(context)), 303)
  if (issue.closedAt !== null) {
    flashToast(context, closedHandOverToast(issue.name))
    return back()
  }
  let undo = undoOf(context)
  let editor = context.auth.identity
  let outcome: HandoverOutcome
  try {
    outcome =
      undo === null
        ? await articlesOf(context).articles.handOver(
            article.id,
            { email: editor.email, name: editor.displayName || null },
            now(),
          )
        : await articlesOf(context).articles.restoreHandover(article.id, undo)
  } catch {
    flashToast(context, HAND_OVER_FAILED_TOAST, 'error')
    return back()
  }
  switch (outcome.kind) {
    case 'done':
      /* _Vrátit_ answers with the row itself, as it does in `13b`, and leaves it where it
         stands: after an undo its own state already puts it there. */
      if (undo === null) {
        flashSettled(context, { at: null, id: article.id, state: 'writing' })
        flashToast(context, HANDED_OVER_TOAST, 'neutral', {
          action: `${routes.issues.cancelHandover.href({ id: String(article.id), name: issue.name })}?undo=${encodeURIComponent(stamp(outcome.at))}`,
          label: UNDO_LABEL,
        })
      }
      return back()
    case 'handed-over':
      flashRace(context, alreadyHandedOverToast(outcome.step, now()))
      return back()
    case 'proofreading':
      flashRace(context, alreadyProofreadingToast(outcome.step))
      return back()
    case 'not-handed-over':
      flashRace(context, ALREADY_CANCELLED_TOAST)
      return back()
    case 'gone':
      return notFound()
  }
})

/*
 * `12k`, `12l`: the cancellation at once, with _Vrátit_ that restores the handover. With
 * `?undo=`, it is the _Vrátit_ after a handover, and takes back only that one.
 */
export const cancelHandoverAction = editorAction(routes.issues.cancelHandover, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  let article = issue === null ? null : await articleOf(context, issue, context.params.id)
  if (issue === null || article === null) return notFound()
  let back = () => redirect(detailHref(issue, filterOf(context)), 303)
  if (issue.closedAt !== null) {
    flashToast(context, closedCancelToast(issue.name))
    return back()
  }
  let undo = undoOf(context)
  let outcome: HandoverOutcome
  try {
    outcome = await articlesOf(context).articles.cancelHandover(
      article.id,
      now(),
      undo ?? undefined,
    )
  } catch {
    flashToast(context, CANCEL_FAILED_TOAST, 'error')
    return back()
  }
  switch (outcome.kind) {
    case 'done': {
      if (undo === null) {
        let at = article.handover === null ? null : stamp(article.handover.at)
        flashSettled(context, { at, id: article.id, state: 'handedOver' })
        flashToast(context, HANDOVER_CANCELLED_TOAST, 'neutral', {
          action: `${routes.issues.handOver.href({ id: String(article.id), name: issue.name })}?undo=${encodeURIComponent(stamp(outcome.at))}`,
          label: UNDO_LABEL,
        })
      }
      return back()
    }
    case 'handed-over':
      flashRace(context, alreadyHandedOverToast(outcome.step, now()))
      return back()
    case 'proofreading':
      flashRace(context, cancelTooLateToast(outcome.step))
      return back()
    case 'not-handed-over':
      flashRace(context, ALREADY_CANCELLED_TOAST)
      return back()
    case 'gone':
      return notFound()
  }
})
