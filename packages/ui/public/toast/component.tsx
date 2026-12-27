import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { ToastErrorIcon } from '../toast-error-icon/component.tsx'
import {
  TOAST_ACTION_ATTRIBUTE,
  TOAST_ATTRIBUTE,
  TOAST_CLOSE_ATTRIBUTE,
  TOAST_CLOSED_ATTRIBUTE,
} from '../toast-attributes.ts'

export type ToastTone = 'error' | 'neutral'

export type ToastProps = {
  /** `ToastText`, then the action and `ToastClose` where the toast has them. */
  children?: RemixNode
  /**
   * Tells this report from the one before it. The runtime draws the next page into the same
   * document and would keep the earlier toast's element, already faded out, for the new report.
   */
  id?: string
  /**
   * Drawn closed: the person closed it before the page reloaded itself (`11g`), so it keeps its
   * room and stays out of sight.
   */
  isClosed?: boolean
  /**
   * A confirmation with no action leaves by itself after five seconds (`11f`); one with an action
   * or a close button stays until the next load, so that a keyboard reaches it (`11g`).
   */
  isLeaving?: boolean
  tone: ToastTone
}

/*
 * The design system's `.vdm-toast` (mndtjoni): the icon on the message's first line, the action
 * and the close button centred at the end. The stack lets taps through; a toast with an action or
 * a close button takes every tap on its surface (vl3galcr). `hidden` is restated, since
 * the toast's own `display` beats the browser's rule for it. A toast that left or was closed is
 * hidden and keeps its room (`11f`); hidden, it takes no tap and is not read.
 */
const toastStyle = css({
  alignItems: 'flex-start',
  backgroundColor: 'var(--surface-inverse)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-lg)',
  boxSizing: 'border-box',
  color: 'var(--text-inverse)',
  display: 'inline-flex',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  gap: '12px',
  lineHeight: 1.4,
  maxWidth: '440px',
  overflowWrap: 'anywhere',
  padding: '12px 16px',

  [`&:has([${TOAST_ACTION_ATTRIBUTE}], [${TOAST_CLOSE_ATTRIBUTE}])`]: { pointerEvents: 'auto' },
  '&[hidden]': { display: 'none' },
  [`&[${TOAST_CLOSED_ATTRIBUTE}]:not([data-leaving])`]: { visibility: 'hidden' },
  '&[data-leaving]': { animation: 'toast-leave 300ms ease-in-out 5s forwards' },
  '@media (prefers-reduced-motion: reduce)': { '&[data-leaving]': { animationDuration: '1ms' } },
})

/* A keyframes rule is not a style of one element, so it is written as a sheet beside it. It ends
   hidden rather than removed, so a toast that left keeps its room at the page's end until the
   next load and the end does not jump under a finger (`11f`). */
const LEAVE_KEYFRAMES = '@keyframes toast-leave { to { opacity: 0; visibility: hidden; } }'

/**
 * The design system's `Toast`, the one every toast of the app is composed from: the server's
 * after an action (`Toasts`) and the browser's after a page change that failed. An error starts
 * with its alert icon, as the design system draws it. Where it stands is its stack's and the
 * page's to decide.
 */
export function Toast(handle: Handle<ToastProps>) {
  return () => {
    let { children, id, isClosed, isLeaving, tone } = handle.props
    let isGoing = isLeaving === true

    return (
      <>
        {isGoing ? <style>{LEAVE_KEYFRAMES}</style> : null}
        <div
          data-leaving={isGoing ? '' : undefined}
          data-rmx-key={id}
          data-tone={tone}
          mix={toastStyle}
          {...{ [TOAST_ATTRIBUTE]: '' }}
          {...(isClosed === true ? { [TOAST_CLOSED_ATTRIBUTE]: '' } : {})}
        >
          {tone === 'error' ? <ToastErrorIcon /> : null}
          {children}
        </div>
      </>
    )
  }
}
