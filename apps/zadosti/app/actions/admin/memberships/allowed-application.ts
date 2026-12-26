import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import { backToQueue } from '../requests/back-to-queue.ts'
import type { AllowedRequest, PageContext, RequestAccess } from '../requests/request-access.tsx'

/* Somebody else ended the application first, and so deleted it: nothing is written. */
export const ALREADY_ENDED_TOAST: PageToast = {
  message: tied`Přihláška už je vyřízená.`,
  tone: 'neutral',
}

/** The application for membership at the address; `notFound` for a request of another kind. */
export async function allowedApplication(
  access: RequestAccess,
  context: PageContext,
  param: string | undefined,
): Promise<AllowedRequest | Response> {
  let found = await access.allowedRequest(context, param)
  if (found instanceof Response || found.kind.id === MEMBERSHIP_KIND.id) return found
  return access.notFound(context)
}

/**
 * What a decision posted for a request that is not there answers: whoever decides applications is
 * told in the queue that somebody else ended it, anybody else gets `refusal`.
 */
export function goneMeanwhile(context: PageContext, refusal: Response): Response {
  let isDecider = context.auth.identity.access.kinds.get(MEMBERSHIP_KIND.id) === 'decides'
  return refusal.status === 404 && isDecider
    ? backToQueue(context, { kind: MEMBERSHIP_KIND, toast: ALREADY_ENDED_TOAST })
    : refusal
}

/**
 * The application a decision is posted for. For whoever decides applications, one that is there no
 * more was ended meanwhile.
 */
export async function decidedApplication(
  access: RequestAccess,
  context: PageContext & { params: { id?: string } },
): Promise<AllowedRequest | Response> {
  let found = await allowedApplication(access, context, context.params.id)
  return found instanceof Response ? goneMeanwhile(context, found) : found
}
