import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { COPIED_LABEL } from '../copying.ts'
import { IconCheck } from '../icon-check/component.tsx'
import { IconCopy } from '../icon-copy/component.tsx'

export type CopyButtonFaceProps = {
  isCopied: boolean
  label: string
}

/* `.vdm-copybutton__content`. */
const contentStyle = css({
  alignItems: 'center',
  display: 'inline-flex',
  gap: '8px',
  whiteSpace: 'nowrap',
})

/* `.vdm-copybutton__cell`: two states in one cell, the copy and the check icon, the label and
   _Zkopírováno_; the cell is as wide as the longer. */
const cellStyle = css({ display: 'inline-grid', justifyItems: 'center' })

/* One state of a cell; `data-off` hides it (`.vdm-copybutton__off`). */
const stateStyle = css({
  gridArea: '1 / 1',
  '&[data-off]': { opacity: 0 },
})

const iconStyle = css({
  gridArea: '1 / 1',
  '&[data-off]': { opacity: 0 },
})

/**
 * What a button that copies shows, for the eye only: its label, and after a copy a check and
 * _Zkopírováno_, both states in one cell each, so the width never changes. The button names itself
 * for a screen reader.
 */
export function CopyButtonFace(handle: Handle<CopyButtonFaceProps>) {
  return () => {
    let { isCopied, label } = handle.props
    return (
      <span aria-hidden="true" mix={contentStyle}>
        <span mix={cellStyle}>
          <IconCopy data-off={isCopied ? '' : undefined} mix={iconStyle} />
          <IconCheck data-off={isCopied ? undefined : ''} mix={iconStyle} />
        </span>
        <span mix={cellStyle}>
          <span data-off={isCopied ? '' : undefined} mix={stateStyle}>
            {label}
          </span>
          <span data-off={isCopied ? undefined : ''} mix={stateStyle}>
            {COPIED_LABEL}
          </span>
        </span>
      </span>
    )
  }
}
