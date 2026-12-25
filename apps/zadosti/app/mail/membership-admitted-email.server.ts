import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import { applicationCodeLine } from './application-code-line.server.ts'
import { houseEnding, htmlDocument, paragraph, SENDER_NAME } from './html.server.ts'

/**
 * Tells an applicant that the association admitted them (`11p`), once the members' sheet holds
 * them. The day of the decision is not in it: only the sheet keeps it.
 */
export function membershipAdmittedEmail(details: {
  applicationCode: string
  /** Where the association's leadership answers questions about membership. */
  replyTo: string
  requestId: string
  to: string
}): MailMessage {
  let { applicationCode, replyTo, requestId, to } = details
  let subject = 'Přijali jsme vás do spolku Vedneměsíčník'
  let body = [
    paragraph('Dobrý den,'),
    paragraph('spolek Vedneměsíčník vás přijal mezi své členy. Vítejte!'),
    applicationCodeLine(applicationCode),
    paragraph('Přihlášku i s podepsaným prohlášením uchováváme bez časového omezení.'),
    houseEnding({
      question: 'Máte dotaz? Odpovězte na tento e-mail.',
      reason:
        'Tento e-mail jsme vám poslali, protože tato adresa je uvedená jako kontaktní e-mail v přihlášce do spolku.',
      retention: ['Pokud jste přihlášku neposílali, dejte nám vědět odpovědí na tento e-mail.'],
      signOff: 'S pozdravem',
    }),
  ].join('')

  return {
    htmlBody: htmlDocument(subject, body),
    idempotencyKey: `zadosti-admitted:${requestId}`,
    name: SENDER_NAME,
    replyTo,
    subject,
    to,
  }
}
