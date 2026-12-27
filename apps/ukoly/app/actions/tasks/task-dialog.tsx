import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'

import { VERSION_FIELD } from './public/task-form-fields.ts'

export type TaskDialogProps = {
  action: string
  /** Where _Zpět_ leads: the page under the dialog. */
  backHref: string
  children?: RemixNode
  /** Whether the focus starts elsewhere than on _Zpět_, on a field whose text was refused. */
  isBodyFocused?: boolean
  /** What the submit says while it waits on more than the app, as the membership service. */
  pendingLabel?: string
  submitLabel: string
  title: string
  /** The version of the task the person was asked about. */
  version: number
}

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/**
 * The question before a move of a task (`14a`–`14e`), one form over the task's page. The way out is
 * _Zpět_, since _Zrušit_ here cancels a task, and the focus starts on it. The form asks for a whole
 * page (`data-rmx-document`): `autofocus` on a refused field takes effect only when a document
 * loads.
 */
export function TaskDialog(handle: Handle<TaskDialogProps>) {
  return () => {
    let { action, backHref, children, isBodyFocused, pendingLabel, submitLabel, title, version } =
      handle.props
    return (
      <Dialog maxWidth="480px">
        <form action={action} data-rmx-document method="post" mix={formStyle}>
          <CsrfField />
          <input name={VERSION_FIELD} type="hidden" value={String(version)} />
          <DialogTitle>{title}</DialogTitle>
          <DialogBody>{children}</DialogBody>
          <DialogActions>
            {pendingLabel === undefined ? (
              <>
                <DialogCancel autofocus={isBodyFocused === true ? undefined : true} href={backHref}>
                  Zpět
                </DialogCancel>
                <Button size="sm" type="submit">
                  {submitLabel}
                </Button>
              </>
            ) : (
              <PendingSubmit
                cancel={{ hasFocus: isBodyFocused !== true, href: backHref, label: 'Zpět' }}
                label={submitLabel}
                pendingLabel={pendingLabel}
              />
            )}
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
