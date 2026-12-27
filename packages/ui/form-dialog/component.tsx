import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { CsrfField } from '../csrf-field/component.tsx'
import { Dialog } from '../public/dialog/component.tsx'

export type FormDialogProps = Omit<Props<'form'>, 'class' | 'method'> & {
  /** Where the form posts. */
  action: string
}

/* The 16 px `Dialog` puts between its parts, which the form around them takes over. */
const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/**
 * A `Dialog` that is one form, 480 px whatever the number of its fields: a `DialogTitle`, a
 * `DialogBody` with the fields and `DialogActions` go between its tags. Its other attributes reach the
 * `<form>`, `noValidate` where the server words the errors.
 *
 * It loads a whole page (`data-rmx-document`), since `autofocus` on a refused field only takes effect
 * when a document loads.
 */
export function FormDialog(handle: Handle<FormDialogProps>) {
  return () => {
    let { children, mix, ...attributes } = handle.props
    return (
      <Dialog maxWidth="480px">
        <form {...attributes} data-rmx-document method="post" mix={[formStyle, mix]}>
          <CsrfField />
          {children}
        </form>
      </Dialog>
    )
  }
}
