import { redirect } from 'remix/response/redirect'

import { routes } from '../../../routes.ts'
import { INVITABLE_GROUPS_ID } from '../invitable-groups-section.tsx'

/** Back to _Skupiny k pozvání_, where the list and the toast say how it went. */
export function backToGroups(): Response {
  return redirect(`${routes.settings.index.href()}#${INVITABLE_GROUPS_ID}`, 303)
}
