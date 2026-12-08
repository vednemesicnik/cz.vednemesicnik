import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { IconCircleAlert } from '../icon-circle-alert/component.tsx'
import { NO_ANSWER_ATTRIBUTE } from '../page-change-failures.ts'

export type FieldErrorProps = Omit<Props<'span'>, 'class'> & {
  /** The line steps aside while the page says a send got no answer. */
  isReplacedByNoAnswer?: boolean
}

/*
 * The design system's `ErrorMessage` (`.vdm-field__error`): the icon and the sentence in the
 * error's ink, at the hint's size. One marked as the server's last answer steps aside while the
 * page says a send got no answer, as every such message does.
 */
const errorStyle = css({
  alignItems: 'flex-start',
  color: 'var(--error-text)',
  display: 'flex',
  fontSize: 'var(--font-size-sm)',
  gap: '4px',
  [`:root:has([${NO_ANSWER_ATTRIBUTE}]) &[data-replaced-by-no-answer]`]: { display: 'none' },
})

/* `.vdm-field__erricon`: on the sentence's first line when it wraps. */
const iconStyle = css({ flex: 'none', marginTop: '2px' })

/**
 * Why a field or a group was refused, with the icon that tells it from the hint by more than
 * colour. `Field` and `FieldGroupLegend` draw it; its attributes reach the `<span>`.
 */
export function FieldError(handle: Handle<FieldErrorProps>) {
  return () => {
    let { children, isReplacedByNoAnswer, mix, ...attributes } = handle.props
    return (
      <span
        data-field-error=""
        data-replaced-by-no-answer={isReplacedByNoAnswer === true ? '' : undefined}
        {...attributes}
        mix={[errorStyle, mix]}
      >
        <IconCircleAlert mix={iconStyle} size={14} />
        <span>{children}</span>
      </span>
    )
  }
}
