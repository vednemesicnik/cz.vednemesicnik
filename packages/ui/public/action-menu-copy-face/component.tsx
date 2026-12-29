import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { COPIED_LABEL } from '../copying.ts'
import { IconCheck } from '../icon-check/component.tsx'

export type ActionMenuCopyFaceProps = {
  isCopied: boolean
  label: string
}

/* The design system's `.vdm-menu__copy`: both states in one cell, so neither the item nor the menu
   changes its width. */
const faceStyle = css({ display: 'grid', justifyItems: 'start' })

const labelStyle = css({ gridArea: '1 / 1', '&[data-off]': { opacity: 0 } })

/* `.vdm-menu__copied`. */
const copiedStyle = css({
  alignItems: 'center',
  display: 'inline-flex',
  gap: '8px',
  gridArea: '1 / 1',
  '&[data-off]': { opacity: 0 },
})

/**
 * What an item of an `ActionMenu` that copies shows: its words, and after a copy a check and
 * _Zkopírováno_ in their place. The words stay the item's name for a screen reader, which hears of
 * the copy from the menu's own status.
 */
export function ActionMenuCopyFace(handle: Handle<ActionMenuCopyFaceProps>) {
  return () => {
    let { isCopied, label } = handle.props
    return (
      <span mix={faceStyle}>
        <span data-off={isCopied ? '' : undefined} mix={labelStyle}>
          {label}
        </span>
        <span aria-hidden="true" data-off={isCopied ? undefined : ''} mix={copiedStyle}>
          <IconCheck />
          {COPIED_LABEL}
        </span>
      </span>
    )
  }
}
