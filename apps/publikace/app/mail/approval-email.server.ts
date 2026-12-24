import { createHash } from 'node:crypto'

import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import { APPROVAL_SUBJECT_PREFIX } from '../domain/approvals.ts'
import {
  escapeHtml,
  houseEnding,
  htmlDocument,
  PARAGRAPH_STYLE,
  SENDER_NAME,
} from './association.server.ts'

/**
 * The e-mail that brings an author the final version of their article and asks for the consent to
 * the editorial clause. The clause is a legal text the author's „Souhlasím“ agrees to, so its words
 * are never changed as mere copy. The reply is found by the subject's prefix and tag, so both stay
 * in it.
 */

export type ApprovalEmailDetails = {
  articleName: string
  /** The PDF as `licenceAttachment` makes it, under the same hash. */
  attachment: NonNullable<MailMessage['attachments']>[number]
  authorEmail: string
  clauseKey: string
  issueName: string
  pdfHash: string
  /** The author had agreed to an earlier version (`20f`); implies `replacesEarlier`. */
  replacesAgreed: boolean
  /** A request for an earlier version may have reached the author (`20f`). */
  replacesEarlier: boolean
  sendKey: string
  signature: string
}

/**
 * The Mailer remembers a key for three days, so a change of the prefix or of what is hashed sends
 * again what an earlier run sent and did not write down.
 */
export function approvalMailKey(sendKey: string): string {
  return `article-approvals:${createHash('sha256').update(sendKey).digest('hex')}`
}

function opening(details: ApprovalEmailDetails): string[] {
  let name = escapeHtml(details.articleName)
  let issue = escapeHtml(details.issueName)
  if (details.replacesAgreed) {
    return [
      `<p style="${PARAGRAPH_STYLE}">zasíláme vám novou finální verzi díla <strong>„${name}“</strong> určeného k&nbsp;publikaci v&nbsp;časopisu Vedneměsíčník, číslo vydání <strong>${issue}</strong>.</p>`,
      `<p style="${PARAGRAPH_STYLE}">Váš předchozí souhlas se vztahuje k&nbsp;dřívější verzi. Prostudujte si prosím přiložené PDF a&nbsp;potvrďte následující redakční doložku odpovědí na tento e-mail.</p>`,
    ]
  }
  if (details.replacesEarlier) {
    return [
      `<p style="${PARAGRAPH_STYLE}">zasíláme vám novou finální verzi díla <strong>„${name}“</strong> určeného k&nbsp;publikaci v&nbsp;časopisu Vedneměsíčník, číslo vydání <strong>${issue}</strong>.</p>`,
      `<p style="${PARAGRAPH_STYLE}">Pokud vám přišla dřívější žádost, už na ni prosím neodpovídejte.</p>`,
      `<p style="${PARAGRAPH_STYLE}">Prostudujte si prosím přiloženou novou verzi a&nbsp;potvrďte následující redakční doložku odpovědí na tento e-mail, i&nbsp;pokud jste s&nbsp;dřívější verzí už souhlasili.</p>`,
    ]
  }
  return [
    `<p style="${PARAGRAPH_STYLE}">zasíláme vám finální verzi díla <strong>„${name}“</strong> určeného k&nbsp;publikaci v&nbsp;časopisu Vedneměsíčník, číslo vydání <strong>${issue}</strong>.</p>`,
    `<p style="${PARAGRAPH_STYLE}">Prosíme vás o&nbsp;prostudování zaslaného dokumentu a&nbsp;potvrzení následující redakční doložky.</p>`,
  ]
}

function clauseAndRequest(details: ApprovalEmailDetails): string[] {
  let hash = escapeHtml(details.pdfHash)
  let name = escapeHtml(details.articleName)
  let signature = escapeHtml(details.signature)
  return [
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:separate;border:1px solid #6B7280;border-radius:8px;margin:0 0 16px"><tr><td style="padding:16px;font-size:14px;line-height:1.6">`,
    `<p style="margin:0 0 12px;padding:0 0 10px;border-bottom:1px solid #CAD5E2;font-weight:700">Redakční doložka</p>`,
    `<p style="margin:0 0 12px">Autor potvrzuje, že se seznámil s&nbsp;finální verzí díla<br><strong>„${name}“</strong><br>identifikovanou ověřovacím otiskem (hash):<br><span style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px;word-break:break-all">${hash}</span><br>a&nbsp;souhlasí s&nbsp;jeho zveřejněním v&nbsp;časopisu Vedneměsíčník.</p>`,
    `<p style="margin:0 0 12px">Autor potvrzuje, že je autorem nebo spoluautorem tohoto díla a&nbsp;že k&nbsp;dílu neváznou práva třetích osob bránící jeho užití podle této licence.</p>`,
    `<p style="margin:0 0 12px">Autor prohlašuje, že je oprávněn udělit níže uvedenou licenci v&nbsp;rozsahu odpovídajícím jeho autorským právům a&nbsp;že v&nbsp;případě, že by se ukázalo, že k&nbsp;části díla váznou práva třetích osob, nese za takovou skutečnost odpovědnost.</p>`,
    `<p style="margin:0 0 12px">Autor tímto uděluje spolku Vedneměsíčník, z. s., IČO 22851356, bezúplatnou nevýhradní licenci k&nbsp;užití díla pro účely vydávání časopisu Vedneměsíčník, zejména k&nbsp;jeho zveřejnění v&nbsp;tištěné i&nbsp;digitální podobě, na webových stránkách, v&nbsp;online archivu a&nbsp;pro propagaci časopisu, včetně zveřejnění na sociálních sítích.</p>`,
    `<p style="margin:0 0 12px">Autor souhlasí s&nbsp;jazykovými a&nbsp;stylistickými úpravami díla, se zkrácením textu a&nbsp;s&nbsp;úpravami rozsahu a&nbsp;formátu pro potřeby vydání a&nbsp;zveřejnění, přičemž dílo nebude měněno způsobem snižujícím jeho hodnotu.</p>`,
    `<p style="margin:0 0 12px">Autor souhlasí s&nbsp;uvedením svého jména ve tvaru:<br><strong>„${signature}“</strong></p>`,
    `<p style="margin:0 0 12px">Licence se poskytuje bez územního omezení a&nbsp;na dobu trvání majetkových autorských práv k&nbsp;dílu.</p>`,
    `<p style="margin:0">Potvrzení souhlasu bude redakcí uchováno jako doklad o&nbsp;udělení licence.</p>`,
    `</td></tr></table>`,
    `<p style="${PARAGRAPH_STYLE}">Prosím, potvrďte souhlas odpovědí na tento e-mail jediným slovem <strong>„Souhlasím“</strong>.</p>`,
    `<p style="${PARAGRAPH_STYLE}">Takovou odpověď zpracujeme automaticky, jiné znění vyžaduje ruční kontrolu. Pokud máte dotaz nebo připomínku, napište je do odpovědi.</p>`,
  ]
}

export function approvalEmail(details: ApprovalEmailDetails): MailMessage {
  let { articleName, clauseKey, issueName } = details
  let subject = `${APPROVAL_SUBJECT_PREFIX} „${articleName}“ – ${issueName} [${clauseKey}]`
  let body = [
    `<p style="${PARAGRAPH_STYLE}">Dobrý den,</p>`,
    ...opening(details),
    ...clauseAndRequest(details),
    houseEnding({
      question: 'Máte dotaz? Odpovězte na tento e-mail.',
      reason:
        'Tento e-mail jsme vám poslali, protože tato adresa je uvedená u vašeho jména mezi autory článku.',
      signOff: 'Děkujeme.',
    }),
  ].join('')

  return {
    attachments: [details.attachment],
    htmlBody: htmlDocument(subject, body),
    idempotencyKey: approvalMailKey(details.sendKey),
    name: SENDER_NAME,
    subject,
    to: details.authorEmail,
  }
}
