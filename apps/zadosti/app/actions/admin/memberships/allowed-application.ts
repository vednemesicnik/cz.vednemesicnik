import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import type { AllowedRequest, PageContext, RequestAccess } from '../requests/request-access.tsx'
import { backToQueue } from './back-to-queue.ts'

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
 * The application a decision is posted for. For whoever decides applications, one that is there no
 * more was ended meanwhile.
 */
export async function decidedApplication(
  access: RequestAccess,
  context: PageContext & { params: { id?: string } },
): Promise<AllowedRequest | Response> {
  let found = await allowedApplication(access, context, context.params.id)
  let isDecider = context.auth.identity.access.kinds.get(MEMBERSHIP_KIND.id) === 'decides'
  return found instanceof Response && found.status === 404 && isDecider
    ? backToQueue(context, ALREADY_ENDED_TOAST)
    : found
}
