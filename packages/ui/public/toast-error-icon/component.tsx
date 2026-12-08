import { css } from 'remix/component'

/* A box one line high, so the icon stays on the message's first line (mndtjoni). */
const iconStyle = css({ color: 'var(--toast-error)', flex: 'none', height: '1lh', width: '16px' })

/** The alert icon an error `Toast` starts with, as the design system draws it. */
export function ToastErrorIcon() {
  return () => (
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
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </svg>
  )
}
