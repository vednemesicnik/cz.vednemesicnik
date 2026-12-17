import { Session } from 'remix/session'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { now, parseStamp } from '../../domain/time.ts'
import type { PageContext } from './page-context.ts'

/** The toast on the meeting after a confirmation link recorded the vote (`17f`). */
export const VOTE_CONFIRMED_MESSAGE = 'Hlas je zaznamenaný.'

/** After one whose every date the organiser removed in the meantime: no vote was written. */
export const DATES_GONE_MESSAGE = tied`Hlasujte prosím o nových termínech. Všechny termíny, o kterých jste hlasovali, už byly odebrány. Hlas se nezaznamenal.`

/** The same for somebody whose earlier vote still stands. */
export const VOTE_STANDS_MESSAGE = tied`Zkontrolujte prosím svůj hlas. Termíny, kterých se týkalo toto potvrzení, už nejsou v nabídce. Váš dřívější hlas dál platí.`

/** What a confirmation link's first opening came to, as the meeting says it. */
export const ARRIVAL_TOASTS = {
  'dates-gone': { message: DATES_GONE_MESSAGE, tone: 'error' },
  recorded: { message: VOTE_CONFIRMED_MESSAGE, tone: 'neutral' },
  'vote-stands': { message: VOTE_STANDS_MESSAGE, tone: 'error' },
} as const satisfies Record<string, PageToast>

/**
 * The meeting whose confirmation link a domain address opened before the sign-in, what came of its
 * vote, and when, so the meeting says so after the Google round trip (`17f`). Kept, not flashed: the
 * sign-in's own pages come between. A sign-in left unfinished leaves nothing to say later.
 */
export const VOTE_CONFIRMED_SESSION_KEY = 'voteConfirmed'

/** How long the toast waits for the sign-in to come back. */
const VOTE_CONFIRMED_WAIT = Temporal.Duration.from({ minutes: 10 })

/** The toast after the Google round trip of a domain address's confirmation, taken once. */
export function takeVoteConfirmed(context: PageContext, meetingKey: string): PageToast | undefined {
  let session = context.get(Session) as Session
  let value: unknown = session.get(VOTE_CONFIRMED_SESSION_KEY)
  if (typeof value !== 'object' || value === null) return undefined
  let { at, meetingKey: key, outcome } = value as Record<string, unknown>
  if (key !== meetingKey) return undefined
  session.unset(VOTE_CONFIRMED_SESSION_KEY)
  let recordedAt = typeof at === 'string' ? parseStamp(at) : null
  if (recordedAt === null) return undefined
  if (Temporal.Instant.compare(now(), recordedAt.add(VOTE_CONFIRMED_WAIT)) > 0) return undefined
  return ARRIVAL_TOASTS[
    outcome === 'dates-gone' || outcome === 'vote-stands' ? outcome : 'recorded'
  ]
}
