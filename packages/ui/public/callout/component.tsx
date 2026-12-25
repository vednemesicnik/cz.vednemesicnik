import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { IconCircleAlert } from '../icon-circle-alert/component.tsx'
import { IconCircleCheck } from '../icon-circle-check/component.tsx'
import { IconTriangleAlert } from '../icon-triangle-alert/component.tsx'

export type CalloutProps = {
  children?: RemixNode
  /**
   * `info` has no icon; `warning` carries the triangle, `error` the circle-alert and `success`
   * the circle-check icon, as the design system draws them. Warning is what waits for you, error
   * what went wrong, success what came out right without you (`13e`).
   */
  tone: 'error' | 'info' | 'success' | 'warning'
}

/*
 * The design system's `.vdm-callout` (rmridl1f): a tinted fill and a 1 px border in the tone, no
 * leading bar and no shadow. A word with no space to break at breaks anywhere instead of running
 * out of the frame, in every part, so the rule sits on the root (pnmcwbca). A tone with an icon
 * lays the icon and the body out in a row, and gives the icon its ink. Where a page focuses the
 * wrapper around a message, the ring is drawn here, on the callout's own shape (`34b`);
 * `public/styles.css` keeps the wrapper itself without an outline.
 */
const calloutStyle = css({
  '--vdm-callout-icon': 'currentColor',
  backgroundColor: 'var(--callout-info-bg)',
  border: '1px solid var(--callout-info-border)',
  borderRadius: 'var(--radius-lg)',
  color: 'var(--text-secondary)',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-md)',
  lineHeight: 'var(--line-height-md)',
  overflowWrap: 'anywhere',
  padding: '12px 16px',

  '&[data-tone="success"]': {
    backgroundColor: 'var(--callout-success-bg)',
    borderColor: 'var(--callout-success-border)',
  },
  '&[data-tone="warning"]': {
    '--vdm-callout-icon': 'var(--callout-warning-icon)',
    backgroundColor: 'var(--callout-warning-bg)',
    borderColor: 'var(--callout-warning-border)',
  },
  '&[data-tone="error"]': {
    '--vdm-callout-icon': 'var(--callout-error-icon)',
    backgroundColor: 'var(--callout-error-bg)',
    borderColor: 'var(--callout-error-border)',
  },
  '&:not([data-tone="info"])': { alignItems: 'flex-start', display: 'flex', gap: '8px' },
  '&:focus-visible, [tabindex="-1"]:focus-visible > &:only-child': {
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
})

/* 16 px, centred on the first line in a box one line high. */
const iconStyle = css({
  color: 'var(--vdm-callout-icon)',
  flex: 'none',
  height: '1lh',
  width: '16px',
})

const TONE_ICON = {
  error: IconCircleAlert,
  success: IconCircleCheck,
  warning: IconTriangleAlert,
}

const bodyStyle = css({ flex: 1, minWidth: 0 })

/**
 * The design system's `Callout`: a tinted note inside the page. A `div` where the design system
 * writes `aside`: a note inside `main` is not a landmark of its own. Its parts go into the
 * children: `CalloutTitle`, the sentences, `CalloutList` (under a `CalloutGroup` for each place),
 * and the row of actions, `CalloutActions` or `CalloutActionsForm` when the row is a form.
 */
export function Callout(handle: Handle<CalloutProps>) {
  return () => {
    let { children, tone } = handle.props

    if (tone === 'info') {
      return (
        <div data-callout="" data-tone={tone} mix={calloutStyle}>
          {children}
        </div>
      )
    }

    let ToneIcon = TONE_ICON[tone]
    return (
      <div data-callout="" data-tone={tone} mix={calloutStyle}>
        <ToneIcon mix={iconStyle} />
        <div mix={bodyStyle}>{children}</div>
      </div>
    )
  }
}
