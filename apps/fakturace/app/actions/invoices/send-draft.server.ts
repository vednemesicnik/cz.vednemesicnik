import type { RequestContext } from 'remix/router'
import { Session } from 'remix/session'

import type { InvoiceId } from '../../domain/invoice.ts'

/**
 * A written message carried across the repair of a refused send.
 *
 * `8b`'s *Vystavit dokument znovu* is a POST of its own that ends on the send screen again, and
 * that screen composes from the template. What was typed — the words, the address, the copies
 * left ticked — would otherwise be gone by the time the verified copy can go with it. So the
 * button submits the send form, and the draft waits in the session for the one page that reads
 * it: not in the URL, where `8b` keeps it out, and not in a POST answer, which a reload would
 * repeat as a second filing.
 */
export type SendDraft = {
  /** The address the window opened with, which is what an edit of *Komu* is measured against. */
  addressedTo: string
  body: string
  /** The copies still ticked. The form posts only those. */
  copies: string[]
  subject: string
  to: string
}

type Waiting = SendDraft & { invoiceId: InvoiceId; isReminder: boolean }

type FlashSession = {
  flash?: (key: string, value: string) => void
  get?: (key: string) => unknown
  unset?: (key: string) => void
}

const DRAFT_KEY = 'send-draft'

/** What the send form posted, as a draft. */
export function sendDraftFrom(form: FormData): SendDraft {
  let text = (name: string) => String(form.get(name) ?? '')

  return {
    addressedTo: text('addressedTo'),
    body: text('body'),
    copies: form.getAll('copy').map((value) => String(value)),
    subject: text('subject'),
    to: text('to').trim(),
  }
}

export function flashSendDraft(context: { get: RequestContext['get'] }, waiting: Waiting): void {
  let session = context.get(Session) as FlashSession | undefined
  session?.flash?.(DRAFT_KEY, JSON.stringify(waiting))
}

/**
 * The draft left for this screen, read once.
 *
 * A draft for another invoice, or for the reminder when the invoice is being sent, is dropped
 * rather than shown: words written about one message do not belong in another.
 */
export function takeSendDraft(
  context: { get: RequestContext['get'] },
  invoiceId: InvoiceId,
  isReminder: boolean,
): SendDraft | null {
  let session = context.get(Session) as FlashSession | undefined
  let raw = session?.get?.(DRAFT_KEY)
  session?.unset?.(DRAFT_KEY)

  if (typeof raw !== 'string') return null

  let waiting: Waiting
  try {
    waiting = JSON.parse(raw) as Waiting
  } catch {
    return null
  }

  if (waiting.invoiceId !== invoiceId || waiting.isReminder !== isReminder) return null

  let { addressedTo, body, copies, subject, to } = waiting
  return { addressedTo, body, copies, subject, to }
}
