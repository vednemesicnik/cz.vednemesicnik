import type { Customer } from '../../domain/customer.ts'
import { isReadyToInvoice, missingBillingDetails } from '../../domain/customer.ts'
import {
  checkInvoiceForm,
  incompleteCustomerText,
  listInvoiceFormProblems,
  toFormValues,
} from '../../domain/invoice-form.ts'
import type {
  InvoiceFormProblem,
  InvoiceFormReader,
  InvoiceFormValues,
} from '../../domain/invoice-form.ts'
import type { Invoice, Settings } from '../../domain/invoice.ts'

/**
 * Everything standing between this draft and its number.
 *
 * `Zpětná vazba 9g` asks the screen to announce in advance everything it knows from its own data —
 * *"chybějící adresa, prázdná faktura, storno"* — so both halves of the refusal are gathered
 * here rather than waiting to be discovered one press at a time. The invoice's own rules come
 * from the domain; the customer's completeness is a fact about *their card*, which is why the
 * sentence sends the reader there and not to this form.
 *
 * Read by both screens the draft has: the doklad takes the sentences, the form takes them with
 * their fields, and the two say the same thing because there is one list.
 */
export function blockingIssue(
  invoice: Invoice,
  customer: Customer | null,
  settings: Settings,
  reader: InvoiceFormReader,
): readonly InvoiceFormProblem[] {
  if (invoice.status !== 'draft') return []

  return blockingIssueValues(toFormValues(invoice), customer, settings, reader)
}

/**
 * The same list, asked of a form that may not have been written yet.
 *
 * `missingBeforeIssueProblems` is `checkInvoiceForm(toFormValues(invoice))` and nothing else,
 * so the check an invoice answers and the check a form answers were always the same check with
 * one of them reached through a stored row. Saying it once is what lets *Vystavit a …* refuse
 * an unsaved form **before** writing a draft nobody asked for — a refusal that arrived after
 * the write would leave a koncept behind every time somebody pressed the button too early.
 */
export function blockingIssueValues(
  values: InvoiceFormValues,
  customer: Customer | null,
  settings: Settings,
  reader: InvoiceFormReader,
): InvoiceFormProblem[] {
  let missing = listInvoiceFormProblems(checkInvoiceForm(values, settings, reader))
  if (customer !== null && !isReadyToInvoice(customer)) {
    let message = incompleteCustomerText(customer.name, missingBillingDetails(customer))
    /* The record and its copy on the document mostly lack the same, which is said once. */
    missing = missing.filter((problem) => problem.message !== message)
    missing.push({ anchor: { kind: 'customerRecord' }, message })
  }

  return missing
}
