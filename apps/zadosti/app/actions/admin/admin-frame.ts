import { decidedKinds, isUnsure } from '../../auth/access.server.ts'
import type { RequestStore } from '../../data/requests.server.ts'
import type { RequestKind } from '../../domain/request-kinds.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { retryHref } from '../../ui/membership-unsure/component.tsx'
import { listHref } from './requests/list-href.ts'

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

/** The frame of a page for the signed-in person, from the access read on this request. */
export async function adminFrame(
  context: { auth: { identity: SignedInPerson }; url: URL },
  dependencies: { kinds: readonly RequestKind[]; requests: Pick<RequestStore, 'waitingCounts'> },
): Promise<AdminFrame> {
  let person = context.auth.identity
  let counts = await dependencies.requests.waitingCounts()
  return {
    isUnsure: isUnsure(person.access),
    person,
    queues: decidedKinds(person.access, dependencies.kinds).map((kind) => ({
      count: counts.get(kind.id) ?? 0,
      href: listHref({ kind: kind.id, state: 'waiting' }),
      id: kind.id,
      label: kind.queueLabel,
    })),
    retryHref: retryHref(context.url),
  }
}
