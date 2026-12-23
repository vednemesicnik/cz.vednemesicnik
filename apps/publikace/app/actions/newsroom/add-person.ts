import { conflictErrors } from '../../domain/person-conflict.ts'
import {
  EMPTY_DATE_HINT,
  type PersonFieldError,
  type PersonInput,
  PREFILLED_DATE_HINT,
} from '../../domain/public/roster-form.ts'
import { ADD_PERSON_LABEL, personAddedToast, today } from '../../domain/roster-list.ts'
import type { RosterRole } from '../../domain/roster.ts'
import { now } from '../../domain/time.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { editorAction } from '../issues/editor-action.ts'
import { type PageContext, REFUSED } from '../issues/render.tsx'
import { listHref, listViewOf, personHref, withView } from './list-address.ts'
import type { NewsroomDialog } from './newsroom-page.tsx'
import { backToAdded, backToList, editorOf, rosterOf } from './page-context.ts'
import { checkSentPerson, readSentPerson, redrawnErrors, ROLE_GONE_ERROR } from './person-input.ts'
import { renderList } from './render-list.tsx'

function addDialog(
  context: PageContext,
  roles: readonly RosterRole[],
  {
    dateHint,
    errors,
    focusedEmail,
    values,
  }: {
    dateHint: string
    errors: readonly PersonFieldError[]
    focusedEmail: number | null
    values: PersonInput
  },
): NewsroomDialog {
  let view = listViewOf(context)
  return {
    form: {
      action: withView(routes.newsroom.add.href(), view),
      cancelHref: listHref(view),
      confirmLabel: 'Přidat',
      dateHint,
      errors,
      focusedEmail,
      head: null,
      pendingLabel: 'Přidává se…',
      roles: roles.map(({ id, name }) => ({ id, name })),
      shownAt: null,
      suggestion: null,
      today: today().toString(),
      values,
    },
    kind: 'form',
    title: ADD_PERSON_LABEL,
  }
}

/* `16e`, today already in the date. Without any role there is nothing to choose from, so the list
   says what comes first instead. */
export const newPersonAction = editorAction(routes.newsroom.new, async (context) => {
  let roles = await rosterOf(context).listRoles()
  if (roles.length === 0) return backToList(context)
  let values = { emails: [''], joinedOn: today().toString(), name: '', roleIds: [] }
  return renderList(
    context,
    context.auth.identity,
    addDialog(context, roles, {
      dateHint: PREFILLED_DATE_HINT,
      errors: [],
      focusedEmail: null,
      values,
    }),
  )
})

export const addPersonAction = editorAction(routes.newsroom.add, async (context) => {
  let editor = context.auth.identity
  let roles = await rosterOf(context).listRoles()
  let { focusedEmail, hasRoleGone, input } = readSentPerson(
    context.get(FormData),
    roles.map(({ id }) => id),
  )
  let form = (errors: readonly PersonFieldError[], status: number, offered = roles) =>
    renderList(
      context,
      editor,
      addDialog(context, offered, {
        dateHint: input.joinedOn === '' ? EMPTY_DATE_HINT : PREFILLED_DATE_HINT,
        errors,
        focusedEmail,
        values: input,
      }),
      { status },
    )
  if (focusedEmail !== null) return form(redrawnErrors({ hasRoleGone }), 200)

  let checked = checkSentPerson({ hasRoleGone, input }, today().toString())
  if (!checked.ok) return form(checked.errors, REFUSED)
  let outcome = await rosterOf(context).add({
    at: now(),
    by: editorOf(editor),
    person: checked.person,
  })
  if (outcome.kind === 'email-taken' || outcome.kind === 'same-name') {
    return form(
      conflictErrors(outcome, { emails: input.emails, hrefOf: personHref, isNew: true }),
      REFUSED,
    )
  }
  if (outcome.kind === 'role-gone') {
    return form([ROLE_GONE_ERROR], REFUSED, await rosterOf(context).listRoles())
  }
  flashToast(context, personAddedToast(checked.person.name))
  return backToAdded(context, outcome.id)
})
