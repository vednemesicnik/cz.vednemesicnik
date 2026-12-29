import { type AnswerKind, quoteIntro } from '../domain/answer.ts'
import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'
import {
  EMAIL_COLORS,
  emailParagraph,
  escapeHtml,
  houseEnding,
  htmlDocument,
  SENDER_NAME,
  typedParagraphs,
} from './association.server.ts'
import { CONSENT_QUESTION_LINE, CONSENT_REASON_LINE } from './consent-email.server.ts'
import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

/**
 * Why an author got the e-mail, word for word as the e-mail with the final version ends (`20f`),
 * because the answer belongs to that conversation.
 */
export const ARTICLE_REASON_LINE =
  'Tento e-mail jsme vám poslali, protože tato adresa je uvedená u vašeho jména mezi autory článku.'

/* The quote as Gmail draws one: a rule beside it and its text greyed (`13h`). */
const QUOTE_STYLE = `margin:0;padding:0 0 0 12px;border-left:1px solid ${EMAIL_COLORS.line};color:${EMAIL_COLORS.quoteText};font-size:15px;line-height:1.6`
const QUOTE_INTRO_STYLE = 'margin:24px 0 8px;font-size:13px;line-height:1.6'

export type AnswerDetails = {
  idempotencyKey: string
  kind: AnswerKind
  /** The provider's or the author's latest message, which the answer is to. */
  replyReceivedAt: Temporal.Instant
  replyText: string
  /** `null` signs the answer by the newsroom alone (`13d`). */
  signatureName: string | null
  /** The consent request's subject; the Mailer sends the thread's own with `Re:`. */
  subject: string
  text: string
  to: string
  /** The Gmail message of the provider the answer goes to (`replyMessageId`). */
  replyToMessageId: string
}

/**
 * The answer from _Ke kontrole_ (`13h`): the editor's text, the signature, the house footer of the
 * consent request, and the provider's latest message quoted under it, as a reply in a mail client
 * is laid out. The words are the editor's, so nothing is tied or linked; the client links an address
 * on its own. It adds no greeting and no _Děkujeme_: the editor writes the whole text.
 */
export function answerEmail(details: AnswerDetails): MailMessage {
  let reason = details.kind === 'articles' ? ARTICLE_REASON_LINE : CONSENT_REASON_LINE
  let quote = typedParagraphs(details.replyText).map(
    (paragraph) => `<p style="margin:0 0 12px">${paragraph}</p>`,
  )
  let body = [
    ...typedParagraphs(details.text).map((paragraph) => emailParagraph(paragraph)),
    houseEnding({
      areTied: true,
      question: keepOneLetterWords(CONSENT_QUESTION_LINE),
      reason: keepOneLetterWords(reason),
      signOff: details.signatureName ?? undefined,
    }),
    `<p style="${QUOTE_INTRO_STYLE}">${escapeHtml(quoteIntro(details.replyReceivedAt))}</p>`,
    `<blockquote style="${QUOTE_STYLE}">${quote.join('')}</blockquote>`,
  ].join('')

  return {
    htmlBody: htmlDocument(details.subject, body),
    idempotencyKey: details.idempotencyKey,
    name: SENDER_NAME,
    replyToMessageId: details.replyToMessageId,
    subject: details.subject,
    to: details.to,
  }
}
