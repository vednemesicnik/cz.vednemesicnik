import type { InvoiceRepository } from '../../../data/invoice-repository.ts'
import { AUTHOR, draft, EDITOR } from '../../../data/test-data.server.ts'
import { today } from '../../../domain/dates.ts'
import type { Invoice, InvoiceDraft } from '../../../domain/invoice.ts'
import { type SignedInApp, startSignedInApp } from '../../../signed-in-app.server.ts'

/* What the tests of the questions about an invoice start from: the whole app, and invoices in the
   state a question is asked in. */

/** The text of a page as a person reads it, its non-breaking spaces as plain ones. */
export function textIn(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replaceAll('&nbsp;', ' ')
    .replace(/\s+/g, ' ')
}

/** The dialog of a page and nothing under it. */
export function dialogIn(html: string): string {
  let start = html.search(/<div[^>]*role="dialog"/)
  return start === -1 ? '' : html.slice(start)
}

/** Where an answer leads, a whole address or one of the app alike. */
export function locationOf(response: Response): string {
  return response.headers.get('Location') ?? ''
}

export type QuestionsApp = SignedInApp & {
  /** An issued invoice for 200 Kč, which its customer has been sent. */
  sent(overrides?: Partial<InvoiceDraft>): Promise<Invoice>
}

export async function startQuestionsApp(): Promise<QuestionsApp> {
  let app = await startSignedInApp()
  return {
    ...app,
    async sent(overrides) {
      let invoice = await issueInvoice(app.repository, overrides)
      return app.repository.recordSent(
        invoice.id,
        { isByHand: true, on: today(), to: '', via: 'in-person', versionNumber: null },
        AUTHOR,
      )
    },
  }
}

/** An issued invoice for 200 Kč that waits to be sent. */
export async function issueInvoice(
  repository: InvoiceRepository,
  overrides: Partial<InvoiceDraft> = {},
): Promise<Invoice> {
  let issueDate = today()
  let created = await repository.createDraft(
    draft({ dueDate: issueDate.add({ days: 14 }), issueDate, ...overrides }),
    EDITOR,
  )
  return repository.issueInvoice(created.id, EDITOR)
}
