import type { Handle } from 'remix/component'
import type { PersonName as Person } from '@vednemesicnik/server-kit/person-names.server.ts'
import { PersonName } from '@vednemesicnik/ui/public/person-name/component.tsx'

import { calendarMoment } from '../../domain/time.ts'

/** When something was done and by whom, the value of _Vyřízeno_ and _Zápis začal_ (`20n`, `22g`, `23g`). */
export function MomentBy(handle: Handle<{ at: Temporal.Instant; by: Person | null }>) {
  return () => {
    let { at, by } = handle.props
    if (by === null) return calendarMoment(at)
    return (
      <>
        {`${calendarMoment(at)} · `}
        <PersonName {...by} />
      </>
    )
  }
}
