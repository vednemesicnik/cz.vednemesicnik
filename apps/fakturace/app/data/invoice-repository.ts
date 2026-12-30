import type { CustomerStore } from './customers.server.ts'
import type { DeliveryStore } from './deliveries.server.ts'
import type { DocumentVersionStore } from './document-versions.server.ts'
import type { InvoiceStore } from './invoices.server.ts'
import type { PaymentStore } from './payments.server.ts'
import type { PeopleStore } from './people.server.ts'
import type { RecurrenceStore } from './recurrences.server.ts'
import type { SettingsStore } from './settings.server.ts'

/**
 * Everything the app needs from storage, put together from what each part keeps.
 *
 * There is no general `setStatus`: issuing spends a number, sending records a channel and an
 * address, a payment has its day, and each may be reached from states of its own
 * (`invoice-transitions.ts`). One setter would push all of that into the callers. An act returns
 * the record it wrote, so a caller never reads it again.
 *
 * `by` is whom the record keeps, mostly the signed-in editor (`authorOf`). The methods that write or
 * issue a document take an `Actor`: the document carries the name of that day, and the signature that
 * goes on it is read from the person.
 */
export type InvoiceRepository = CustomerStore &
  DeliveryStore &
  DocumentVersionStore &
  InvoiceStore &
  PaymentStore &
  PeopleStore &
  RecurrenceStore &
  SettingsStore

/**
 * A refusal that has a named way out, for the few that do.
 *
 * Most refusals here are a sentence and a thing to go and do by hand — fix the address,
 * issue the document. `refile-document` is the exception the design drew an action for
 * (`8b`): a filed PDF that stopped matching what was issued is repaired by making it
 * again, and the banner carries the button.
 *
 * A field rather than a second kind of failure to catch: the literal union narrows exactly
 * as a guard of its own would, and cannot be typoed either.
 */
export type RepositoryRepair = 'refile-document'

/**
 * A failure the person filling the form should read: a missing invoice, an edit of a
 * cancelled one, a number that cannot be allocated.
 *
 * The message is Czech and user-facing. Anything that is genuinely a bug should throw a
 * plain `Error` instead and surface as a 500.
 *
 * **A real `Error`, made by a function.** The `Error` is load-bearing three times over: it
 * carries the stack that tells a bug from a refusal, it keeps `no-throw-literal` satisfied,
 * and a thrown plain object logs as `[object Object]` and prints nothing useful on an
 * unhandled rejection. The *function* is what the rest of the app is written in — every
 * other thing here that can fail answers with a value rather than with a constructor.
 */
export type RepositoryError = Error & {
  /**
   * The control the sentence is about, or null when it is about the document itself.
   *
   * `9g`: a refusal a field can fix stands under that field, and one about the state of the
   * doklad stands over the whole question. The rule knows which it is and the screen does
   * not, so the name travels with the sentence — whether the screen has such a control is
   * the screen's own question to answer (`questionAddresses` in `ui/invoice-questions.tsx`).
   */
  readonly field: string | null
  name: 'RepositoryError'
  /** The repair the screen may offer, or null when the person has to act themselves. */
  readonly repair: RepositoryRepair | null
}

/**
 * The two things a refusal may carry besides its sentence.
 *
 * Named rather than positional: they are independent — a rule about a field offers no
 * repair and the one repair there is names no field — and a second positional argument
 * would have every caller of the first pass `null` for the other.
 */
type RefusalDetail = { field?: string | null; repair?: RepositoryRepair | null }

export function repositoryError(
  message: string,
  { field = null, repair = null }: RefusalDetail = {},
): RepositoryError {
  return Object.assign(new Error(message), { field, name: 'RepositoryError' as const, repair })
}

/**
 * Whether a caught value is one of this app's refusals.
 *
 * The name rather than an identity. `instanceof` compares against the one constructor the
 * comparing module happens to hold, so a module loaded twice — two copies in a bundle, a
 * test reaching the same file through a different specifier — makes two of them, and a
 * refusal thrown by one stops being recognised by the other. A name is the same string
 * whichever copy wrote it.
 */
export function isRepositoryError(error: unknown): error is RepositoryError {
  return error instanceof Error && error.name === 'RepositoryError'
}
