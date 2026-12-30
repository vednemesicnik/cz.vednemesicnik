import type { Handle } from 'remix/component'

import { CsrfField } from '../csrf-field.tsx'
import type { InvoiceAction } from '../invoice-actions.ts'
import {
  ISSUE_LANDING_FIELD,
  ISSUE_VARIANTS_LABEL,
  issueVariantRows,
  REMEMBER_ROW,
} from '../invoice-actions.ts'
import { primaryButton } from '../public/button.ts'
import { SplitAction } from '../public/split-action-island.tsx'
import { questionHref } from '../question-return.ts'

/**
 * The one action the state is asking for, drawn as the screen's primary button.
 *
 * Two surfaces render it the same way — the detail's header and the preview's bar — and
 * `7d` is explicit that this is not a coincidence: *"tatáž tabulka platí i pro lištu
 * náhledu … takže se hlavička a lišta nemají jak rozejít."* A second copy of these nine
 * lines is how they would.
 *
 * Whether it is a link, a form or a split button is the action's own business, not the
 * screen's: an ellipsis in the label means a question follows, and `invoice-actions.ts`
 * expresses that as a link to the act's own address carrying `asksFirst`; `variants` means the
 * act has one-off exceptions and is drawn with a `▾`. Anything that changes state without asking first is a `post` instead.
 * Neither surface had to change when the koncept's act gained its arrow, which is the whole
 * return on this file existing.
 *
 * The row's own primary is deliberately not this: it takes `short` and a tighter button, and
 * folding the two together would make the caller pass in both a style and a label choice —
 * see `PrimaryAction` in `row-actions.tsx`.
 */
export function PrimaryActionButton(
  handle: Handle<{
    action: InvoiceAction
    /**
     * Whether the surface drawing this button is where its acts land again — the doklad, and
     * not the náhled, which every act leaves. It is half the answer: an act carrying
     * `isDeparture` navigates away even from the doklad and keeps its own entry, which today
     * is exactly the one act drawn here as a form. The argument for the attribute the two
     * halves turn on is on `DropdownActionsProps.keepsEntry`.
     */
    keepsEntry?: boolean
    remember?: boolean
  }>,
) {
  return () => {
    let { action, keepsEntry = false, remember = false } = handle.props
    let landsHere = keepsEntry && action.isDeparture !== true
    /* `as const` because the attribute takes a union of two words, and a `let` widens to
       `string`. Both forms below read it, so it is worked out once rather than twice. */
    let history = landsHere ? ('replace' as const) : undefined
    /* The screen repaints around the reader, so it keeps their place — see `keepsEntry`. */
    let resetScroll = landsHere ? ('false' as const) : undefined

    if (action.href !== undefined) {
      return (
        <a
          href={action.asksFirst === true ? questionHref(action.href) : action.href}
          mix={primaryButton}
        >
          {action.label}
        </a>
      )
    }

    /* One form around the act, its panel and the token. `Řádek tabulky → Rozdělené tlačítko` draws
       it wherever the act is a button, which on these two surfaces it is; the panel's radios are
       fields of this same form, so the chosen variant travels with the press. */
    if (action.variants !== undefined) {
      return (
        <form
          action={action.post}
          method="post"
          data-rmx-history={history}
          data-rmx-reset-scroll={resetScroll}
        >
          <CsrfField />
          <SplitAction
            field={ISSUE_LANDING_FIELD}
            menuLabel={ISSUE_VARIANTS_LABEL}
            remember={remember ? REMEMBER_ROW : undefined}
            variants={issueVariantRows(action.value ?? '')}
          />
        </form>
      )
    }

    return (
      <form
        action={action.post}
        method="post"
        data-rmx-history={history}
        data-rmx-reset-scroll={resetScroll}
      >
        <CsrfField />
        <button mix={primaryButton} type="submit">
          {action.label}
        </button>
      </form>
    )
  }
}
