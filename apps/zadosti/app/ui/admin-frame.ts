import type { SignedInPerson } from '../middleware/auth.server.ts'

/** One item of the panel: a queue the person decides, with its waiting count (`20x`). */
export type Queue = { count: number; href: string; id: string; label: string }

/** What every page of the administration draws around itself: the panel and the strip. */
export type AdminFrame = {
  /** Whether some kind's group could not be asked, so the page says so (`20y`). */
  isUnsure: boolean
  person: SignedInPerson
  /** The queues the person decides, in the order of the kinds. */
  queues: readonly Queue[]
  /** The same page asked again: _Zkusit znovu_. */
  retryHref: string
}
