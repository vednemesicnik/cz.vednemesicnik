import { type ReplyPart, replyParts } from '../../domain/reply-parts.ts'
import { isLongReply } from '../../domain/review.ts'

/** The reply on a card of _Ke kontrole_. */
export type QueueCardQuote = {
  isClamped: boolean
  moreHref: string | null
  parts: ReplyPart[]
}

/**
 * A batch's or a clause's reply as its card shows it. With a quoted e-mail known in it, everything
 * the person wrote is in sight and the quote folded, however long either is: an objection written
 * under the request must not hide below _Je to souhlas_. Any other reply is one text, cut at
 * twelve lines unless it `isWhole`, with `moreHref` to the rest.
 */
export function quoteOf(
  replyText: string | null,
  options: { isWhole: boolean; moreHref: string },
): QueueCardQuote {
  let text = replyText ?? ''
  let parts = replyParts(text)
  if (parts !== null) return { isClamped: false, moreHref: null, parts }
  let isClamped = !options.isWhole && isLongReply(text)
  return {
    isClamped,
    moreHref: isClamped ? options.moreHref : null,
    parts: [{ kind: 'own', text }],
  }
}
