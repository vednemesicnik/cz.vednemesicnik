import { redirect } from 'remix/response/redirect'

import { routes } from '../../../../routes.ts'

/** Back to the account's card, which says how it went. */
export function backToAccount(): Response {
  return redirect(`${routes.admin.settings.index.href()}#accounts`, 303)
}
