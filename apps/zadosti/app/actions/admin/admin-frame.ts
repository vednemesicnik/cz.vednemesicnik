import { decidedKinds, isUnsure } from '../../auth/access.server.ts'
import type { RequestStore } from '../../data/requests.server.ts'
import type { RequestKind } from '../../domain/request-kinds.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import type { AdminFrame } from '../../ui/admin-frame.ts'
import { retryHref } from '../../ui/retry-href.ts'
import { listHref } from './requests/list-href.ts'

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
