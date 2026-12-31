import type { Invoice } from '../../../domain/invoice.ts'
import type { AskedFrom } from '../../../ui/asked-from.ts'
import type { Refusal } from './refusal.ts'

/** What every dialog about an invoice is drawn from. */
export type QuestionProps = {
  from: AskedFrom
  invoice: Invoice
  /** Set when the answer was refused. */
  refusal?: Refusal
}
