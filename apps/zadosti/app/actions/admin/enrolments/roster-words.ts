import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { RosterMatch, RosterOutcome, RosterPerson } from '../../../domain/roster.ts'
import { calendarDay, calendarMoment } from '../../../domain/time.ts'

/** How the enrolments' pages say what is on the newsroom's roster (`22e`, `22g`, `22l`). */

/** The value of _V soupisce_: what the acceptance did there, not who the person is. */
export const OUTCOME_LABELS: Record<RosterOutcome, string> = {
  member: tied`pokračování v redakci`,
  new: tied`nový záznam`,
  returned: tied`návrat do redakce`,
}

export const CHOSEN_ROLES_LABEL = tied`Role vybrané při přijetí`

export const ROSTER_LABEL = tied`V soupisce`

/** The value of _Role vybrané při přijetí_. */
export function chosenRoles(roles: readonly string[]): string {
  return roles.length === 0 ? 'žádná' : roles.join(', ')
}

/** Why the roster offers the person: what of the applicant's they have. */
export const MATCH_LABELS: Record<RosterMatch, string> = {
  both: tied`Stejné jméno i adresa`,
  email: tied`Stejná adresa`,
  name: tied`Stejné jméno`,
}

/** Whether the person is in the newsroom and since when; somebody outside returns by it. */
export function standingText({
  isInNewsroom,
  joinedOn,
  leftOn,
}: Pick<RosterPerson, 'isInNewsroom' | 'joinedOn' | 'leftOn'>): string {
  if (isInNewsroom) {
    return joinedOn === null
      ? tied`V redakci (datum nástupu není známo)`
      : tied`V redakci od ${calendarDay(joinedOn)}`
  }
  return leftOn === null
    ? tied`Mimo redakci (datum odchodu není známo). Přijetím se vrátí.`
    : tied`Mimo redakci od ${calendarDay(leftOn)}. Přijetím se vrátí.`
}

/** The roles the person has now. */
export function currentRoles({ roles }: Pick<RosterPerson, 'roles'>): string {
  return roles.length === 0 ? tied`bez role` : roles.join(', ')
}

/** An acceptance the roster has not confirmed, in the queue and on the page (`22a`, `22k`). */
export const UNCONFIRMED_LABEL = tied`Přijetí není potvrzené`

/**
 * `přijetí z 22. 12. 2026 ve 14:05`: an acceptance sent before, named by when.
 *
 * @param at `null` where the app does not know it, as after a restored backup.
 */
export function earlierAcceptance(at: Temporal.Instant | null): string {
  return at === null ? 'přijetí' : tied`přijetí z ${calendarMoment(at)}`
}

/**
 * Why an enrolment with an unconfirmed acceptance cannot be refused yet (`22m`): Publikace did not
 * answer, or it has no acceptance but the one sent may still land until then.
 */
export type RefusalObstacle = 'unanswered' | { landsUntil: Temporal.Instant }

export const REFUSAL_OBSTRUCTED = tied`Nepřijmout teď nejde`

/** What a submit says while the roster is asked about an earlier acceptance (`22k`, `22m`). */
export const CHECKING_ACCEPTANCE = tied`Ověřuje se přijetí…`
