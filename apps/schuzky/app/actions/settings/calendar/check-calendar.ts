import { createAction } from 'remix/router'

import type { ListCalendars } from '../../../calendar/shared-calendars.server.ts'
import type { AssociationCalendarStore } from '../../../data/association-calendar.server.ts'
import { type CalendarNotice, calendarNotice } from '../../../domain/association-calendar.ts'
import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'

/**
 * How the picked calendar stands in Google (`16j`), for the page that asks once it is drawn: its
 * name now, which is kept with whether it has Meet, and at most one thing to mend. A Google that does not answer says nothing
 * about the calendar, so neither does this.
 */
export function createCheckCalendarAction({
  account,
  associationCalendar,
  listCalendars,
}: {
  account: Pick<AppAccount, 'expectedEmail'>
  associationCalendar: Pick<AssociationCalendarStore, 'find' | 'record'>
  listCalendars: ListCalendars
}) {
  function answer(name: string | null, notice: CalendarNotice | null): Response {
    return Response.json({ name, notice }, { headers: { 'Cache-Control': 'no-store' } })
  }

  return createAction(routes.settings.calendar.check, {
    middleware: [requireAdministrator()],
    async handler() {
      let picked = await associationCalendar.find()
      if (picked === null) return answer(null, null)
      let shared = await listCalendars()
      if (shared.status !== 'ok') return answer(null, null)

      let id = picked.id
      let found = shared.calendars.find((calendar) => calendar.id === id)
      if (found !== undefined) await associationCalendar.record(found)
      return answer(
        found?.name ?? null,
        calendarNotice(shared.calendars, picked, account.expectedEmail),
      )
    },
  })
}
