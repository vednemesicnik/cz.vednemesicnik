import { createController } from 'remix/router'

import {
  type EnvelopeCaller,
  verifyEnvelope,
} from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import type { RequestStore } from '../../data/requests.server.ts'
import { normalizeEmail } from '../../domain/email.ts'
import { now, pragueDate } from '../../domain/time.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'

/** The largest body the status API reads; anything bigger is refused unread (security). */
export const STATUS_BODY_LIMIT = 4096

type StatusAnswer =
  | { ok: true; pending: true; since: string }
  | { ok: true; pending: false }
  | { ok: false; error: 'invalid_payload' | 'invalid_signature' | 'too_large' }

const STATUS_CODES = { invalid_payload: 400, invalid_signature: 401, too_large: 413 } as const

function answer(body: StatusAnswer): Response {
  let status = body.ok ? 200 : STATUS_CODES[body.error]
  return Response.json(body, { headers: { 'Cache-Control': 'no-store' }, status })
}

/**
 * The body as text, or `null` past `limit` bytes. A declared length over the limit is refused
 * before a byte is read; a body without one is read only as far as the limit.
 */
async function readCapped(request: Request, limit: number): Promise<string | null> {
  let declared = Number(request.headers.get('Content-Length') ?? 0)
  if (declared > limit) return null
  if (request.body === null) return ''
  let reader = request.body.getReader()
  let chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    let chunk = await reader.read()
    if (chunk.done) return Buffer.concat(chunks).toString('utf8')
    let { value } = chunk
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
}

/** The asked address, or `null` when the signed payload is not `{ "email": "…" }`. */
function askedAddress(payload: string): string | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(payload)
  } catch {
    return null
  }
  let email = (parsed as Record<string, unknown> | null)?.['email']
  if (typeof email !== 'string') return null
  let address = normalizeEmail(email)
  return /^[^@\s]+@[^@\s]+$/.test(address) ? address : null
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
        let body = await readCapped(context.request, STATUS_BODY_LIMIT)
        if (body === null) {
          console.log('[status] refused: too_large')
          return answer({ error: 'too_large', ok: false })
        }
        let envelope = verifyEnvelope(body, callers, now())
        if (!envelope.ok) {
          console.log('[status] refused: invalid_signature')
          return answer({ error: 'invalid_signature', ok: false })
        }
        let address = askedAddress(envelope.payload)
        if (address === null) {
          console.log(`[status] ${envelope.caller}: refused, invalid_payload`)
          return answer({ error: 'invalid_payload', ok: false })
        }
        let since = await requests.waitingSince(address)
        console.log(`[status] ${envelope.caller}: ${since === null ? 'not pending' : 'pending'}`)
        return answer(
          since === null
            ? { ok: true, pending: false }
            : { ok: true, pending: true, since: pragueDate(since) },
        )
      },
    },
  })
}
