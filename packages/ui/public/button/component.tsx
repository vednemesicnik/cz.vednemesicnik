import type { Handle, Props } from 'remix/component'

import { type ButtonSize, buttonClass } from '../button-class.ts'

export type ButtonProps = Omit<Props<'button'>, 'class'> & {
  /** `primary` or `danger` for a dialog's action, `outline` in a `Callout`, `ghost` beside a link. */
  emphasis: 'danger' | 'ghost' | 'outline' | 'primary'
  /** The one action that ends a single-column form or page spans the column (fvdpd3ps). */
  isFullWidth?: boolean
  /** Draws the spinner and `pendingLabel` in place of the label, and locks the button. */
  isPending?: boolean
  /** What the button says while it waits, `Ukládá se…`. */
  pendingLabel?: string
  size?: ButtonSize
}

/**
 * The design system's `Button` on a `<button>`, `type="button"` unless the caller says
 * `submit`. Its other attributes reach the element as they are (`name` and `value`, `disabled`,
 * `aria-*`, `data-*`, a `mix` with an island's `on()` and `ref()`).
 *
 * `isPending` is the look of a wait the caller keeps; a form whose answer takes seconds waits
 * through `PendingSubmit`, which draws this button and locks the form with it.
 */
export function Button(handle: Handle<ButtonProps>) {
  return () => {
    let {
      children,
      disabled,
      emphasis,
      isFullWidth,
      isPending = false,
      pendingLabel,
      size,
      type = 'button',
      ...attributes
    } = handle.props

    return (
      <button
        {...attributes}
        disabled={isPending || disabled === true ? true : undefined}
        type={type}
        class={buttonClass({ emphasis, isFullWidth, size })}
      >
        {isPending ? (
          <>
            <span aria-hidden="true" class="vdm-spinner"></span>
            {pendingLabel}
          </>
        ) : (
          children
        )}
      </button>
    )
  }
}
