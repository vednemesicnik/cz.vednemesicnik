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

/** Every kind, in the order of the panel and Settings. */
export const REQUEST_KINDS: readonly RequestKind[] = [ACCOUNT_KIND]

/** A kind with no group is decided by nobody, unless the administrator decides it. */
export function canHaveNoGroup(kind: RequestKind): boolean {
  return kind.isDecidedByAdministrator
}

export function kindById(kinds: readonly RequestKind[], id: string | null): RequestKind | null {
  return kinds.find((each) => each.id === id) ?? null
}
