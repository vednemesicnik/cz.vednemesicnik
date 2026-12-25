import { readCappedBytes } from '@vednemesicnik/server-kit/capped-body.server.ts'

import { describe, type DriveCall, readJson } from './http.server.ts'
import { logDriveFailure } from './log.server.ts'
import { type Json, record } from './strict-json.ts'

/** Many times the longest article with its formatting. The process serves every app on the host. */
const MOST_BYTES = 20 * 1024 * 1024

/**
 * What `read` makes of Google's answer about a Doc, or `null` after logging why there is none. `read`
 * throws for an answer not in the expected shape, which is then no answer either. `answeredAt` is the time
 * by Google's own clock, in whole seconds and never later than it was, `null` when the answer has none.
 */
export type AnswerReader = <Answer>(
  what: string,
  url: URL,
  read: (body: Json, answeredAt: Temporal.Instant | null) => Answer,
) => Promise<Answer | null>

function answeredAt(response: Response): Temporal.Instant | null {
  let milliseconds = Date.parse(response.headers.get('Date') ?? '')
  return Number.isNaN(milliseconds) ? null : Temporal.Instant.fromEpochMilliseconds(milliseconds)
}

export function createAnswerReader(call: DriveCall): AnswerReader {
  return async (what, url, read) => {
    let response = await call(what, url)
    if (response === null) return null
    if (!response.ok) {
      logDriveFailure(what, describe(response, await readJson(response)))
      return null
    }
    try {
      let bytes = await readCappedBytes(response, MOST_BYTES)
      if (bytes === null) {
        logDriveFailure(what, 'the answer is too long')
        return null
      }
      return read(record(JSON.parse(new TextDecoder().decode(bytes))), answeredAt(response))
    } catch {
      /* Without the error's own message: a parser quotes the text it stopped at. */
      logDriveFailure(what, 'the answer was cut short or not in the expected shape')
      return null
    }
  }
}
