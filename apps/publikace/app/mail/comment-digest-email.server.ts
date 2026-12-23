import { createHash } from 'node:crypto'

import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'

import { documentUrl } from '../domain/article.ts'
import {
  type CommentDigest,
  type CommentedArticle,
  digestIdentity,
} from '../domain/comment-digests.ts'
import { formatDate } from '../domain/time.ts'
import {
  escapeHtml,
  houseEnding,
  htmlDocument,
  PARAGRAPH_STYLE,
  SENDER_NAME,
} from './association.server.ts'
import { WELCOME_QUESTION_LINE } from './welcome-email.server.ts'

/**
 * The e-mail that tells an author their articles' Docs have new comments, replies or suggestions
 * (`20e`). It says that something came, not what: the author reads it in the Doc itself. The
 * closing line offers a reply rather than asking for one, since a plain thank-you or the author's
 * own suggestion sends the e-mail too.
 */

const ONE_ARTICLE_LEAD = 'v dokumentu vašeho článku přibyly připomínky.'
const MORE_ARTICLES_LEAD = 'v dokumentech vašich článků přibyly připomínky.'
const CLOSING_LINE =
  'Projděte si prosím připomínky přímo v dokumentu. Pokud chcete reagovat, můžete tam také odpovědět.'
const OPEN_DOCUMENT_LABEL = 'Otevřít dokument'
const REASON_LINE =
  'Souhrnné upozornění posíláme jen tehdy, když v některém z vašich článků přibudou nové připomínky.'

const CELL_STYLE = 'border-top:1px solid #cad5e2;padding:16px 0'
const NAME_STYLE = 'margin:0;font-size:16px;line-height:1.4;font-weight:600;overflow-wrap:anywhere'
const ISSUE_STYLE = 'margin:0 0 12px;font-size:13px;line-height:1.6'
const BUTTON_STYLE =
  'display:inline-block;padding:10px 16px;border-radius:8px;font-weight:600;font-size:14px;text-decoration:none;background:#7c3aed;color:#ffffff'

/**
 * The mail service remembers a key for three days, so a change of the prefix or of what is hashed
 * sends again what a run before the change sent and could not confirm.
 */
export function commentDigestKey(digest: CommentDigest): string {
  return `article-comments:${createHash('sha256').update(digestIdentity(digest)).digest('hex')}`
}

function subjectOf([first, ...others]: readonly CommentedArticle[], at: Temporal.Instant): string {
  let what =
    first !== undefined && others.length === 0 ? `ke článku „${first.name}“` : 'k vašim článkům'
  return `Nové připomínky ${what} – ${formatDate(at)}`
}

function articleRow({ docId, issueName, name }: CommentedArticle): string {
  let label = escapeHtml(`${OPEN_DOCUMENT_LABEL} „${name}“`)
  return [
    `<tr><td style="${CELL_STYLE}">`,
    `<p style="${NAME_STYLE}">${escapeHtml(name)}</p>`,
    `<p style="${ISSUE_STYLE}">Vydání ${escapeHtml(issueName)}</p>`,
    `<a href="${escapeHtml(documentUrl(docId))}" aria-label="${label}" style="${BUTTON_STYLE}">${OPEN_DOCUMENT_LABEL}</a>`,
    '</td></tr>',
  ].join('')
}

export function commentDigestEmail(digest: CommentDigest, at: Temporal.Instant): MailMessage {
  let articles = digest.articles.map((read) => read.article)
  let subject = subjectOf(articles, at)
  let paragraph = (text: string) =>
    `<p style="${PARAGRAPH_STYLE}">${escapeHtml(keepOneLetterWords(text))}</p>`
  let body = [
    paragraph('Dobrý den,'),
    paragraph(articles.length === 1 ? ONE_ARTICLE_LEAD : MORE_ARTICLES_LEAD),
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 16px">',
    ...articles.map(articleRow),
    '</table>',
    paragraph(CLOSING_LINE),
    houseEnding({
      question: WELCOME_QUESTION_LINE,
      reason: REASON_LINE,
      signOff: 'S pozdravem',
    }),
  ].join('')

  return {
    htmlBody: htmlDocument(subject, body),
    idempotencyKey: commentDigestKey(digest),
    name: SENDER_NAME,
    subject,
    to: digest.email,
  }
}
