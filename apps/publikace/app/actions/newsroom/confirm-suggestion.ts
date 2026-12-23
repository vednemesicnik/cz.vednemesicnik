import {
  EMPTY_DATE_HINT,
  type PersonFieldError,
  type PersonInput,
  PREFILLED_DATE_HINT,
  samePersonError,
} from '../../domain/public/roster-form.ts'
import { EDITORIAL_BOARD_URL, personAddedToast, today } from '../../domain/roster-list.ts'
import type { RosterRole } from '../../domain/roster.ts'
import {
  CONFIRM_LEAD,
  CONFIRM_PENDING_LABEL,
  CONFIRM_SUBMIT_LABEL,
  CONFIRM_TITLE,
  formerHoldersNote,
  otherNamesNote,
  roleNote,
} from '../../domain/suggestion-list.ts'
import { rosterEmail } from '../../domain/suggestion-rule.ts'
import { newNames, type Suggestion } from '../../domain/suggestions.ts'
import { now } from '../../domain/time.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { editorAction } from '../issues/editor-action.ts'
import { notFound } from '../issues/not-found.ts'
import { type PageContext, REFUSED } from '../issues/render.tsx'
import { listHref, listViewOf, withView } from './list-address.ts'
import type { NewsroomDialog } from './newsroom-page.tsx'
import { backToList, editorOf, rosterOf } from './page-context.ts'
import { checkSentPerson, readSentPerson, redrawnErrors, ROLE_GONE_ERROR } from './person-input.ts'
import { renderList } from './render-list.tsx'
import { backWithoutSuggestion, contributionIdOf, suggestionsOf } from './suggestion-context.ts'
import { isReturnSeen, withReturnSeen } from './suggestion-fields.ts'

function confirmDialog(
  context: PageContext,
  roles: readonly RosterRole[],
  suggestion: Suggestion,
  {
    errors,
    focusedEmail,
    values,
  }: { errors: readonly PersonFieldError[]; focusedEmail: number | null; values: PersonInput },
): NewsroomDialog {
  let view = listViewOf(context)
  return {
    form: {
      action: withReturnSeen(
        withView(routes.newsroom.confirm.href({ id: suggestion.id }), view),
        suggestion,
      ),
      cancelHref: listHref(view),
      confirmLabel: CONFIRM_SUBMIT_LABEL,
      dateHint: values.joinedOn === '' ? EMPTY_DATE_HINT : PREFILLED_DATE_HINT,
      errors,
      focusedEmail,
      head: null,
      pendingLabel: CONFIRM_PENDING_LABEL,
      roles: roles.map(({ id, name }) => ({ id, name })),
      shownAt: null,
      suggestion: {
        email: suggestion.email,
        lead: { ...CONFIRM_LEAD, linkHref: EDITORIAL_BOARD_URL },
        nameHint:
          [formerHoldersNote(suggestion), otherNamesNote(newNames(suggestion).slice(1))]
            .filter((note) => note !== null)
            .join(' ') || null,
        roleNote: roleNote(suggestion),
      },
      today: today().toString(),
      values,
    },
    kind: 'form',
    title: CONFIRM_TITLE,
  }
}

/* `16p`: the form of a new person, filled in from what they sent. An article speaks for the
   writer's role; artworks for none, since an illustrator, a photographer and an artist send alike.
   The name of somebody who has the address is not filled in: that would be them a second time
   (`16v`). */
export const askConfirmSuggestionAction = editorAction(
  routes.newsroom.askConfirm,
  async (context) => {
    let id = contributionIdOf(context)
    if (id === null) return notFound()
    let standing = await suggestionsOf(context).find(id, now())
    if (standing.kind !== 'waiting') return backWithoutSuggestion(context, standing, false)
    let { suggestion } = standing
    let roles = await rosterOf(context).listRoles()
    let preselected = suggestion.kinds.includes('article')
      ? roles.filter((role) => role.isPreselectedForArticles)
      : []
    return renderList(
      context,
      context.auth.identity,
      confirmDialog(context, roles, suggestion, {
        errors: [],
        focusedEmail: null,
        values: {
          emails: [suggestion.email],
          joinedOn: today().toString(),
          name: newNames(suggestion)[0] ?? '',
          roleIds: preselected.map((role) => role.id),
        },
      }),
    )
  },
)

/*
 * The person joins the newsroom only while their address is still a proposal, so two editors never
 * add them twice. Which proposal it is stands in the form, by the address: its last contribution,
 * which the address of the page names, may have been removed meanwhile.
 */
export const confirmSuggestionAction = editorAction(routes.newsroom.confirm, async (context) => {
  if (contributionIdOf(context) === null) return notFound()
  let editor = context.auth.identity
  let roles = await rosterOf(context).listRoles()
  let { focusedEmail, hasRoleGone, input } = readSentPerson(
    context.get(FormData),
    roles.map(({ id }) => id),
  )
  let email = rosterEmail(input.emails[0] ?? '')
  let standing = await suggestionsOf(context).findByEmail(email, now(), {
    isReturnSeen: isReturnSeen(context),
  })
  if (standing.kind !== 'waiting') return backWithoutSuggestion(context, standing, true)
  let { suggestion } = standing

  let form = (errors: readonly PersonFieldError[], status: number, offered = roles) =>
    renderList(
      context,
      editor,
      confirmDialog(context, offered, suggestion, { errors, focusedEmail, values: input }),
      { status },
    )
  if (focusedEmail !== null) return form(redrawnErrors({ hasRoleGone }), 200)

  let checked = checkSentPerson({ hasRoleGone, input }, today().toString())
  if (!checked.ok) return form(checked.errors, REFUSED)
  let outcome = await suggestionsOf(context).confirm({
    at: now(),
    by: editorOf(editor),
    email,
    isReturnSeen: isReturnSeen(context),
    person: checked.person,
  })
  switch (outcome.kind) {
    case 'added':
      flashToast(context, personAddedToast(checked.person.name))
      return backToList(context, null)
    case 'same-person':
      return form([samePersonError(outcome.same, input.emails)], REFUSED)
    case 'role-gone':
      return form([ROLE_GONE_ERROR], REFUSED, await rosterOf(context).listRoles())
    default:
      return backWithoutSuggestion(context, outcome, true)
  }
})
