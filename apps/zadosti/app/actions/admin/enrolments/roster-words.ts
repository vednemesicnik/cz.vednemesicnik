import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { RosterOutcome, RosterPerson } from '../../../domain/roster.ts'
import { calendarDay, calendarMoment } from '../../../domain/time.ts'

/** How the enrolments' pages say what is on the newsroom's roster (`22e`, `22g`, `22l`, `22n`). */

/** The value of _V soupisce_: what the acceptance did there, not who the person is. */
export const OUTCOME_LABELS: Record<RosterOutcome, string> = {
  member: tied`pokračování v redakci`,
  new: tied`nový záznam`,
  returned: tied`návrat do redakce`,
}

export const CHOSEN_ROLES_LABEL = tied`Role vybrané při přijetí`

export const ROSTER_LABEL = tied`V soupisce`
export const ROSTER_NAME_LABEL = tied`Jméno v soupisce`
/** The link to Publikace's roster, which opens in a new tab. */
export const OPEN_ROSTER_LABEL = tied`Otevřít soupisku v Publikaci`

/** The value of _Role vybrané při přijetí_. */
export function chosenRoles(roles: readonly string[]): string {
  return roles.length === 0 ? 'žádná' : roles.join(', ')
}

type Standing = Pick<RosterPerson, 'isInNewsroom' | 'joinedOn' | 'leftOn'>

/** Whether the person is in the newsroom and since when. */
export function whereaboutsText({ isInNewsroom, joinedOn, leftOn }: Standing): string {
  if (isInNewsroom) {
    return joinedOn === null
      ? tied`V redakci (datum nástupu není známo)`
      : tied`V redakci od ${calendarDay(joinedOn)}`
  }
  return leftOn === null
    ? tied`Mimo redakci (datum odchodu není známo)`
    : tied`Mimo redakci od ${calendarDay(leftOn)}`
}

/** Where somebody who can be accepted stands; from outside, they return by it. */
export function standingText(person: Standing): string {
  let whereabouts = whereaboutsText(person)
  return person.isInNewsroom ? whereabouts : tied`${whereabouts}. Přijetím se vrátí.`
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
