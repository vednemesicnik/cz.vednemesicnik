import { readCappedText } from '@vednemesicnik/server-kit/capped-body.server.ts'
import {
  type EnvelopeCaller,
  verifyEnvelope,
} from '@vednemesicnik/server-kit/signed-envelope.server.ts'

/** The largest body read; the longest question is a few hundred bytes, IDs of namesakes included. */
export const ENROLMENT_BODY_LIMIT = 16_384

const HEADERS = { 'Cache-Control': 'no-store' }

export type ZadostiCall = {
  /** Žádosti, or nobody while `SOURCE_SECRET_ZADOSTI` is unset. */
  callers: readonly EnvelopeCaller[]
  hasRoom: (caller: string, at: Temporal.Instant) => boolean
  now: () => Temporal.Instant
}

function refuse(status: number, error: string): Response {
  console.log(`[zadosti] refused: ${error}`)
  return Response.json({ error }, { headers: HEADERS, status })
}

/**
 * Answers one of Žádosti's signed questions: 404 without a caller, so the path does not exist until
 * the secret is set; otherwise a refusal, or what `answer` says. A refused call wrote nothing; whether
 * an earlier one did, a refusal does not say.
 *
 * @param options.parse The signed payload as the question, `null` when it is none.
 * @param options.answer The body of the answer, and what the log says of it, never whom it is about.
 */
export async function answerZadosti<Question>(
  request: Request,
  { callers, hasRoom, now }: ZadostiCall,
  options: {
    answer(question: Question, at: Temporal.Instant): Promise<{ body: unknown; outcome: string }>
    parse(payload: string): Question | null
  },
): Promise<Response> {
  if (callers.length === 0) return new Response('Not Found', { status: 404 })
  let body = await readCappedText(request, ENROLMENT_BODY_LIMIT)
  if (body === null) return refuse(413, 'too_large')
  let at = now()
  let envelope = verifyEnvelope(body, callers, at)
  if (!envelope.ok) return refuse(401, 'invalid_signature')
  if (!hasRoom(envelope.caller, at)) return refuse(429, 'too_many_requests')
  let question = options.parse(envelope.payload)
  if (question === null) return refuse(400, 'invalid_request')
  let { body: answer, outcome } = await options.answer(question, at)
  console.log(`[zadosti] ${outcome}`)
  return Response.json(answer, { headers: HEADERS })
}
