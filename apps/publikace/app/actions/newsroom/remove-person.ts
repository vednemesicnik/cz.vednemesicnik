import { PERSON_GONE_TOAST } from '../../domain/roster-list.ts'
import { isOnWeb } from '../../domain/roster.ts'
import { now } from '../../domain/time.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { editorAction } from '../issues/editor-action.ts'
import { notFound } from '../issues/not-found.ts'
import { listHref, listViewOf, withView } from './list-address.ts'
import {
  administratorsOnly,
  backToList,
  backToPerson,
  personIdOf,
  roleLost,
  rosterOf,
} from './page-context.ts'
import { renderList } from './render-list.tsx'

/* `16i`: the erasure on a person's request, an administrator's alone. */
export const askRemovePersonAction = editorAction(routes.newsroom.askRemove, async (context) => {
  let editor = context.auth.identity
  if (!editor.isAdmin) return administratorsOnly()
  let id = personIdOf(context)
  if (id === null) return notFound()
  let person = await rosterOf(context).find(id)
  if (person === null) {
    flashToast(context, PERSON_GONE_TOAST, 'error')
    return backToList(context)
  }
  let view = listViewOf(context)
  return renderList(context, editor, {
    action: withView(routes.newsroom.remove.href({ id }), view),
    cancelHref: listHref(view),
    emails: person.emails,
    isOnWeb: isOnWeb(person),
    kind: 'remove',
    name: person.name,
  })
})

/* The same sentence whether this step or somebody else's erased the record: it is gone. */
export const removePersonAction = editorAction(routes.newsroom.remove, async (context) => {
  if (!context.auth.identity.isAdmin) return roleLost(context)
  let id = personIdOf(context)
  if (id === null) return notFound()
  let person = await rosterOf(context).find(id)
  await rosterOf(context).remove(id, now())
  flashToast(context, PERSON_GONE_TOAST)
  /* Erased by somebody else already, they left no name to find their place by. */
  return person === null ? backToList(context) : backToPerson(context, person)
})
