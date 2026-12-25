import type { Handle } from 'remix/component'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Admission } from '../../../data/admissions.server.ts'
import { calendarMoment } from '../../../domain/time.ts'
import { STANDING_LABELS } from './admission-words.ts'

function whatHappened({ attemptedAt, fileStoredAt, isUnanswered }: Admission): string {
  let at = calendarMoment(attemptedAt)
  if (!isUnanswered) return tied`Google ${at} přijal prohlášení, ale řádek do tabulky ne.`
  return fileStoredAt === null
    ? tied`Google ${at} neodpověděl, takže není jasné, zda se prohlášení uložilo.`
    : tied`Google ${at} neodpověděl, takže není jasné, zda se řádek zapsal.`
}

/** The state that lasts until somebody finishes the admission, whoever it happened to (`23g`).
 * Without the app's account there is no button to call for. */
export function UnfinishedCallout(handle: Handle<{ admission: Admission; isReady: boolean }>) {
  return () => {
    let { admission, isReady } = handle.props
    return (
      <Callout tone="warning">
        <CalloutTitle>
          {STANDING_LABELS[admission.isUnanswered ? 'unconfirmed' : 'incomplete']}
        </CalloutTitle>
        {isReady
          ? tied`Dokončete přijetí. `
          : tied`Po připojení účtu aplikace můžete přijetí dokončit. `}
        {tied`Druhý soubor ani řádek nevznikne. `}
        {whatHappened(admission)}
      </Callout>
    )
  }
}
