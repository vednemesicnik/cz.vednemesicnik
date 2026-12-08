import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { DialogDismiss } from '../dialog-dismiss/component.tsx'

export type DialogProps = {
  children?: RemixNode
  /**
   * The width the screen's drawing gives it on a computer (`02d` 460, `12z` 480); a phone
   * narrows it.
   */
  maxWidth: string
}

export type DialogContext = { titleId: string }

/* The design system's `.vdm-dialog-backdrop`: a dialog taller than the window scrolls on the
   backdrop, a shorter one stays centred, and the page under it does not move (ta8xzaqr); 16 px
   from the window's side edges and 24 px above and below, at every width (heanoud2). */
const backdropStyle = css({
  backgroundColor: 'var(--overlay)',
  display: 'grid',
  inset: 0,
  justifyItems: 'center',
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  padding: '24px 16px',
  position: 'fixed',
  zIndex: 'var(--z-modal)',
})

/* The design system's `.vdm-dialog`; a long word breaks anywhere, as in Callout (pnmcwbca). */
const dialogStyle = css({
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-xl)',
  boxShadow: 'var(--shadow-xl)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '16px',
  overflowWrap: 'anywhere',
  padding: '24px',
  width: '100%',
  '[data-dialog-backdrop] > &': { marginBlock: 'auto' },
})

/**
 * The design system's `Dialog`, drawn over the page at its own address: the page under it is
 * made inert by `Layout`, so it works with no script to open it as a modal. Not a native
 * `<dialog>`: only `showModal()`, a script, makes one modal, and one drawn `open` by the server is
 * not. `DialogTitle` names it. Its box carries `data-dialog`, which a part inside finds it by.
 *
 * Its way out is a `DialogCancel`, or the `cancel` of a `PendingSubmit`: _Zrušit_ and the
 * browser's Back close it with no script, and Esc presses that link once `DialogDismiss` runs. A
 * click on the backdrop does nothing: every dialog of the apps confirms or holds fields, and
 * closing it would throw away what was filled in. The design system's `Dialog` closes on the
 * backdrop only a dialog that is read only.
 */
export function Dialog(handle: Handle<DialogProps, DialogContext>) {
  let titleId = `dialog-title-${handle.id}`
  handle.context.set({ titleId })

  return () => (
    <div data-dialog-backdrop="" mix={backdropStyle}>
      <DialogDismiss />
      <div
        aria-labelledby={titleId}
        aria-modal="true"
        data-dialog=""
        mix={dialogStyle}
        role="dialog"
        style={{ maxWidth: handle.props.maxWidth }}
      >
        {handle.props.children}
      </div>
    </div>
  )
}
