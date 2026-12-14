import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { type ButtonLook, buttonAttributes, withButtonStyle } from '../button-style.ts'

export type ButtonProps = Omit<Props<'button'>, 'class'> &
  ButtonLook & {
    /**
     * The label stays through the wait and the spinner stands at the button's edge, for a button
     * beside a field, which a longer sentence would narrow. `pendingLabel` is then not drawn.
     */
    isLabelKept?: boolean
    /** Draws the spinner and `pendingLabel` in place of the label, and locks the button. */
    isPending?: boolean
    /** What the button says while it waits, `Ukládá se…`. */
    pendingLabel?: string
  }

/*
 * The design system's spinner (`.vdm-spinner`): a ring in the label's colour with an open
 * quarter, slower under reduced motion, and kept in forced colours, which would close the quarter
 * (otvhtt91).
 */
const spinnerStyle = css({
  '@keyframes vdm-button-spin': { to: { transform: 'rotate(360deg)' } },
  animation: 'vdm-button-spin 900ms linear infinite',
  border: '2px solid currentColor',
  borderRadius: '50%',
  borderTopColor: 'transparent',
  display: 'inline-block',
  flex: 'none',
  height: '0.75em',
  width: '0.75em',
  // Inside the side padding, the border included, so the label neither moves nor is covered.
  '[data-label-kept] > &': {
    boxSizing: 'border-box',
    insetInlineStart: '6px',
    position: 'absolute',
  },
  '[data-label-kept][data-size="sm"] > &': { insetInlineStart: '2px' },
  '@media (prefers-reduced-motion: reduce)': { animationDuration: '2.4s' },
  '@media (forced-colors: active)': { forcedColorAdjust: 'none' },
})

/**
 * The design system's `Button` on a `<button>`, `type="button"` unless the caller says
 * `submit`: a solid primary unless `variant` and `tone` say otherwise. Its other attributes reach
 * the element as they are (`name` and `value`, `disabled`, `aria-*`, `data-*`, a `mix` with an
 * island's `on()` and `ref()`).
 *
 * `isPending` is the look of a wait the caller keeps; a form whose answer takes seconds waits
 * through `PendingSubmit`, which draws this button and locks the form with it.
 */
export function Button(handle: Handle<ButtonProps>) {
  return () => {
    let {
      children,
      disabled,
      isFullWidth,
      isLabelKept = false,
      isPending = false,
      mix,
      pendingLabel,
      size,
      tone,
      type = 'button',
      variant,
      ...attributes
    } = handle.props

    return (
      <button
        {...attributes}
        {...buttonAttributes({ isFullWidth, size, tone, variant })}
        data-label-kept={isPending && isLabelKept ? '' : undefined}
        disabled={isPending || disabled === true ? true : undefined}
        mix={withButtonStyle(mix)}
        type={type}
      >
        {isPending ? (
          <>
            <span aria-hidden="true" data-spinner="" mix={spinnerStyle}></span>
            {isLabelKept ? children : pendingLabel}
          </>
        ) : (
          children
        )}
      </button>
    )
  }
}
