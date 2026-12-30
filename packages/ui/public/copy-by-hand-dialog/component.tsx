import type { Handle } from 'remix/component'
import { css, on, ref } from 'remix/component'

import { Button } from '../button/component.tsx'
import { failedSentence, refusedStatus, selectText } from '../copying.ts'
import { DialogActions } from '../dialog-actions/component.tsx'
import { DIALOG_BODY_LOOK, DIALOG_LOOK, DIALOG_TITLE_LOOK } from '../dialog-look.ts'
import { DialogText } from '../dialog-text/component.tsx'

export type CopyByHandDialogProps = {
  /** Called once it has closed, by its button or by Esc. */
  onClose: () => void
  /** The words of the control that could not copy. */
  title: string
  value: string
}

/* The width of the design system's `Dialog`, 16 px from the window's side edges and 24 px above and
   below. It is written inside whatever opened it, so it takes back the text of a heading's or a
   table's row. */
const dialogStyle = css({
  ...DIALOG_LOOK,
  cursor: 'auto',
  fontWeight: 'var(--font-weight-regular)',
  letterSpacing: 'normal',
  margin: 'auto',
  maxHeight: 'calc(100dvh - 48px)',
  maxWidth: '460px',
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  textAlign: 'start',
  userSelect: 'auto',
  whiteSpace: 'normal',
  width: 'calc(100% - 32px)',
  '&[open]': { display: 'flex' },
  '&::backdrop': { backgroundColor: 'var(--overlay)' },
})

const titleStyle = css(DIALOG_TITLE_LOOK)
const bodyStyle = css(DIALOG_BODY_LOOK)

/* The design system's `.vdm-dialog__copy`. */
const valueStyle = css({
  backgroundColor: 'var(--bg-secondary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--text-primary)',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  fontSize: '13px',
  lineHeight: 1.5,
  margin: 0,
  padding: '12px 16px',
  userSelect: 'text',
})

/**
 * What an island opens when the clipboard refused a value it does not show, as an item of an
 * `ActionMenu` does: the sentence on how to copy by hand and the whole value, selected. A native
 * modal `<dialog>`, since only a script gets here: it stands over whatever clips the island, and
 * closes by Esc. Drawn by an island alone, which takes it out in `onClose`.
 */
export function CopyByHandDialog(handle: Handle<CopyByHandDialogProps>) {
  let titleId = `copy-by-hand-${handle.id}`

  return () => {
    let { onClose, title, value } = handle.props
    return (
      <dialog
        aria-labelledby={titleId}
        data-copy-by-hand=""
        mix={[
          dialogStyle,
          ref((node) => {
            let dialog = node as HTMLDialogElement
            dialog.showModal()
            /* After the focus has moved to the button, which would drop the selection. */
            let shown = dialog.querySelector<HTMLElement>('[data-copy-by-hand-value]')
            if (shown !== null) selectText(shown)
          }),
          on('close', () => onClose()),
        ]}
      >
        <h2 id={titleId} mix={titleStyle}>
          {title}
        </h2>
        <div mix={bodyStyle}>
          <DialogText>{failedSentence(refusedStatus())}</DialogText>
          <p data-copy-by-hand-value="" mix={valueStyle}>
            {value}
          </p>
        </div>
        <DialogActions>
          <Button
            autofocus
            mix={on('click', (event) => event.currentTarget.closest('dialog')?.close())}
            size="sm"
            variant="ghost"
          >
            Zavřít
          </Button>
        </DialogActions>
      </dialog>
    )
  }
}
