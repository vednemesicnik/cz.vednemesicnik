import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import { applicationCodeLine } from './application-code-line.server.ts'
import { houseEnding, htmlDocument, paragraph, SENDER_NAME } from './html.server.ts'

/**
 * Tells whoever applied for membership that the application arrived with its signed declaration
 * (`11n`), once, after both are stored. It is where the application's code stays once the last
 * page is closed. It repeats nothing the form carried and never the declaration itself.
 */
export function membershipReceivedEmail(details: {
  applicationCode: string
  /** Where the association's leadership answers questions about membership. */
  replyTo: string
  requestId: string
  to: string
}): MailMessage {
  let { applicationCode, replyTo, requestId, to } = details
  let subject = 'Přihlášku do spolku Vedneměsíčník máme'
  let body = [
    paragraph('Dobrý den,'),
    paragraph('děkujeme za přihlášku do spolku Vedneměsíčník. Máme ji i s nahraným souborem.'),
    paragraph(
      'O přijetí rozhodne spolek. Odesláním přihlášky členství nevzniká. Pokud vás přijmeme, pošleme vám potvrzení na tuto adresu.',
    ),
    applicationCodeLine(applicationCode),
    paragraph('Při případném dotazu nám kód pomůže najít vaši přihlášku.'),
    houseEnding({
      question: 'Máte dotaz? Odpovězte na tento e-mail.',
      reason:
        'Tento e-mail jsme vám poslali, protože tato adresa je uvedená jako kontaktní e-mail v přihlášce do spolku.',
      retention: [
        'Pokud do 12 měsíců od odeslání přihlášky nezapíšeme vaše přijetí, přihlášku i nahraný soubor smažeme.',
        'Pokud jste přihlášku neposílali, dejte nám vědět odpovědí na tento e-mail.',
      ],
      signOff: 'S pozdravem',
    }),
  ].join('')

  return {
    htmlBody: htmlDocument(subject, body),
    idempotencyKey: `zadosti-received:${requestId}`,
    name: SENDER_NAME,
    replyTo,
    subject,
    to,
  }
}
