import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

import { CsrfField } from '../csrf-field.tsx'
import { ghostButton, primaryButton, secondaryButton } from '../public/button.ts'
import { focusRing } from '../public/focus.ts'
import type { CounterAct } from '../public/question.ts'

/* Refusal first in the source as well as on screen, so it is also what a keyboard
   reaches first. */
const footerStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
  justifyContent: 'flex-end',
  marginTop: '4px',
})

/* Danger is carried by the content — the red confirm, the tinted tally, the half-sentence
   that says it cannot be undone — and not by the frame. A red edge on the card would be a
   fourth telling, and the only one that changes the shape of the component itself. */
const dangerStyle = css({
  background: 'var(--color-danger-solid)',
  border: '1px solid var(--color-danger-solid)',
  '&:hover:not(:disabled)': {
    background: 'var(--color-accent-2-700)',
    border: '1px solid var(--color-accent-2-700)',
  },
})

/*
 * `Navigace a hlášky → Dialog`, *Třetí akt v kartě*: a word at the left edge of the footer, in the danger
 * ink, and not a third button — three buttons side by side do not show which one is the way out.
 * The type is `01 · Odkaz a akční slovo` with red for the accent, on a `<button>`, so it resets
 * what a button brings; its own block rather than a reset over `actionWord`, because
 * `actionWord`'s hover would outrank the reset.
 *
 * `margin-right: auto` is what pushes the pair to the right; the negative left margin gives back
 * the padding, so the word lines up with the fields above it rather than with its hit area.
 */
const counterActStyle = css({
  background: 'none',
  border: 'none',
  borderRadius: 'var(--radius-sm)',
  color: 'var(--color-danger-ink)',
  cursor: 'pointer',
  font: 'inherit',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  marginLeft: '-8px',
  marginRight: 'auto',
  padding: '4px 8px',
  whiteSpace: 'nowrap',

  '&:hover': { background: 'var(--color-danger-fill)' },

  ...focusRing,
})

export type QuestionFormProps = {
  /**
   * The press this confirmation is, so that making it twice is not two acts.
   *
   * Travels as a hidden field beside the CSRF token, and for the same kind of reason: the store
   * reads it off the submission and the surfaces never have to agree about it. Absent where
   * there is nothing to press.
   */
  actKey?: string
  /** Where refusal goes: the screen the question was asked on. */
  closeHref: string
  /** "Zrušit" where something was being started, "Zpět" where it was only being read. */
  closeLabel?: string
  /**
   * The same question answered the other way, posting the question's own fields to its own address.
   *
   * Drawn only beside a confirm: a question that is dead has nothing left to answer from either
   * side.
   */
  counterAct?: CounterAct
  /**
   * Absent when there is nothing to press.
   *
   * A question that only explains — a refusal with no second-best action behind it — still
   * belongs here: it is a decision the user tried to make, answered where they made it.
   * Offering them some other button just to fill the slot is how a refusal turns into a
   * thing somebody clicks through.
   */
  confirmLabel?: string
  /** Irreversible. Turns the confirm red. */
  danger?: boolean
  /** Extra fields to submit with the confirmation — a date, a reason. */
  fields?: RemixNode
  /** The screen the question was asked on, for the act to come back to. */
  from?: string
  /** Where the confirmation posts. Absent together with `confirmLabel`. */
  post?: string
}

/** The way out and the confirmation — the pair every question ends with. */
export function QuestionForm(handle: Handle<QuestionFormProps>) {
  return () => {
    let {
      actKey,
      closeHref,
      closeLabel = 'Zpět',
      confirmLabel,
      counterAct,
      danger = false,
      fields,
      from,
      post,
    } = handle.props

    /* Spelled out at both sizes rather than shared through a helper: a parameter typed as
       either button style is a union of two mixin tuples, and the checker stops being able to
       relate `MixInput` across the program when one exists. */
    if (confirmLabel === undefined || post === undefined) {
      return (
        <div mix={footerStyle}>
          <a href={closeHref} mix={secondaryButton}>
            {closeLabel}
          </a>
        </div>
      )
    }

    return (
      <form action={post} method="post">
        <CsrfField />
        {from === undefined ? null : <input name="from" type="hidden" value={from} />}
        {actKey === undefined ? null : <input name="actKey" type="hidden" value={actKey} />}
        {fields}
        <div mix={footerStyle}>
          {/* `formaction` and `formnovalidate` on the button, so the word sends the same form —
              key and all — somewhere else, and does not stop at a date it is about to discard. */}
          {counterAct === undefined ? null : (
            <button formaction={counterAct.post} formnovalidate mix={counterActStyle} type="submit">
              {counterAct.label}
            </button>
          )}
          <a href={closeHref} mix={ghostButton}>
            {closeLabel}
          </a>
          <button mix={danger ? [...primaryButton, dangerStyle] : primaryButton} type="submit">
            {confirmLabel}
          </button>
        </div>
      </form>
    )
  }
}
