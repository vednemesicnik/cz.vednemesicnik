import { createAction } from 'remix/router'

import { authorOf } from '../../domain/person.ts'
import { requireMember } from '../../middleware/member.server.tsx'
import { Repository } from '../../middleware/repository.server.ts'
import { routes } from '../../routes.ts'
import { InternalNoteRow } from './detail/internal-note-row.tsx'
import { invoiceNotFound } from './invoice-not-found.ts'
import { backFrom } from './invoice-redirects.ts'

/**
 * The note's own region, which is what the doklad's frame asks for.
 *
 * The row and nothing around it: the answer is the content of a `<Frame>`, so a `Layout`
 * here would draw a second page inside the first. `renderToStream` gives a fragment with
 * no HTML root a `<head>` of its own for the `css()` it collected, so the row's styles
 * travel with it.
 */
export const showNote = createAction(routes.invoices.note, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    return context.render(<InternalNoteRow invoice={invoice} />)
  },
})

/**
 * Writes the note, and answers whoever asked in the terms they asked in.
 *
 * Two answers. The panel's island has a region to reload and no use for a page, so it asks
 * for JSON and gets `204`. A submitted form has to land somewhere, and where it lands is the
 * screen it was written on — see {@link backFrom}.
 */
export const saveNote = createAction(routes.invoices.saveNote, {
  middleware: [requireMember()],
  async handler(context) {
    let repository = context.get(Repository)
    let invoice = await repository.getInvoice(context.params.id)
    if (invoice === null) return invoiceNotFound()

    await repository.setInternalNote(
      invoice.id,
      String(context.formData.get('internalNote') ?? ''),
      authorOf(context.auth.identity),
    )

    if (context.request.headers.get('Accept')?.includes('application/json') === true) {
      return new Response(null, { status: 204 })
    }

    return backFrom(context.formData.get('from'), invoice, context.request.url)
  },
})
