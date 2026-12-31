import type { Invoice } from '../../../domain/invoice.ts'

type DocumentWords = {
  /** _Stornovat fakturu 20260012?_ */
  accusative: string
  /** _Zapsat platbu faktury 20260012_ */
  genitive: string
  /** _Faktura zůstane v seznamu_, at the start of a sentence with a capital of its own. */
  nominative: string
}

const INVOICE: DocumentWords = {
  accusative: 'fakturu',
  genitive: 'faktury',
  nominative: 'faktura',
}

const CORRECTION: DocumentWords = {
  accusative: 'opravný doklad',
  genitive: 'opravného dokladu',
  nominative: 'opravný doklad',
}

/** What a question calls the document it asks about: an invoice, or a corrective document. */
export function documentWords({ series }: Invoice): DocumentWords {
  return series === 'correction' ? CORRECTION : INVOICE
}

export function capitalized(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`
}
