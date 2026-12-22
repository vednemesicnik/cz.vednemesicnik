import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { UNDO_LABEL } from '../../domain/review.ts'
import { PERSON_CHANGED_TOAST, PERSON_GONE_UNSAVED_TOAST } from '../../domain/roster-list.ts'
import { byLastWord, isFoundBy, lastWord, type RosterPerson } from '../../domain/roster.ts'
import {
  addressAssignedToast,
  SUGGESTION_BACK_TOAST,
  SUGGESTION_GONE_TOAST,
} from '../../domain/suggestion-list.ts'
import { rosterEmail } from '../../domain/suggestion-rule.ts'
import type { Suggestion } from '../../domain/suggestions.ts'
import { now, parseStamp } from '../../domain/time.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { editorAction } from '../issues/editor-action.ts'
import { notFound } from '../issues/not-found.ts'
import { formText } from '../issues/page-context.ts'
import { type PageContext, REFUSED } from '../issues/render.tsx'
import { FIND_PARAM } from './assign-dialog.tsx'
import { listHref, listViewOf, readQuery, withView } from './list-address.ts'
import type { NewsroomDialog } from './newsroom-page.tsx'
import { backToList, editorOf, rosterOf } from './page-context.ts'
import { renderList } from './render-list.tsx'
import { backWithoutSuggestion, contributionIdOf, suggestionsOf } from './suggestion-context.ts'
import {
  isReturnSeen,
  SUGGESTION_EMAIL_FIELD,
  SUGGESTION_PERSON_FIELD,
  withReturnSeen,
} from './suggestion-fields.ts'
import { undoAddress } from './undo-address.ts'

/** How many people the dialog lists; the search narrows the rest. */
const MAX_PEOPLE = 6

/** Those the search finds in both states who do not have the address yet, the namesakes first. */
function findPeople(
  people: readonly RosterPerson[],
  { email, namesakes }: Suggestion,
  find: string,
): RosterPerson[] {
  let isNamesake = (person: RosterPerson) => namesakes.some(({ id }) => id === person.id)
  return people
    .filter((person) => !person.emails.includes(email) && isFoundBy(person, find))
    .toSorted(
      (left, right) =>
        Number(isNamesake(right)) - Number(isNamesake(left)) || byLastWord(left, right),
    )
}

/**
 * What the dialog looks for on arrival: the surname the last contribution came with, or a namesake's, when they
 * have only another name the address came with.
 */
function firstSearch({ namesakes, sentNames }: Suggestion): string {
  let surname = lastWord(sentNames[0]!)
  let isFound = namesakes.some((person) => isFoundBy(person, surname))
  return isFound || namesakes.length === 0 ? surname : lastWord(namesakes[0]!.name)
}

async function assignDialog(
  context: PageContext,
  suggestion: Suggestion,
  isMissing: boolean,
): Promise<NewsroomDialog> {
  let view = listViewOf(context)
  let { email, id, namesakes } = suggestion
  /* Only the first opening looks for a surname and chooses the only namesake: a search the editor
     emptied lists everybody, and a later one leaves the choice to them. */
  let sentFind = context.url.searchParams.get(FIND_PARAM)
  let find = readQuery(sentFind ?? firstSearch(suggestion))
  let found = findPeople(await rosterOf(context).listPeople(), suggestion, find)
  let action = new URL(withView(routes.newsroom.assign.href({ id }), view), context.url)
  action.searchParams.set(FIND_PARAM, find)
  return {
    action: withReturnSeen(`${action.pathname}${action.search}`, suggestion),
    cancelHref: listHref(view),
    chosenId: sentFind === null && !isMissing && namesakes.length === 1 ? namesakes[0]!.id : null,
    email,
    find,
    isAnybodyLeftOut: suggestion.formerHolders.length > 0,
    isMissing,
    kind: 'assign',
    more: Math.max(0, found.length - MAX_PEOPLE),
    people: found.slice(0, MAX_PEOPLE),
    searchAction: routes.newsroom.askAssign.href({ id }),
    view,
  }
}

/* `16q`: whose address it is, with the people of the same surname listed on arrival. */
export const askAssignSuggestionAction = editorAction(
  routes.newsroom.askAssign,
  async (context) => {
    let id = contributionIdOf(context)
    if (id === null) return notFound()
    let standing = await suggestionsOf(context).find(id, now())
    if (standing.kind !== 'waiting') return backWithoutSuggestion(context, standing, false)
    return renderList(
      context,
      context.auth.identity,
      await assignDialog(context, standing.suggestion, false),
    )
  },
)

/** The toast's _Vrátit_: the address leaves the person, and the proposal comes back with it. */
async function unassign(
  context: Parameters<typeof backToList>[0] & Parameters<typeof flashToast>[0],
  input: {
    by: ReturnType<typeof editorOf>
    contributionId: string
    personId: string
    undone: Temporal.Instant
  },
): Promise<Response> {
  let suggestions = suggestionsOf(context)
  let outcome = await suggestions.unassign({ ...input, at: now() })
  if (outcome === 'gone') flashToast(context, PERSON_GONE_UNSAVED_TOAST, 'error')
  else if (outcome === 'changed-meanwhile') flashToast(context, PERSON_CHANGED_TOAST, 'error')
  else {
    let isBack = (await suggestions.find(input.contributionId, now())).kind === 'waiting'
    flashToast(context, isBack ? SUGGESTION_BACK_TOAST : SUGGESTION_GONE_TOAST)
  }
  return backToList(context, null)
}

export const assignSuggestionAction = editorAction(routes.newsroom.assign, async (context) => {
  let contributionId = contributionIdOf(context)
  if (contributionId === null) return notFound()
  let by = editorOf(context.auth.identity)
  let search = context.url.searchParams
  let undone = parseStamp(search.get('undo'))
  if (undone !== null) {
    let personId = search.get(SUGGESTION_PERSON_FIELD)
    if (!isRowId(personId)) return notFound()
    return unassign(context, { by, contributionId, personId, undone })
  }

  let suggestions = suggestionsOf(context)
  let email = rosterEmail(formText(context, SUGGESTION_EMAIL_FIELD))
  let standing = await suggestions.findByEmail(email, now(), {
    isReturnSeen: isReturnSeen(context),
  })
  if (standing.kind !== 'waiting') return backWithoutSuggestion(context, standing, true)
  let personId = formText(context, SUGGESTION_PERSON_FIELD)
  if (!isRowId(personId)) {
    return renderList(
      context,
      context.auth.identity,
      await assignDialog(context, standing.suggestion, true),
      { status: REFUSED },
    )
  }

  let at = now()
  let outcome = await suggestions.assign({
    at,
    by,
    email,
    isReturnSeen: isReturnSeen(context),
    personId,
  })
  switch (outcome.kind) {
    case 'assigned':
      flashToast(context, addressAssignedToast(outcome, email), 'neutral', {
        action: undoAddress(
          withView(
            routes.newsroom.assign.href({ id: standing.suggestion.id }),
            listViewOf(context),
          ),
          at,
          { [SUGGESTION_PERSON_FIELD]: personId },
        ),
        label: UNDO_LABEL,
      })
      return backToList(context, null)
    case 'person-gone':
      flashToast(context, PERSON_GONE_UNSAVED_TOAST, 'error')
      return backToList(context, null)
    default:
      return backWithoutSuggestion(context, outcome, true)
  }
})
