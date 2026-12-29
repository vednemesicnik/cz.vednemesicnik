import {
  consentIdempotencyKey,
  consentSubject,
  WRONG_NAME_TEXT,
  type HolderName,
} from '../domain/artwork.ts'
import { keepOneLetterWords } from '@vednemesicnik/ui/public/typography.ts'
import {
  ASSOCIATION_ID,
  emailCard,
  emailParagraph,
  emailText,
  escapeHtml,
  houseEnding,
  htmlDocument,
  SENDER_NAME,
} from './association.server.ts'
import { hashValue, sourceValue, storedNameValue } from './contract-values.server.ts'
import type { MailAttachment, MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

/**
 * The consent request a provider gets for one batch (`21c`): the licence terms in the body, on a
 * card of their own, and one licence PDF per artwork attached.
 *
 * **The terms are a contract and stay word for word as the script sends them**
 * (`SCRIPT__Publication__Artwork_Upload/consent-email.html`), in the same structure: the numbered
 * list with the stored file name, _Autor_, _Zdroj_ and _Ověřovací otisk přílohy_, and the sentence
 * on the attachments below the card. The sentences around them are the app's own: they are in the
 * formal voice, and above the card they name the provider the terms speak of. A one-letter word is
 * kept with the next one by a no-break space, in the terms too: that changes how a line breaks, not
 * a word, a letter or a mark of the terms. The values a person typed go in afterwards, as typed.
 */

export type ConsentArtwork = {
  author: string | null
  /** The licence PDF's SHA-256, which names the attachment and the stored PDF alike. */
  pdfHash: string
  source: string | null
  /** `<sha256><ext>`, the artwork's file on Drive. */
  storedName: string
}

export type ConsentDetails = {
  artworks: readonly ConsentArtwork[]
  /** The licence PDFs in the artworks' order, base64. */
  attachments: readonly MailAttachment[]
  formKey: string
  /** The article or the artwork group the batch was sent to, which only the subject names. */
  holder: HolderName
  issueName: string
  /** Who gives the consent, as they typed their name into the form. */
  providerName: string
  tag: string
  to: string
}

export const CONSENT_QUESTION_LINE = 'Máte dotaz? Odpovězte na tento e-mail.'
export const CONSENT_REASON_LINE =
  'Tento e-mail jste obdrželi na základě nahrání obrazových děl pro Vedneměsíčník.'

function artworkRecord(artwork: ConsentArtwork, index: number): { record: string } {
  return {
    record: [
      `${index + 1}. ${storedNameValue(artwork.storedName)}`,
      `Autor: ${escapeHtml(artwork.author || 'neuveden')}`,
      `Zdroj: ${sourceValue(artwork.source || 'neuveden')}`,
      `Ověřovací otisk přílohy: ${hashValue(artwork.pdfHash)}`,
    ].join('<br>'),
  }
}

/** The terms, word for word as the script's template has them. */
function terms(issueName: string, artworks: readonly ConsentArtwork[]): string {
  return emailCard(
    [
      `${keepOneLetterWords('Poskytovatel potvrzuje, že je oprávněn udělit licenci k užití následujících obrazových děl určených k publikaci v časopisu Vedneměsíčník, číslo vydání')} <strong>${escapeHtml(issueName)}</strong>:`,
      ...artworks.map(artworkRecord),
      ...[
        'a že k dílům neváznou práva třetích osob bránící jejich užití podle této licence.',
        'Poskytovatel prohlašuje, že je oprávněn tuto licenci udělit a že v případě, že by se ukázalo, že k dílům váznou práva třetích osob, nese za takovou skutečnost odpovědnost.',
        `Poskytovatel tímto uděluje spolku Vedneměsíčník, z. s., IČO ${ASSOCIATION_ID}, bezúplatnou nevýhradní licenci k užití výše uvedených děl pro účely vydávání časopisu Vedneměsíčník, a to v tištěné i digitální podobě, ke zveřejnění na webových stránkách, v online archivu a pro propagaci časopisu, včetně sociálních sítí.`,
        'Poskytovatel souhlasí s technickými úpravami nezbytnými pro publikaci (ořez, změna rozlišení, barevné korekce), přičemž díla nebudou měněna způsobem snižujícím jejich hodnotu.',
        'Poskytovatel prohlašuje, že údaje o autorech uvedené u jednotlivých děl výše jsou správné a že je oprávněn sjednat způsob označení děl uvedený v tomto odstavci. U děl s uvedeným autorem souhlasí s uvedením autora ve znění uvedeném u příslušného díla. U děl označených výše údajem „Autor: neuveden“ souhlasí s jejich užitím bez uvedení autora a prohlašuje, že je oprávněn takové užití sjednat. Tento způsob označení se vztahuje i na další užití děl podle této licence.',
        'Licence se poskytuje bez územního omezení a na dobu trvání majetkových autorských práv k dílům.',
        'Potvrzení souhlasu bude redakcí uchováno jako doklad o udělení licence.',
      ].map(keepOneLetterWords),
    ],
    { heading: 'Souhlas s užitím obrazových děl' },
  )
}

export function consentEmail(details: ConsentDetails): MailMessage {
  let subject = consentSubject(details.holder, details.issueName, details.tag)
  let body = [
    emailText('Dobrý den,'),
    emailText(
      'v souvislosti s připravovanou publikací vašich obrazových děl v časopisu Vedneměsíčník vás prosíme o potvrzení níže uvedeného souhlasu s jejich užitím.',
    ),
    emailParagraph(
      `<span style="overflow-wrap:anywhere">Jako poskytovatele uvádíme vás: <strong>${escapeHtml(details.providerName)}</strong>, ${escapeHtml(details.to)}.</span>`,
    ),
    emailText(WRONG_NAME_TEXT),
    terms(details.issueName, details.artworks),
    emailText('Přílohy tohoto e-mailu s náhledy děl tvoří nedílnou součást tohoto souhlasu.'),
    emailParagraph(
      'Prosím, potvrďte souhlas odpovědí na tento e-mail jediným slovem <strong>„Souhlasím“</strong>.',
    ),
    emailText(
      'Takovou odpověď zpracujeme automaticky, jiné znění vyžaduje ruční kontrolu. Pokud máte dotaz nebo připomínku, napište je do odpovědi.',
    ),
    houseEnding({
      question: CONSENT_QUESTION_LINE,
      reason: CONSENT_REASON_LINE,
      signOff: 'Děkujeme.',
    }),
  ].join('')

  return {
    attachments: [...details.attachments],
    htmlBody: htmlDocument(subject, body),
    idempotencyKey: consentIdempotencyKey(details.formKey),
    name: SENDER_NAME,
    subject,
    to: details.to,
  }
}

/** The attachment of one licence PDF, named by its fingerprint as the stored PDF is. */
export function licenceAttachment(pdfHash: string, bytes: Uint8Array): MailAttachment {
  return {
    data: Buffer.from(bytes).toString('base64'),
    filename: `${pdfHash}.pdf`,
    mimeType: 'application/pdf',
  }
}
