import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import type { Handle } from 'remix/component'

import type { CalendarChange, ShownCalendar } from '../../../domain/calendar-history.ts'

/** The name, with the whole ID after it where another calendar has the same one. */
function CalendarName(handle: Handle<{ calendar: ShownCalendar }>) {
  return () => {
    let { hasNamesake, id, name } = handle.props.calendar
    if (!hasNamesake || name === id) return name
    /* An ID is written as an address, and breaks as one. */
    return (
      <>
        {`${name}, `}
        <EmailAddress email={id} />
      </>
    )
  }
}

export type CalendarLineProps = Pick<CalendarChange, 'former' | 'picked'>

/** Which calendar the meetings go to since a change, and which one before (`16k`). */
export function CalendarLine(handle: Handle<CalendarLineProps>) {
  return () => {
    let { former, picked } = handle.props
    if (former === null) {
      return (
        <>
          {'Vybrán kalendář spolku: '}
          <CalendarName calendar={picked} />
        </>
      )
    }
    return (
      <>
        {'Vybrán jiný kalendář spolku: '}
        <CalendarName calendar={former} />
        {' → '}
        <CalendarName calendar={picked} />
      </>
    )
  }
}
