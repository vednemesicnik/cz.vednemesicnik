import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { DEFAULT_ISSUER_LABEL } from '../../domain/invoice.ts'
import type { Editor } from '../../middleware/auth.server.ts'
import type { SignaturePageProps } from './signature-page.tsx'

/** What _Váš podpis_ shows of the person asking. */
export async function readSignaturePage(
  repository: InvoiceRepository,
  editor: Editor,
): Promise<SignaturePageProps> {
  let person = await repository.getPerson(editor.id)

  return {
    editor,
    issuerLabel: person?.issuerLabel ?? DEFAULT_ISSUER_LABEL,
    signature: person?.signature ?? null,
  }
}
