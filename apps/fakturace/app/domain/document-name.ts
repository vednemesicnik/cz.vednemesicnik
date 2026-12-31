import type { Invoice } from './invoice.ts'

/**
 * What this document is called — on Drive, and in the customer's mailbox.
 *
 * One name, decided here, used by both. Until `SCRIPT__Drive__Invoice_Pdf#23` there were two:
 * the filing script assembled its own from the number and the version — `faktura-20260013-
 * verze-2.pdf` — because a folder holding one file per version wanted them sorted together,
 * and the attachment deliberately dropped that suffix rather than put a question in front of
 * the customer they have nothing to do with (*is there a version 3, what was in version 1?*).
 *
 * Drive now holds one file per document, so the suffix distinguishes nothing and the two
 * names have no reason to differ. Two names for the same bytes is a trap for whoever compares
 * them later, so the app sends this one with the render and the script files it under it.
 *
 * Nothing is lost by dropping the version from the name, because the name was never the
 * record. Which version somebody received is on the `sent` event beside it, and `5c` puts the
 * difference in the message — *"v e-mailu verze 2 je řečeno, že nahrazuje dřívější"*. A
 * sentence the reader cannot miss beats a suffix they would have to interpret.
 *
 * **The name says which kind of document this is** — decided 12 Aug 2026, on the rule that a
 * file name names the document rather than the app that made it. `faktura-` on a corrective
 * document would be the first thing the reader sees contradicting the one thing `7i` builds
 * on: it carries no variable symbol and no QR because it is not a demand for payment. The
 * kind is read off `series` and not off the number's prefix, because the prefix is a property
 * of the run and a run can be renumbered.
 *
 * Lower case and hyphenated, because the name travels: a file called `Faktura 20260014.pdf`
 * arrives in some mail clients with its space percent-encoded.
 */
export function documentFileName(invoice: Invoice): string {
  let kind = invoice.series === 'correction' ? 'opravny-doklad' : 'faktura'
  /* A document being filed or sent has a number — filing refuses a draft outright and
     delivery refuses without a filed version — so the fallback is unreachable. Named rather
     than thrown: a missing file name is a worse way to fail than an odd one. */
  return `${kind}-${invoice.number ?? 'koncept'}.pdf`
}

/**
 * What the sheet calls the document at its head, and the export in its kind column — one word
 * for the customer and the accountant alike.
 *
 * *Opravný doklad*, not *Opravný daňový doklad*: the word *daňový* belongs to the VAT-payer
 * branch of the heading (`27 Doklad - mezní stavy` 9d cases 2 and 7), and the app has no flag that could say
 * a supplier is one.
 */
export function documentHeading(invoice: Invoice): string {
  return invoice.series === 'correction' ? 'Opravný doklad' : 'Faktura'
}

/** The ending an adjective about the document takes: _faktura odepsaná_, _opravný doklad odepsaný_. */
export function documentEnding({ series }: Invoice): 'á' | 'ý' {
  return series === 'correction' ? 'ý' : 'á'
}
