import { createHmac, timingSafeEqual } from 'node:crypto'

import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { ACTIVITY_ANSWERS, type ActivityAnswer } from '../domain/activity-answer.ts'

/**
 * The token of `/l/{token}/activity`, by which somebody answers the activity question whether they are
 * still in the newsroom (#1591): `<round>-<answer>-<HMAC-SHA256, base64url>`. A round is one
 * person's, so the token names nobody and changes nobody else, and nothing in the database or its
 * backup makes one. The router takes no dot inside a segment, hence the hyphens; the signature may
 * hold some too, and is read by its length.
 */

export type ActivityLink = { answer: ActivityAnswer; roundId: string }

/* Signed with the rest, so no other value signed with the same secret passes. */
const PURPOSE = 'publikace-activity-answer:'

const TOKEN = /^([a-z0-9]+)-([a-z]+)-([\w-]{43})$/

function signature(secret: string, signed: string): string {
  return createHmac('sha256', secret)
    .update(PURPOSE + signed)
    .digest('base64url')
}

/** @param secret `ACTIVITY_LINK_SECRET`. */
export function signActivityLink(secret: string, { answer, roundId }: ActivityLink): string {
  let signed = `${roundId}-${answer}`
  return `${signed}-${signature(secret, signed)}`
}

/**
 * What the token answers, or `null` for one this app did not sign. The signatures are compared as
 * text, because more than one text decodes to the same bytes.
 */
export function readActivityLink(secret: string, token: string): ActivityLink | null {
  let match = TOKEN.exec(token)
  if (match === null) return null
  let [, roundId = '', answered = '', given = ''] = match
  let expected = signature(secret, `${roundId}-${answered}`)
  if (!timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return null
  let answer = ACTIVITY_ANSWERS.find((one) => one === answered)
  return answer === undefined || !isRowId(roundId) ? null : { answer, roundId }
}
