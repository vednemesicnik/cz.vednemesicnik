import type { Session } from 'remix/session'

import type { RaceToast } from '../../domain/handover.ts'
import { flashToast } from '../../middleware/toasts.server.ts'

/** What somebody else did meanwhile, as `12l` says it: nothing changed, so no _Vrátit_. */
export function flashRace(
  context: { get(key: typeof Session): Session | undefined },
  toast: RaceToast,
): void {
  flashToast(context, toast.message, 'neutral', undefined, toast.detail)
}
