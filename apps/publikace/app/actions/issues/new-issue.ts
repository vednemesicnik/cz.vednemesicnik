import { redirect } from 'remix/response/redirect'
import { Session } from 'remix/session'

import {
  checkIssueName,
  createdToast,
  duplicateNameMessage,
  suggestNextName,
} from '../../domain/issue.ts'
import { now } from '../../domain/time.ts'
import { createIssue } from '../../drive/issue-setup.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { overviewFilterOf } from './asked-from.ts'
import { flashLinkChanged } from './detail-marks.ts'
import { editorAction } from './editor-action.ts'
import type { NewIssueDialog } from './overview-page.tsx'
import { formText } from './page-context.ts'
import { IN_THE_WAY, issuesOf, REFUSED, renderOverview } from './render.tsx'

export const newIssueAction = editorAction(routes.issues.new, async (context) => {
  let names = (await issuesOf(context).store.list()).map((issue) => issue.name)
  return renderOverview(context, context.auth.identity, overviewFilterOf(context), {
    kind: 'form',
    name: suggestNextName(names, now()),
  })
})

export const createIssueAction = editorAction(routes.issues.create, async (context) => {
  let editor = context.auth.identity
  let filter = overviewFilterOf(context)
  let typed = formText(context, 'name')
  let form = (extra: Partial<Extract<NewIssueDialog, { kind: 'form' }>>) =>
    ({ kind: 'form', name: typed, ...extra }) as const

  let checked = checkIssueName(typed)
  if (!checked.ok) {
    return renderOverview(context, editor, filter, form({ fieldError: checked.message }), {
      status: REFUSED,
    })
  }

  let outcome = await createIssue(issuesOf(context).setup, checked.name, editor)
  switch (outcome.kind) {
    case 'created':
      flashToast(context, createdToast(outcome.issue.name))
      flashLinkChanged(context.get(Session), outcome.issue.name)
      return redirect(routes.issues.show.href({ name: outcome.issue.name }), 303)
    case 'duplicate':
      return renderOverview(
        context,
        editor,
        filter,
        form({ fieldError: duplicateNameMessage(outcome.existingName) }),
        { status: REFUSED },
      )
    case 'unfinished':
      return renderOverview(
        context,
        editor,
        filter,
        { issue: outcome.issue, kind: 'unfinished' },
        { status: IN_THE_WAY },
      )
    case 'unavailable':
      return renderOverview(context, editor, filter, form({ isDriveUnavailable: true }), {
        status: IN_THE_WAY,
      })
    /* The dialog already says it from the moment it opens; the answer says it again with
       the field kept (`14g`). */
    case 'not-connected':
    case 'disconnected':
      return renderOverview(context, editor, filter, form({}), { status: IN_THE_WAY })
  }
})
