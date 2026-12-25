import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

/**
 * The kinds of request Žádosti takes (product § Decisions). A kind lives in code, with its form,
 * its mails and its rules; which Google group decides it is set in Settings (`kind_groups`). A
 * request's `kind` column holds the `id`.
 */
export type RequestKind = {
  /** What the `kind` column, `?kind=` and the Settings' dialog path carry. */
  id: string
  /** The panel item, the list's heading and the Settings' row (`20x`, `20f`). */
  queueLabel: string
  /** The same queue in a sentence's object: _Po změně uvidí žádosti o … jen členové…_ (`20w`). */
  queueObject: string
  /**
   * Whether the administrator `ADMIN_EMAIL` names decides this kind whatever its group, so the
   * app keeps working before any group is set.
   */
  isDecidedByAdministrator: boolean
  /**
   * The kind of card Portál draws for this queue (`apps/portal/docs/architecture.md` § Sources),
   * part of Portál's contract; a queue Portál has no card for is left out of its answer.
   */
  portalCard: string | null
}

/** Requests for an account on the domain: the administrator decides them, with their group. */
export const ACCOUNT_KIND: RequestKind = {
  id: 'account',
  isDecidedByAdministrator: true,
  portalCard: 'requests',
  queueLabel: keepOneLetterWords('Žádosti o účet'),
  queueObject: 'účet',
}

/**
 * Requests for a donation confirmation (#1587): only their group decides them, since they hold a
 * donor's identification and accounts.
 */
export const DONATION_KIND: RequestKind = {
  id: 'donation',
  isDecidedByAdministrator: false,
  portalCard: 'donations',
  queueLabel: keepOneLetterWords('Potvrzení o daru'),
  queueObject: 'potvrzení o daru',
}

/**
 * Enrolments to the newsroom (#1592): only the editors-in-chief's group decides them. In a
 * sentence with the other kinds they are _žádosti o přijetí do redakce_, everywhere else
 * _přihlášky do redakce_.
 */
export const ENROLMENT_KIND: RequestKind = {
  id: 'enrolment',
  isDecidedByAdministrator: false,
  portalCard: 'enrolments',
  queueLabel: keepOneLetterWords('Přihlášky do redakce'),
  queueObject: 'přijetí do redakce',
}

/**
 * Applications for membership in the association (#1801): only the leadership's group decides
 * them, since they hold a person's birth date, address and signature. In a sentence with the other
 * kinds they are _žádosti o přijetí do spolku_, everywhere else _přihlášky do spolku_.
 */
export const MEMBERSHIP_KIND: RequestKind = {
  id: 'membership',
  isDecidedByAdministrator: false,
  portalCard: 'memberships',
  queueLabel: keepOneLetterWords('Přihlášky do spolku'),
  queueObject: 'přijetí do spolku',
}

/**
 * Every kind a deployment takes, in the order of the panel and Settings; one it does not take is
 * nowhere: no form, no queue, no row in Settings.
 *
 * @param options.hasMembership Whether applications for membership are out: hidden in production
 *   until an admission can be recorded here (#1594).
 * @param options.hasRoster Whether there is a roster of Publikace's for an enrolment to end on.
 */
export function requestKinds(options: {
  hasMembership: boolean
  hasRoster: boolean
}): readonly RequestKind[] {
  return [
    ACCOUNT_KIND,
    DONATION_KIND,
    ...(options.hasRoster ? [ENROLMENT_KIND] : []),
    ...(options.hasMembership ? [MEMBERSHIP_KIND] : []),
  ]
}

/** A kind with no group is decided by nobody, unless the administrator decides it. */
export function canHaveNoGroup(kind: RequestKind): boolean {
  return kind.isDecidedByAdministrator
}

/**
 * Where a kind's new requests are announced: to the administrator for a kind they decide, else to
 * the kind's group. `null` for a kind nobody would see: its form answers 404 until Settings give
 * it a group.
 *
 * @param group The kind's group, or `undefined` for none.
 */
export function noticeAddressOf(
  kind: RequestKind,
  group: string | undefined,
  adminEmail: string,
): string | null {
  return kind.isDecidedByAdministrator ? adminEmail : (group ?? null)
}

export function kindById(kinds: readonly RequestKind[], id: string | null): RequestKind | null {
  return kinds.find((each) => each.id === id) ?? null
}
