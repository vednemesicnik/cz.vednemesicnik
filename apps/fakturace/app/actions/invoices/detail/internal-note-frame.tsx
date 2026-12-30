import type { Handle } from 'remix/component'
import { Frame } from 'remix/component'

import type { Invoice } from '../../../domain/invoice.ts'
import { routes } from '../../../routes.ts'
import { internalNoteFrameName } from '../../../ui/invoice-actions.ts'

/**
 * The note's place under the head: one region, one address, drawn by the server.
 *
 * The note is written in a panel that saves on every way out, so what it wrote has to appear
 * without the page reloading. `GET /invoices/issued/:id/note` is the address that makes that
 * cost nothing: the frame asks for the region again and the row inside it is the server's
 * drawing, first paint and every save alike.
 *
 * **Blocking — no `fallback`** — so the note arrives with the page instead of appearing a
 * moment later. What it costs is one sub-request while the doklad renders, and what it buys is
 * that the head does not move under the reader's eyes.
 */
export function InternalNoteFrame(handle: Handle<{ invoice: Invoice }>) {
  return () => {
    let name = internalNoteFrameName(handle.props.invoice.id)

    return <Frame name={name} src={routes.invoices.note.href({ id: handle.props.invoice.id })} />
  }
}
