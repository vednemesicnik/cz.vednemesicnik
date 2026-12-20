import { createController } from 'remix/router'
import {
  readSignedAddress,
  SIGNED_ADDRESS_STATUS,
  type SignedAddressRefusal,
} from '@vednemesicnik/server-kit/signed-address.server.ts'
import type { EnvelopeCaller } from '@vednemesicnik/server-kit/signed-envelope.server.ts'

import type { RequestStore } from '../../data/requests.server.ts'
import { ACCOUNT_KIND } from '../../domain/request-kinds.ts'
import { now, pragueDate } from '../../domain/time.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'

/** The largest body the status API reads; anything bigger is refused unread (security). */
export const STATUS_BODY_LIMIT = 4096

type StatusAnswer =
  | { ok: true; pending: true; since: string }
  | { ok: true; pending: false }
  | { ok: false; error: SignedAddressRefusal }

function answer(body: StatusAnswer): Response {
  let status = body.ok ? 200 : SIGNED_ADDRESS_STATUS[body.error]
  return Response.json(body, { headers: { 'Cache-Control': 'no-store' }, status })
}

/**
 * `POST /api/v1/requests/status` (`30b`): whether a request from an address waits, and since
 * which day, to an app's server holding a secret of its own. Done, declined, unverified and never
 * all answer `pending: false`. The log names the caller and the answer, never the address.
 */
export default function createStatusController(dependencies: {
  callers: readonly EnvelopeCaller[]
  requests: RequestStore
}) {
  let { callers, requests } = dependencies
  return createController(routes.api, {
    actions: {
      async requestStatus(context: AppContext) {
        let asked = await readSignedAddress(context.request, callers, now(), STATUS_BODY_LIMIT)
        if (!asked.ok) {
          console.log(
            asked.caller === null
              ? `[status] refused: ${asked.error}`
              : `[status] ${asked.caller}: refused, ${asked.error}`,
          )
          return answer({ error: asked.error, ok: false })
        }
        /* The contract asks about an account request only, whatever else the address asked for. */
        let since = await requests.waitingSince(asked.email, ACCOUNT_KIND.id)
        console.log(`[status] ${asked.caller}: ${since === null ? 'not pending' : 'pending'}`)
        return answer(
          since === null
            ? { ok: true, pending: false }
            : { ok: true, pending: true, since: pragueDate(since) },
        )
      },
    },
  })
}
