import type { Suggestion } from '../../domain/suggestions.ts'

/** What the steps on a proposal are posted with: what the editor saw, and so decided about. */

export const SUGGESTION_EMAIL_FIELD = 'email'
export const SUGGESTION_KIND_FIELD = 'kind'
/** Whom on the roster the step is about (`16q`, `16v`). */
export const SUGGESTION_PERSON_FIELD = 'person'

const RETURN_SEEN_PARAM = 'return'

/**
 * A form's address that says whether the form named somebody outside the newsroom who has the
 * address. It is what the form showed, not what is true once it is sent.
 */
export function withReturnSeen(href: string, { formerHolders }: Suggestion): string {
  if (formerHolders.length === 0) return href
  return `${href}${href.includes('?') ? '&' : '?'}${RETURN_SEEN_PARAM}=seen`
}

export function isReturnSeen({ url }: { url: URL }): boolean {
  return url.searchParams.get(RETURN_SEEN_PARAM) === 'seen'
}
