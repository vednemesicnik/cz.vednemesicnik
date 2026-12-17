import { redirect } from 'remix/response/redirect'
import { Session } from 'remix/session'

import { isFormKey, newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { GROUP_CREATED_TOAST } from '../../domain/artwork-group.ts'
import { type Issue, type IssueFilter, issueState } from '../../domain/issue.ts'
import { createGroup, groupSetupOf } from '../../drive/group-setup.server.ts'
import type { Person } from '../../middleware/auth.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { answeredFrom, askedFrom } from './asked-from.ts'
import { flashGroupChanged } from './detail-marks.ts'
import { editorAction } from './editor-action.ts'
import type { NewGroupDialogView } from './group-fix-dialogs.tsx'
import { type ReturnTo, stepBackHref } from './issue-parts.tsx'
import { notFound } from './not-found.ts'
import { articlesOf, formText } from './page-context.ts'
import { renderDetail } from './render-detail.tsx'
import { IN_THE_WAY, issuesOf, type PageContext, REFUSED, renderOverview } from './render.tsx'

/**
 * The dialog _Nová skupina obrazových děl_ with what it was sent (`12e`), over the page it was
 * asked from: the detail, or the overview and its filter from a row's „⋯“ (`11a`).
 */
function newGroupDialog(
  issue: Issue,
  from: { filter: IssueFilter; returnTo: ReturnTo },
  state: Omit<NewGroupDialogView, 'action' | 'cancelHref' | 'from'>,
): NewGroupDialogView {
  return {
    ...state,
    action: routes.issues.createGroup.href({ name: issue.name }),
    cancelHref: stepBackHref(issue, from.returnTo, from.filter),
    from,
  }
}

/** The dialog over the page it was asked from; a refused answer with its status. */
function renderNewGroup(
  context: PageContext & { auth: { identity: Person } },
  issue: Issue,
  group: NewGroupDialogView,
  status?: number,
): Promise<Response> {
  return group.from.returnTo === 'overview'
    ? renderOverview(
        context,
        context.auth.identity,
        group.from.filter,
        { group, kind: 'new-group' },
        status === undefined ? undefined : { status },
      )
    : renderDetail(context, issue, { newGroup: group, status })
}

export const newGroupAction = editorAction(routes.issues.newGroup, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  if (issue === null || issueState(issue) !== 'active') return notFound()
  return renderNewGroup(
    context,
    issue,
    newGroupDialog(issue, askedFrom(context), {
      errors: { name: null, note: null },
      formKey: newKey(),
      refusal: null,
      values: { name: '', note: '' },
    }),
  )
})

export const createGroupAction = editorAction(routes.issues.createGroup, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  if (issue === null || issueState(issue) !== 'active') return notFound()
  let editor = context.auth.identity
  let values = { name: formText(context, 'name'), note: formText(context, 'note') }
  let typedKey = formText(context, 'formKey')
  let formKey = isFormKey(typedKey) ? typedKey : newKey()
  let from = answeredFrom(context)
  let again = (
    errors: NewGroupDialogView['errors'],
    refusal: NewGroupDialogView['refusal'],
    status: number,
  ) =>
    renderNewGroup(
      context,
      issue,
      newGroupDialog(issue, from, { errors, formKey, refusal, values }),
      status,
    )

  let { artworks, setup } = articlesOf(context)
  let outcome = await createGroup(groupSetupOf(setup, artworks), {
    ...values,
    formKey,
    issueId: issue.id,
    startedBy: { email: editor.email, name: editor.displayName },
  })
  switch (outcome.kind) {
    case 'created':
      flashToast(context, GROUP_CREATED_TOAST)
      flashGroupChanged(context.get(Session), outcome.group.id)
      return redirect(routes.issues.show.href({ name: issue.name }), 303)
    case 'invalid':
      return again(outcome.errors, null, REFUSED)
    case 'not-active':
      return notFound()
    case 'unavailable':
    case 'disconnected':
    case 'not-connected':
      return again({ name: null, note: null }, outcome.kind, IN_THE_WAY)
  }
})
