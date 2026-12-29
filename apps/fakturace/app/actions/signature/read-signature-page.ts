import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { DEFAULT_ISSUER_LABEL, organisationName } from '../../domain/invoice.ts'
import type { Editor } from '../../middleware/auth.server.ts'
import type { SignaturePageProps } from './signature-page.tsx'

/** What _Váš podpis_ shows of the person asking. */
export async function readSignaturePage(
  repository: InvoiceRepository,
  editor: Editor,
): Promise<SignaturePageProps> {
  let [person, settings] = await Promise.all([
    repository.getPerson(editor.id),
    repository.getSettings(),
  ])

  return {
    editor,
    issuerLabel: person?.issuerLabel ?? DEFAULT_ISSUER_LABEL,
    orgName: organisationName(settings),
    signature: person?.signature ?? null,
  }
}
