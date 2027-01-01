import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { dueDateOnDocument, type Invoice } from '../domain/invoice.ts'

/** "splatnost 17. 1. 2027", "splatnost při předání": the term inside a line, after its word. */
export function termInSentence(invoice: Invoice): string {
  let term = dueDateOnDocument(invoice)
  return tied`splatnost ${term.charAt(0).toLowerCase()}${term.slice(1)}`
}
