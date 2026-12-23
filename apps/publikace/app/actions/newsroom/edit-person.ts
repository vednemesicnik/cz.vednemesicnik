import { conflictErrors } from '../../domain/person-conflict.ts'
import {
  EMPTY_DATE_HINT,
  type PersonFieldError,
  type PersonInput,
} from '../../domain/public/roster-form.ts'
import {
  FIRST_ROLE_SAVED_TOAST,
  lastChangeLine,
  offWebNote,
  PERSON_CHANGED_TOAST,
  PERSON_GONE_TOAST,
  PERSON_GONE_UNSAVED_TOAST,
  PERSON_SAVED_TOAST,
  STATE_LABELS,
  today,
} from '../../domain/roster-list.ts'
import { type RosterPerson, type RosterRole, stateOf } from '../../domain/roster.ts'
import { now, parseStamp, stamp } from '../../domain/time.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { editorAction } from '../issues/editor-action.ts'
import { notFound } from '../issues/not-found.ts'
import { formText } from '../issues/page-context.ts'
import { type PageContext, REFUSED } from '../issues/render.tsx'
import { listHref, listViewOf, personHref, withView } from './list-address.ts'
import type { NewsroomDialog } from './newsroom-page.tsx'
import { backToList, backToPerson, editorOf, personIdOf, rosterOf } from './page-context.ts'
import { checkSentPerson, readSentPerson, redrawnErrors, ROLE_GONE_ERROR } from './person-input.ts'
import { renderList } from './render-list.tsx'

function editDialog(
  context: PageContext,
  roles: readonly RosterRole[],
  person: RosterPerson,
  {
    errors,
    focusedEmail,
    shownAt,
    values,
  }: {
    errors: readonly PersonFieldError[]
    focusedEmail: number | null
    shownAt: string
    values: PersonInput
  },
): NewsroomDialog {
  let view = listViewOf(context)
  return {
    form: {
      action: withView(routes.newsroom.edit.href({ id: person.id }), view),
      cancelHref: listHref(view),
      confirmLabel: 'Uložit',
      dateHint: EMPTY_DATE_HINT,
      errors,
      focusedEmail,
      head: {
        lastChange: lastChangeLine(person.changedAt, person.changedBy),
        note: offWebNote(person),
        state: STATE_LABELS[stateOf(person)],
      },
      pendingLabel: 'Ukládá se…',
      roles: roles.map(({ id, name }) => ({ id, name })),
      shownAt,
      suggestion: null,
      today: today().toString(),
      values,
    },
    kind: 'form',
    title: 'Upravit člověka',
  }
}

/* `16f`: the record as it is. An address of somebody erased meanwhile leads back to the list. */
export const askEditPersonAction = editorAction(routes.newsroom.askEdit, async (context) => {
  let id = personIdOf(context)
  if (id === null) return notFound()
  let person = await rosterOf(context).find(id)
  if (person === null) {
    flashToast(context, PERSON_GONE_TOAST, 'error')
    return backToList(context)
  }
  return renderList(
    context,
    context.auth.identity,
    editDialog(context, await rosterOf(context).listRoles(), person, {
      errors: [],
      focusedEmail: null,
      shownAt: stamp(person.changedAt),
      values: {
        emails: person.emails.length === 0 ? [''] : person.emails,
        joinedOn: person.joinedOn?.toString() ?? '',
        name: person.name,
        roleIds: person.roles.map((role) => role.id),
      },
    }),
  )
})

/*
 * `16f`, `16g`: saved only over the record the form showed. What somebody else changed or erased
 * meanwhile closes the dialog with the reason, before any message of a field.
 */
export const editPersonAction = editorAction(routes.newsroom.edit, async (context) => {
  let id = personIdOf(context)
  if (id === null) return notFound()
  let store = rosterOf(context)
  let gone = () => {
    flashToast(context, PERSON_GONE_UNSAVED_TOAST, 'error')
    return backToList(context)
  }

  let person = await store.find(id)
  if (person === null) return gone()
  let changedMeanwhile = () => {
    flashToast(context, PERSON_CHANGED_TOAST, 'error')
    return backToPerson(context, person)
  }
  let shownAt = parseStamp(formText(context, 'shownAt'))
  if (shownAt === null || stamp(shownAt) !== stamp(person.changedAt)) return changedMeanwhile()

  let roles = await store.listRoles()
  let { focusedEmail, hasRoleGone, input } = readSentPerson(
    context.get(FormData),
    roles.map((role) => role.id),
  )
  let form = (errors: readonly PersonFieldError[], status: number, offered = roles) =>
    renderList(
      context,
      context.auth.identity,
      editDialog(context, offered, person, {
        errors,
        focusedEmail,
        shownAt: stamp(shownAt),
        values: input,
      }),
      { status },
    )
  if (focusedEmail !== null) return form(redrawnErrors({ hasRoleGone }), 200)

  let checked = checkSentPerson({ hasRoleGone, input }, today().toString())
  if (!checked.ok) return form(checked.errors, REFUSED)
  let outcome = await store.edit({
    at: now(),
    by: editorOf(context.auth.identity),
    id,
    person: checked.person,
    shownAt,
  })
  switch (outcome.kind) {
    case 'saved':
      flashToast(
        context,
        person.isInNewsroom && person.roles.length === 0
          ? FIRST_ROLE_SAVED_TOAST
          : PERSON_SAVED_TOAST,
      )
      return backToPerson(context, person)
    case 'email-taken':
    case 'same-name':
      return form(
        conflictErrors(outcome, { emails: input.emails, hrefOf: personHref, isNew: false }),
        REFUSED,
      )
    case 'role-gone':
      return form([ROLE_GONE_ERROR], REFUSED, await store.listRoles())
    case 'changed-meanwhile':
      return changedMeanwhile()
    case 'gone':
      return gone()
  }
})
