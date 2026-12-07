import { css } from 'remix/component'

import { NO_ANSWER_ATTRIBUTE } from './page-change-failures.ts'

/* The design system's `.vdm-field__hint`: the line under a field or a group's legend. */
export const fieldHintStyle = css({
  color: 'var(--text-tertiary)',
  fontSize: 'var(--font-size-sm)',
})

/*
 * The design system's error line (`.vdm-field__hint--error`, `.vdm-field__error`): the hint's
 * size in the error's ink. It steps aside while the page says a send got no answer, as every
 * message of the server's last answer does (`replacedByNoAnswerStyle`).
 */
export const fieldErrorStyle = css({
  color: 'var(--error-text)',
  fontSize: 'var(--font-size-sm)',
  [`:root:has([${NO_ANSWER_ATTRIBUTE}]) &`]: { display: 'none' },
})
