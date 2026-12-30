import { redirect } from 'remix/response/redirect'

import { routes } from '../../../routes.ts'

/** Back to _Účty Fakturace_, where the card says how it went. */
export function backToAccounts(): Response {
  return redirect(`${routes.settings.index.href()}#accounts`, 303)
}
