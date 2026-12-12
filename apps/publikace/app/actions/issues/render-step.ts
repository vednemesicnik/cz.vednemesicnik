import type { Person } from '../../middleware/auth.server.ts'
import type { IssueStepDialogView } from './issue-parts.tsx'
import { renderDetail } from './render-detail.tsx'
import { type PageContext, renderOverview } from './render.tsx'

/** The dialog over the page it was asked from; a refused answer with its status. */
export function renderStep(
  context: PageContext & { auth: { identity: Person } },
  step: IssueStepDialogView,
  status?: number,
): Promise<Response> {
  return step.returnTo === 'overview'
    ? renderOverview(
        context,
        context.auth.identity,
        step.filter,
        step,
        status === undefined ? undefined : { status },
      )
    : renderDetail(context, step.issue, { status, step })
}
