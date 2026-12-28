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

/*
 * Where the island says that a press got no answer — `9g`, *Potvrzení bez odpovědi*: the sentence
 * stands at the card's left edge, directly above the footer, and the confirm stays beside it.
 *
 * A sentence and not a banner: the box carries a state that lasts and belongs to the whole
 * surface, while this is one press that got no reply — the shape the fourth state of *Chybový
 * stav pole* already uses for a control that could not save. Amber rather than red, which is the
 * rule the same note draws from it: a message about the connection is amber, a refusal is red.
 *
 * The wrapper carries the role and the line inside it appears, the way `screen-banner` does it: a
 * live region that arrives together with its text is announced unreliably, so the region is here
 * from the moment the card opens and the island only writes into it. Empty it has no height, and
 * `[hidden]` keeps the margin out of the way with it.
 *
 * The question's page draws it too and nobody ever fills it — without a script there is no press
 * to lose an answer, because the form navigates. That is the same division `10a` makes of the
 * whole card, and an empty slot there costs a line of markup and no height.
 */
const messageStyle = css({
  color: 'var(--color-warn-ink)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  margin: '14px 0 0',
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
 * what a button brings; its own block rather than a reset over `actionWord`, because each `css()`
 * is a cascade layer and a later one would take the hover with it.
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
  /**
   * Where refusal goes: the screen the question was asked over.
   *
   * Absent on the card, where refusal goes nowhere — the island closes it and the screen
   * underneath was never left. There the way out is a button, which is what it has become.
   */
  closeHref?: string
  /** "Zrušit" where something was being started, "Zpět" where it was only being read. */
  closeLabel?: string
  /**
   * The same question answered the other way, posting the card's own fields to its own address.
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
  /** Where the confirmation posts. Absent together with `confirmLabel`. */
  post?: string
}

/**
 * The way out and the confirmation — the pair every question ends with, drawn once.
 *
 * A question is asked on two surfaces: as a card over the screen somebody is standing on, and,
 * where no script runs, as the act's own page. `10a` (90 Adresy a routování) refuses a second
 * drawing for the second surface — *„Dvě podoby jedné otázky by měly dva titulky, dvě sady polí
 * a rozešly by se"* — so the fields and the two buttons are this component and both surfaces
 * render it.
 *
 * ## Why the confirmation carries `data-decision`
 *
 * On the page it is a marker and nothing more: the form posts to its own address, and the
 * runtime already **replaces** the entry for a non-GET submission to the current URL — which is
 * exactly what `10a` asks of the question as a page, *„odpověď adresu otázky nahradí"*.
 *
 * On the card the island takes the submission over, because where the answer goes depends on
 * what the server said and no attribute can be told that in advance.
 *
 * ## Why the way out carries `data-close`
 *
 * Because on the card it closes rather than leads: the question has no history entry to walk
 * back out of (`10a`, *„karta nepřidává nic, protože není adresa"*), so the marker is what
 * `public/question-dialog.tsx` listens for. On the page the same marker sits on an ordinary
 * link, which is what it looks like when there really is a screen to go back to.
 *
 * **On the card it is what the island closes on.** Escape reaches the same place by the
 * `<dialog>`'s own `close` event, so the two ways out are one behaviour rather than two
 * implementations of it — `Navigace a hlášky → Dialog`, *„jedno chování, jeden kus kódu"*.
 */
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
      post,
    } = handle.props

    /* Spelled out at both sizes rather than shared through a helper: a parameter typed as
       either button style is a union of two mixin tuples, and the checker stops being able to
       relate `MixInput` across the program when one exists. */
    if (confirmLabel === undefined || post === undefined) {
      return (
        <div mix={footerStyle}>
          {closeHref === undefined ? (
            <button data-close mix={secondaryButton} type="button">
              {closeLabel}
            </button>
          ) : (
            <a data-close href={closeHref} mix={secondaryButton}>
              {closeLabel}
            </a>
          )}
        </div>
      )
    }

    return (
      <form action={post} data-decision method="post">
        <CsrfField />
        {actKey === undefined ? null : <input name="actKey" type="hidden" value={actKey} />}
        {fields}
        {/* Only under the confirm: a card whose question is dead has no press that can go
            unanswered, and its footer branch above draws no slot. */}
        <div role="alert">
          <p data-card-message hidden mix={messageStyle} />
        </div>
        <div mix={footerStyle}>
          {/* `formaction` and `formnovalidate` on the button, so the word sends the same form —
              key and all — somewhere else, and does not stop at a date it is about to discard.
              The card's island reads the submitter for the same reason. */}
          {counterAct === undefined ? null : (
            <button formaction={counterAct.post} formnovalidate mix={counterActStyle} type="submit">
              {counterAct.label}
            </button>
          )}
          {closeHref === undefined ? (
            <button data-close mix={ghostButton} type="button">
              {closeLabel}
            </button>
          ) : (
            <a data-close href={closeHref} mix={ghostButton}>
              {closeLabel}
            </a>
          )}
          <button mix={danger ? [...primaryButton, dangerStyle] : primaryButton} type="submit">
            {confirmLabel}
          </button>
        </div>
      </form>
    )
  }
}
