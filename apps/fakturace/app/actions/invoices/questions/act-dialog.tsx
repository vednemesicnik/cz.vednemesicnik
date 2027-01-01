import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogActionsAside } from '@vednemesicnik/ui/public/dialog-actions-aside/component.tsx'
import { DialogActionsPair } from '@vednemesicnik/ui/public/dialog-actions-pair/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { css, type Handle, type RemixNode } from 'remix/component'

import { type AskedFrom, hrefFrom } from '../../../ui/asked-from.ts'

export type ActDialogProps = {
  /** The address of the act, without the page it was asked on. */
  action: string
  /** The third button, at the start of the row, sending the same form elsewhere. */
  aside?: RemixNode
  /** Where _Zpět_ leads: the page under the dialog. */
  backHref: string
  children?: RemixNode
  from: AskedFrom
  /** Whether the focus starts elsewhere than on _Zpět_, on what was refused. */
  isBodyFocused?: boolean
  /** The act cannot be taken back. */
  isDestructive?: boolean
  /** What the submit says while it waits on more than the app, as the service that makes the PDF. */
  pendingLabel?: string
  submitLabel: string
  title: string
}

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/**
 * The question before an act on an invoice, one form over the page it was asked on, which it is sent
 * with. Each drawing carries a key of its own, by which the same press sent twice is told from two.
 * A page with a list under the dialog stays where it is scrolled to; the others are loaded whole.
 */
export function ActDialog(handle: Handle<ActDialogProps>) {
  let actKey = newKey()

  return () => {
    let {
      action,
      aside,
      backHref,
      children,
      from,
      isBodyFocused = false,
      isDestructive = false,
      pendingLabel,
      submitLabel,
      title,
    } = handle.props
    let isOverList = from.page === 'list' || from.page === 'customer'
    let tone = isDestructive ? ('danger' as const) : undefined

    let answers =
      pendingLabel === undefined ? (
        <>
          <DialogCancel autofocus={isBodyFocused ? undefined : true} href={backHref}>
            Zpět
          </DialogCancel>
          <Button size="sm" tone={tone} type="submit">
            {submitLabel}
          </Button>
        </>
      ) : (
        <PendingSubmit
          cancel={{ hasFocus: !isBodyFocused, href: backHref, label: 'Zpět' }}
          label={submitLabel}
          pendingLabel={pendingLabel}
          size="sm"
          tone={tone}
        />
      )

    return (
      <Dialog maxWidth="480px">
        <form
          {...(isOverList ? returnMark(backHref) : {})}
          action={hrefFrom(action, from)}
          data-rmx-document={isOverList ? undefined : true}
          data-rmx-reset-scroll={isOverList ? 'false' : undefined}
          method="post"
          mix={formStyle}
          noValidate
        >
          <CsrfField />
          <input name="actKey" type="hidden" value={actKey} />
          <DialogTitle>{title}</DialogTitle>
          <DialogBody>{children}</DialogBody>
          <DialogActions>
            {aside === undefined ? (
              answers
            ) : (
              <>
                <DialogActionsAside>{aside}</DialogActionsAside>
                <DialogActionsPair>{answers}</DialogActionsPair>
              </>
            )}
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
