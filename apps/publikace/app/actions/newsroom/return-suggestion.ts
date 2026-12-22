import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { UNDO_LABEL } from '../../domain/review.ts'
import {
  PERSON_CHANGED_TOAST,
  PERSON_GONE_UNSAVED_TOAST,
  stateChangedToast,
  today,
} from '../../domain/roster-list.ts'
import { SUGGESTION_BACK_TOAST, SUGGESTION_GONE_TOAST } from '../../domain/suggestion-list.ts'
import { rosterEmail } from '../../domain/suggestion-rule.ts'
import type { Suggestion } from '../../domain/suggestions.ts'
import { now, parseStamp } from '../../domain/time.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { editorAction } from '../issues/editor-action.ts'
import { notFound } from '../issues/not-found.ts'
import { formText } from '../issues/page-context.ts'
import { type PageContext, REFUSED } from '../issues/render.tsx'
import { listHref, listViewOf, withView } from './list-address.ts'
import type { NewsroomDialog } from './newsroom-page.tsx'
import { backToList, editorOf, rosterOf } from './page-context.ts'
import { renderList } from './render-list.tsx'
import { backWithoutSuggestion, contributionIdOf, suggestionsOf } from './suggestion-context.ts'
import { SUGGESTION_EMAIL_FIELD, SUGGESTION_PERSON_FIELD } from './suggestion-fields.ts'
import { readDay, undoAddress } from './undo-address.ts'

/** The day the person had left on, in the address of _Vrátit_. */
const LEFT_PARAM = 'left'

function returnDialog(
  context: PageContext,
  suggestion: Suggestion,
  isMissing: boolean,
): NewsroomDialog {
  let view = listViewOf(context)
  return {
    action: withView(routes.newsroom.returnPerson.href({ id: suggestion.id }), view),
    cancelHref: listHref(view),
    isMissing,
    kind: 'return',
    suggestion,
  }
}

/* `16v`: who returns, where more people outside the newsroom have the address. With one of them the
   card itself says who, so there is nothing to ask. */
export const askReturnSuggestionAction = editorAction(
  routes.newsroom.askReturn,
  async (context) => {
    let id = contributionIdOf(context)
    if (id === null) return notFound()
    let standing = await suggestionsOf(context).find(id, now())
    if (standing.kind !== 'waiting') return backWithoutSuggestion(context, standing, false)
    if (standing.suggestion.formerHolders.length < 2) return backToList(context, null)
    return renderList(
      context,
      context.auth.identity,
      returnDialog(context, standing.suggestion, false),
    )
  },
)

/** The toast's _Vrátit_: the person is outside again since the day they had left on. */
async function undoReturn(
  context: Parameters<typeof backToList>[0] & Parameters<typeof flashToast>[0],
  input: {
    by: ReturnType<typeof editorOf>
    contributionId: string
    leftOn: Temporal.PlainDate | null
    personId: string
    undone: Temporal.Instant
  },
): Promise<Response> {
  let outcome = await rosterOf(context).restoreState({
    at: now(),
    by: input.by,
    id: input.personId,
    isInNewsroom: false,
    leftOn: input.leftOn,
    undone: input.undone,
  })
  if (outcome === 'gone') flashToast(context, PERSON_GONE_UNSAVED_TOAST, 'error')
  else if (outcome === 'changed-meanwhile') flashToast(context, PERSON_CHANGED_TOAST, 'error')
  else {
    let standing = await suggestionsOf(context).find(input.contributionId, now())
    flashToast(context, standing.kind === 'waiting' ? SUGGESTION_BACK_TOAST : SUGGESTION_GONE_TOAST)
  }
  return backToList(context, null)
}

/* `16t`: at once, the same change of the state as in the list (`16h`), while the proposal stands. */
export const returnSuggestionAction = editorAction(
  routes.newsroom.returnPerson,
  async (context) => {
    let contributionId = contributionIdOf(context)
    if (contributionId === null) return notFound()
    let by = editorOf(context.auth.identity)
    let search = context.url.searchParams
    let undone = parseStamp(search.get('undo'))
    if (undone !== null) {
      let personId = search.get(SUGGESTION_PERSON_FIELD)
      if (!isRowId(personId)) return notFound()
      let leftOn = readDay(search.get(LEFT_PARAM))
      return undoReturn(context, { by, contributionId, leftOn, personId, undone })
    }

    let suggestions = suggestionsOf(context)
    let email = rosterEmail(formText(context, SUGGESTION_EMAIL_FIELD))
    let personId = formText(context, SUGGESTION_PERSON_FIELD)
    if (!isRowId(personId)) {
      let standing = await suggestions.findByEmail(email, now())
      if (standing.kind !== 'waiting') return backWithoutSuggestion(context, standing, true)
      if (standing.suggestion.formerHolders.length < 2) return backToList(context, null)
      return renderList(
        context,
        context.auth.identity,
        returnDialog(context, standing.suggestion, true),
        { status: REFUSED },
      )
    }

    let at = now()
    let outcome = await suggestions.returnPerson({ at, by, email, personId, today: today() })
    switch (outcome.kind) {
      case 'already':
        /* Somebody else did it first, and _Vrátit_ would undo their step. */
        flashToast(context, stateChangedToast(outcome.name, 'newsroom', outcome.hasRoles))
        return backToList(context, null)
      case 'changed': {
        let { formerLeftOn, hasRoles, name } = outcome
        flashToast(context, stateChangedToast(name, 'newsroom', hasRoles), 'neutral', {
          action: undoAddress(
            withView(
              routes.newsroom.returnPerson.href({ id: contributionId }),
              listViewOf(context),
            ),
            at,
            {
              [SUGGESTION_PERSON_FIELD]: personId,
              ...(formerLeftOn === null ? {} : { [LEFT_PARAM]: formerLeftOn.toString() }),
            },
          ),
          label: UNDO_LABEL,
        })
        return backToList(context, null)
      }
      case 'changed-meanwhile':
        flashToast(context, PERSON_CHANGED_TOAST, 'error')
        return backToList(context, null)
      case 'person-gone':
        flashToast(context, PERSON_GONE_UNSAVED_TOAST, 'error')
        return backToList(context, null)
      default:
        return backWithoutSuggestion(context, outcome, true)
    }
  },
)
