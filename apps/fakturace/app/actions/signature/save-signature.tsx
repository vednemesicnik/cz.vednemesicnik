import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { readSignatureUpload } from '../../domain/public/settings-form.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { Signatures } from '../../middleware/signatures.server.ts'
import { routes } from '../../routes.ts'
import { readSignaturePage } from './read-signature-page.ts'
import { SignaturePage } from './signature-page.tsx'

/**
 * Stores the person's signature, or takes it off them (`intent=remove`). A form of its own, so an
 * upload that fails disturbs nothing else on the page.
 */
export const saveSignature = createAction(routes.signature.save, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let editor = context.auth.identity

    let refused = async (message: string) =>
      context.render(
        <SignaturePage {...await readSignaturePage(repository, editor)} signatureError={message} />,
        { status: 400 },
      )

    /*
     * Removing forgets the signature and leaves the image: every invoice issued while it was set
     * holds its key in `issuing_parties`, and deleting the bytes would blank the signature on
     * documents the customer already has. The nightly sweep deletes an image nothing prints
     * (`jobs/session-sweep.server.ts`).
     */
    if (context.formData.get('intent') === 'remove') {
      await repository.savePersonSignature(editor.id, null)
      // The image goes from the page either way; the toast says that it was the button that did it.
      flashToast(context, { message: 'Podpis odebrán', tone: 'neutral' })
      return redirect(routes.signature.index.href(), 303)
    }

    let uploaded = context.formData.get('signature')
    if (!(uploaded instanceof File) || uploaded.size === 0) {
      return refused('Vyberte soubor s podpisem.')
    }

    let result = readSignatureUpload(new Uint8Array(await uploaded.arrayBuffer()))
    if (!result.ok) return refused(result.error)

    await repository.savePersonSignature(editor.id, {
      fileName: uploaded.name,
      key: await context.get(Signatures).store(result.bytes),
    })
    flashToast(context, { message: 'Podpis uložen', tone: 'neutral' })
    return redirect(routes.signature.index.href(), 303)
  },
})
