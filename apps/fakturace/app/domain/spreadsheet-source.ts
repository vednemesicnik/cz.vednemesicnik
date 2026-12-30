import { namedAuthor } from './person.ts'

/**
 * Who stands as the actor in the history of an invoice taken over from the spreadsheet that kept
 * the invoices before this app.
 *
 * The spreadsheet knows on which day an invoice was issued, paid or cancelled, and not who wrote
 * the payment down or cancelled it, so the history names the source of the record and no person.
 */
export const INVOICE_SPREADSHEET = namedAuthor('Tabulka faktur')
