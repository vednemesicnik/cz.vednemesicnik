import { createController } from 'remix/router'

import type { ListCalendars } from '../../../calendar/shared-calendars.server.ts'
import type { AssociationCalendarStore } from '../../../data/association-calendar.server.ts'
import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import { routes } from '../../../routes.ts'
import type { RenderSettings } from '../render-settings.tsx'
import { createCheckCalendarAction } from './check-calendar.ts'
import { createPickCalendarActions } from './pick-calendar.ts'

/** _Kalendář spolku_ (`16h`–`16j`): the calendar confirmed meetings go into, an administrator's to pick. */
export default function createCalendarController(dependencies: {
  account: AppAccount
  associationCalendar: AssociationCalendarStore
  listCalendars: ListCalendars
  renderSettings: RenderSettings
}) {
  return createController(routes.settings.calendar, {
    actions: {
      ...createPickCalendarActions(dependencies),
      check: createCheckCalendarAction(dependencies),
    },
  })
}
