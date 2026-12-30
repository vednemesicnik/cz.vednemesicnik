import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { DEFAULT_ISSUER_LABEL } from '../../domain/invoice.ts'
import type { Editor } from '../../middleware/auth.server.ts'
import { Repository } from '../../middleware/repository.server.ts'
import type { AppContext } from '../../router.ts'
import { SignaturePage, type SignaturePageProps } from './signature-page.tsx'

/** What the page reads of an action's context. Loose, since the actions' contexts differ. */
type PageContext = {
  auth: { identity: Editor }
  get(key: unknown): unknown
  render: AppContext['render']
}

/** Draws _Váš podpis_ of the person asking, with a refused upload or the dialog over it. */
export async function renderSignature(
  context: PageContext,
  state: Pick<SignaturePageProps, 'isAskingLabel' | 'uploadError'> = {},
  init?: ResponseInit,
): Promise<Response> {
  let editor = context.auth.identity
  let repository = context.get(Repository) as InvoiceRepository
  let person = await repository.getPerson(editor.id)

  return context.render(
    <SignaturePage
      {...state}
      editor={editor}
      issuerLabel={person?.issuerLabel ?? DEFAULT_ISSUER_LABEL}
      signature={person?.signature ?? null}
    />,
    init,
  )
}
