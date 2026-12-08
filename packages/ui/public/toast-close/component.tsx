import type { Handle } from 'remix/component'
import { clientEntry, css, on } from 'remix/component'

import { tied } from '../typography.ts'
import {
  TOAST_ACTION_ATTRIBUTE,
  TOAST_ATTRIBUTE,
  TOAST_CLOSE_ATTRIBUTE,
  TOAST_CLOSED_ATTRIBUTE,
} from '../toast-attributes.ts'
import { otherToastClose } from '../toast-stack.ts'
import { previousTabbable } from './previous-tabbable.ts'

/** The button's accessible name, through the copywriter (`f2t9zlyw`); it shows only the ✕. */
const CLOSE_TOAST_LABEL = tied`Zavřít hlášku`

/*
 * The design system's `.vdm-toast__close` (vl3galcr): a 16 px ✕ at the very end, centred on the
 * toast's height, in the message's colour. Its tap area is 44 × 44 px, out to the toast's end edge
 * and 12 px toward what stands before it; beside an action the gap is 16 px. The keyboard ring is
 * the one built for the toast's surface (1pvb5o8r).
 */
const closeStyle = css({
  alignSelf: 'center',
  backgroundColor: 'transparent',
  border: 0,
  color: 'inherit',
  cursor: 'pointer',
  display: 'inline-flex',
  flex: 'none',
  marginLeft: 'auto',
  padding: 0,
  position: 'relative',

  '&::after': {
    content: '""',
    insetBlock: 'min(0px, calc((100% - 44px) / 2))',
    insetInline: '-12px -16px',
    position: 'absolute',
  },
  [`[${TOAST_ATTRIBUTE}]:has([${TOAST_ACTION_ATTRIBUTE}]) &`]: { marginLeft: '4px' },
  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow-inverse)',
    outline: 'none',
  },
})

const iconStyle = css({ display: 'block', height: '16px', width: '16px' })

/**
 * The close button at the end of a toast that stays until the next load (`11g`): the toast hides
 * at once, with no request, and keeps its room until the next load (`11f`).
 *
 * Focus on the button moves first, with no scroll, so it never stays on something hidden: to the
 * close button of the other toast while two stand (`32e`), which still waits for the person and
 * may carry _Vrátit_, else to what Tab reached just before the toast (`11g`). It keeps its ring
 * after Enter or Space, a `click` with no pointer behind it (`detail` 0), and draws none after a
 * mouse or a finger. Focus that was elsewhere stays there: Safari does not focus a button when it
 * is clicked.
 *
 * The page draws the toast closed again on a reload of its own (`TOAST_CLOSED_COOKIE`), and a
 * toast of the next load comes without the attribute, so the reconcile takes it off.
 */
export const ToastClose = clientEntry(import.meta.url, function ToastClose(_handle: Handle) {
  function close(button: HTMLButtonElement, isKeyboard: boolean): void {
    let toast = button.closest(`[${TOAST_ATTRIBUTE}]`)
    if (toast === null) return
    if (toast.contains(document.activeElement)) {
      let next = otherToastClose(toast) ?? previousTabbable(toast)
      next?.focus({ focusVisible: isKeyboard, preventScroll: true })
    }
    toast.setAttribute(TOAST_CLOSED_ATTRIBUTE, '')
  }

  return () => (
    <button
      aria-label={CLOSE_TOAST_LABEL}
      mix={[
        closeStyle,
        on('click', (event) => close(event.currentTarget as HTMLButtonElement, event.detail === 0)),
      ]}
      type="button"
      {...{ [TOAST_CLOSE_ATTRIBUTE]: '' }}
    >
      <svg
        aria-hidden="true"
        fill="none"
        focusable="false"
        height="16"
        mix={iconStyle}
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2"
        viewBox="0 0 24 24"
        width="16"
      >
        <path d="M18 6 6 18" />
        <path d="m6 6 12 12" />
      </svg>
    </button>
  )
})
