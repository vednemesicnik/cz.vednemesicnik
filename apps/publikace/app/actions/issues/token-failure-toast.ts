import { CHECK_UNAVAILABLE_TOAST } from '../../domain/article-folders.ts'
import { disconnectedBanner } from '../../domain/drive-account.ts'
import { notConnectedToast } from '../../domain/issue.ts'
import type { DriveAccessToken } from '../../drive/access-token.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'

/**
 * The toast of a _Zkontrolovat znovu_ that got no token for Drive (`12j`): the account's own step
 * where it is not connected or was disconnected, the check's where Drive did not answer.
 */
export function flashTokenFailure(
  context: Parameters<typeof flashToast>[0],
  token: Extract<DriveAccessToken, { ok: false }>,
  expectedEmail: string,
): void {
  if (token.reason === 'not-connected')
    flashToast(context, notConnectedToast(expectedEmail), 'error')
  else if (token.reason === 'disconnected')
    flashToast(context, disconnectedBanner(expectedEmail), 'error')
  else flashToast(context, CHECK_UNAVAILABLE_TOAST, 'error')
}
