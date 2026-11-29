import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { ToastErrorIcon } from '../toast-error-icon/component.tsx'
import { TOAST_CLOSED_ATTRIBUTE } from '../toast-closed.ts'

export type ToastTone = 'error' | 'neutral'

export type ToastProps = {
  /** `ToastText`, then the action and `ToastClose` where the toast has them. */
  children?: RemixNode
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

/* A closed toast hides as one that left does, keeping its room (`11f`); hidden, it takes no tap
   and is not read. */
const closedStyle = css({ [`&[${TOAST_CLOSED_ATTRIBUTE}]`]: { visibility: 'hidden' } })

const leavingStyle = css({
  animation: 'publikace-toast-leave 300ms ease-in-out 5s forwards',
  '@media (prefers-reduced-motion: reduce)': { animationDuration: '1ms' },
})

/* A keyframes rule is not a style of one element, so it is written as a sheet beside it. It ends
   hidden rather than removed, so a toast that left keeps its room at the page's end until the
   next load and the end does not jump under a finger (`11f`). */
const LEAVE_KEYFRAMES =
  '@keyframes publikace-toast-leave { to { opacity: 0; visibility: hidden; } }'

/**
 * The design system's `Toast`, the one every toast of the app is composed from: the server's
 * after an action (`Toasts`) and the browser's after a page change that failed. An error starts
 * with its alert icon, as the design system draws it. Where it stands is its region's and the
 * page's to decide.
 */
export function Toast(handle: Handle<ToastProps>) {
  return () => {
    let { children, isClosed, isLeaving, tone } = handle.props
    let isGoing = isLeaving === true

    return (
      <>
        {isGoing ? <style>{LEAVE_KEYFRAMES}</style> : null}
        <div
          class={tone === 'error' ? 'vdm-toast vdm-toast--error' : 'vdm-toast'}
          mix={isGoing ? leavingStyle : closedStyle}
          {...(isClosed === true ? { [TOAST_CLOSED_ATTRIBUTE]: '' } : {})}
        >
          {tone === 'error' ? <ToastErrorIcon /> : null}
          {children}
        </div>
      </>
    )
  }
}
