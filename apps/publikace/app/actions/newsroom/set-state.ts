import { UNDO_LABEL } from '../../domain/review.ts'
import {
  PERSON_CHANGED_TOAST,
  PERSON_GONE_TOAST,
  stateChangedToast,
  today,
} from '../../domain/roster-list.ts'
import type { RosterState } from '../../domain/roster.ts'
import { now, parseStamp, stamp } from '../../domain/time.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { editorAction } from '../issues/editor-action.ts'
import { notFound } from '../issues/not-found.ts'
import { formText } from '../issues/page-context.ts'
import { listViewOf, withView } from './list-address.ts'
import { backToList, backToPerson, editorOf, personIdOf, rosterOf } from './page-context.ts'
import { readDay } from './undo-address.ts'

function readState(value: string | null): RosterState | null {
  return value === 'former' || value === 'newsroom' ? value : null
}

/*
 * `16h`: the state changes at once, and the toast's _Vrátit_ takes back that very change, with the
 * day the person had left on. The toast's form carries no field but the token, so what _Vrátit_
 * needs is in its address.
 */
export const setStateAction = editorAction(routes.newsroom.setState, async (context) => {
  let id = personIdOf(context)
  let search = context.url.searchParams
  let to = readState(search.get('to') ?? formText(context, 'to'))
  if (id === null || to === null) return notFound()
  let store = rosterOf(context)
  let change = {
    at: now(),
    by: editorOf(context.auth.identity),
    id,
    isInNewsroom: to === 'newsroom',
  }
  let gone = () => {
    flashToast(context, PERSON_GONE_TOAST, 'error')
    return backToList(context)
  }

  let undone = parseStamp(search.get('undo'))
  if (undone !== null) {
    let outcome = await store.restoreState({
      ...change,
      leftOn: readDay(search.get('left')),
      undone,
    })
    if (outcome === 'gone') return gone()
    if (outcome === 'changed-meanwhile') flashToast(context, PERSON_CHANGED_TOAST, 'error')
    let person = await store.find(id)
    return person === null ? backToList(context) : backToPerson(context, person)
  }

  let outcome = await store.setState({ ...change, today: today() })
  if (outcome.kind === 'gone') return gone()
  if (outcome.kind === 'already') {
    /* Somebody else did it first, and _Vrátit_ would undo their step. */
    flashToast(context, stateChangedToast(outcome.name, to, outcome.hasRoles))
    return backToPerson(context, { id, name: outcome.name })
  }
  let undo = new URL(
    withView(routes.newsroom.setState.href({ id }), listViewOf(context)),
    context.url,
  )
  undo.searchParams.set('to', to === 'newsroom' ? 'former' : 'newsroom')
  undo.searchParams.set('undo', stamp(change.at))
  if (outcome.formerLeftOn !== null) {
    undo.searchParams.set('left', outcome.formerLeftOn.toString())
  }
  flashToast(context, stateChangedToast(outcome.name, to, outcome.hasRoles), 'neutral', {
    action: `${undo.pathname}${undo.search}`,
    label: UNDO_LABEL,
  })
  return backToPerson(context, { id, name: outcome.name })
})
