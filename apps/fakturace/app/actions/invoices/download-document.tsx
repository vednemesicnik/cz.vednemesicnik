import { createAction } from 'remix/router'

import { documentFileName } from '../../domain/document-name.ts'
import { currentVersion } from '../../domain/document-version.ts'
import { Documents } from '../../middleware/documents.server.ts'
import { flashFailedDownload } from '../../middleware/failed-download.server.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { attachmentDisposition, inlineDisposition } from './document-download.ts'
import { DocumentPanelError } from './document-panel.tsx'
import { invoiceNotFound } from './invoice-not-found.ts'
import { toDetail } from './invoice-redirects.ts'

/**
 * The filed document — kept, or looked at.
 *
 * The counterpart to `preview`, and `7k` is why they are two things rather than two
 * names for one: *"Náhled se kreslí z dat, Stáhnout PDF vydá uložený soubor."* This
 * one therefore has states the preview does not — a draft and an invoice whose
 * render failed have no file, and answer 404.
 *
 * `8b` splits the second of those again, into the menu's *Stáhnout PDF* and the send
 * screen's *Otevřít PDF*: the same bytes down the same path, one header apart. The
 * mode is a query parameter rather than a second route because nothing about the
 * resource differs — only what the browser is asked to do with it.
 *
 * **Failure answers in the shape of wherever the person is left standing** (`9g`,
 * *"Hláška patří tam, kde člověk stojí"*). A download navigates this panel away, so
 * its failure redirects back to the doklad and waits there as the banner `7k` draws.
 * An opened document leaves the send screen untouched in the previous panel, so its
 * failure is a page in the empty one — and, deliberately, a page with no way back
 * into the app.
 *
 * The bytes are proxied rather than linked. `fileUrl` points at Drive, where the
 * file belongs to the service account that filed it; a link would work for whoever
 * shares that account and silently fail for everybody else.
 */
export const downloadDocument = createAction(routes.invoices.document, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    let inline = context.url.searchParams.get('mode') === 'inline'

    let documentVersion = currentVersion(invoice.versions)
    if (documentVersion === null) return invoiceNotFound('Faktura zatím nemá uložený dokument.')

    let fetched = await context.get(Documents).fetchPdf(documentVersion.fileId)
    if (!fetched.ok) {
      if (inline) {
        /* 502 rather than the 422 the thrown refusal ends as: nothing here was refused
           by a rule, the service behind Drive did not answer. The status is invisible to
           the person either way, but the two are different failures and a log that calls
           them the same thing is a log that hides one. */
        return context.render(
          <DocumentPanelError
            href={context.url.pathname + context.url.search}
            number={invoice.number}
          />,
          { status: 502 },
        )
      }

      /* Back to the doklad with the banner waiting there, rather than a page that has
         taken the invoice away. The file is named from the invoice because `fetched.name`
         exists only on the answer that did not come — `documentFileName` is the name the
         filing used, so it is the one the person would have received. */
      flashFailedDownload(context, {
        fileName: documentFileName(invoice),
        href: context.url.pathname + context.url.search,
      })

      return toDetail(invoice)
    }

    return new Response(Buffer.from(fetched.bytes, 'base64'), {
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Disposition': inline
          ? inlineDisposition(fetched.name)
          : attachmentDisposition(fetched.name),
        'Content-Type': fetched.contentType,
        'X-Content-Type-Options': 'nosniff',
      },
    })
  },
})
