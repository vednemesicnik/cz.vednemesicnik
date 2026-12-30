import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { ListCalendars, SharedCalendar } from '../../../calendar/shared-calendars.server.ts'
import type { AssociationCalendarStore } from '../../../data/association-calendar.server.ts'
import {
  CALENDAR_SAVED,
  calendarOptions,
  isWritable,
  notWritableText,
  pickedIdShown,
  PICK_CALENDAR_TEXT,
} from '../../../domain/association-calendar.ts'
import { now } from '../../../domain/time.ts'
import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToAccounts } from '../account/back-to-accounts.ts'
import { CALENDAR_INPUT_NAME, type CalendarQuestion } from '../calendar-dialog.tsx'
import { formText, roleLost } from '../change-steps.ts'
import type { RenderSettings } from '../render-settings.tsx'
import { backToCalendar } from './back-to-calendar.ts'

/**
 * The dialog of _Kalendář spolku_ and its save (`16i`). Both read the calendars from Google, so a
 * calendar is saved only while the app may write into it. Without a connected account neither has
 * anything to read, and the account's card says what to do.
 */
export function createPickCalendarActions({
  account,
  associationCalendar,
  listCalendars,
  renderSettings,
}: {
  account: AppAccount
  associationCalendar: Pick<AssociationCalendarStore, 'find' | 'save'>
  listCalendars: ListCalendars
  renderSettings: RenderSettings
}) {
  /* The calendars as Google last gave them: a save it did not answer draws the dialog again as it
     was, and one that is gone can still be named. */
  let lastSeen: readonly SharedCalendar[] | null = null

  async function isConnected(): Promise<boolean> {
    return (await account.store.state()).status === 'connected'
  }

  /** The calendars now; `null` when Google did not say, `no-account` when the app cannot ask. */
  async function read(): Promise<readonly SharedCalendar[] | 'no-account' | null> {
    if (!(await isConnected())) return 'no-account'
    let answer = await listCalendars()
    if (answer.status === 'ok') {
      lastSeen = answer.calendars
      return answer.calendars
    }
    // Asking is what finds out that Google no longer accepts the account.
    return (await isConnected()) ? null : 'no-account'
  }

  async function question(
    calendars: readonly SharedCalendar[] | null,
    state: Partial<Pick<CalendarQuestion, 'error' | 'isMissing' | 'selected'>> = {},
  ): Promise<CalendarQuestion> {
    let picked = await associationCalendar.find()
    let options = calendars === null ? null : calendarOptions(calendars, picked)
    return {
      current:
        picked === null
          ? null
          : {
              idShown: pickedIdShown(options ?? [], picked),
              isWritable: calendars === null || isWritable(calendars, picked.id),
              name: picked.name,
            },
      error: null,
      isMissing: false,
      options,
      selected: null,
      ...state,
    }
  }

  let ask = createAction(routes.settings.calendar.ask, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let calendars = await read()
      if (calendars === 'no-account') return backToAccounts()
      let error = calendars === null ? PICK_CALENDAR_TEXT.silentOnLoad : null
      return renderSettings(context, context.auth.identity, {
        calendarQuestion: await question(calendars, { error }),
      })
    },
  })

  let save = createAction(routes.settings.calendar.save, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let user = context.auth.identity
      let selected = formText(context, CALENDAR_INPUT_NAME)
      let refuse = (calendarQuestion: CalendarQuestion) =>
        renderSettings(context, user, { calendarQuestion }, { status: 400 })

      let before = lastSeen
      let calendars = await read()
      if (calendars === 'no-account') return backToAccounts()
      if (calendars === null) {
        let error =
          before === null ? PICK_CALENDAR_TEXT.silentOnLoad : PICK_CALENDAR_TEXT.silentOnSave
        return refuse(await question(before, { error, selected }))
      }

      let calendar = calendars.find(({ id }) => id === selected)
      if (calendar?.canWrite === true) {
        let result = await associationCalendar.save(user.email, calendar, now())
        if (!result.ok) return roleLost(context)
        flashToast(context, { message: CALENDAR_SAVED, tone: 'neutral' })
        return backToCalendar()
      }

      let lost = calendar ?? before?.find(({ id }) => id === selected)
      let asked = await question(calendars)
      let count = asked.options?.length ?? 0
      if (lost !== undefined) {
        return refuse({ ...asked, error: notWritableText(lost.name, count > 0) })
      }
      // A single calendar is no choice, so there is nothing to have missed; unless it is not the one
      // that was sent, which the app can no longer name.
      return refuse({ ...asked, isMissing: count > 1 || selected !== '' })
    },
  })

  return { ask, save }
}
