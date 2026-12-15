import { redirect } from 'remix/response/redirect'

import { routes } from '../../../routes.ts'
import { CALENDAR_ID } from '../calendar-section.tsx'

/** Back to _Kalendář spolku_, where the row and the toast say how it went. */
export function backToCalendar(): Response {
  return redirect(`${routes.settings.index.href()}#${CALENDAR_ID}`, 303)
}
