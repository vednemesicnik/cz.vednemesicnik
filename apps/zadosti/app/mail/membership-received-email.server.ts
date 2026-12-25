import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import {
  escapeHtml,
  houseEnding,
  htmlDocument,
  LABEL_STYLE,
  paragraph,
  SENDER_NAME,
} from './html.server.ts'

/* Spaced less than the code that is typed over by hand: this one is only quoted. */
const APPLICATION_CODE_STYLE =
  "margin:0 0 16px;font-family:ui-monospace,'SFMono-Regular',Menlo,Consolas,monospace;font-size:22px;font-weight:700;letter-spacing:0.04em"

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
    paragraph('děkujeme za přihlášku do spolku Vedneměsíčník. Máme ji i s podepsaným prohlášením.'),
    paragraph(
      'O přijetí rozhodne spolek. Odesláním přihlášky členství nevzniká. Pokud vás přijmeme, pošleme vám potvrzení na tuto adresu.',
    ),
    paragraph('Kód přihlášky:', LABEL_STYLE),
    `<p style="${APPLICATION_CODE_STYLE}">${escapeHtml(applicationCode)}</p>`,
    paragraph('Při případném dotazu nám kód pomůže najít vaši přihlášku.'),
    houseEnding({
      question: 'Máte dotaz? Odpovězte na tento e-mail.',
      reason:
        'Tento e-mail jsme vám poslali, protože tato adresa je uvedená jako kontaktní e-mail v přihlášce do spolku.',
      retention: [
        'Pokud do 12 měsíců od odeslání přihlášky nezaznamenáme vaše přijetí, přihlášku i podepsané prohlášení smažeme.',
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
