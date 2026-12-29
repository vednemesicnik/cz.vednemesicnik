import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { CsrfField } from '../csrf-field.tsx'
import type { PreferenceOption } from '../public/preference-island.tsx'
import { PreferenceIsland } from '../public/preference-island.tsx'

/**
 * One named preference: a label, a segment, and a form around both.
 *
 * ## Why buttons, and not the app's two existing segments
 *
 * `Segmented` is anchors and `Choice` is radios, and neither is a control that submits
 * when you pick it. `invoice-list.tsx` already wrote down why: "a `<select>` does not
 * submit on change and a radio does not submit at all, which is also why the filter above
 * is links rather than the design's radio group." Links would work here too, but a GET
 * that changes a preference is a side effect a prefetcher can trip; a submit button is
 * one click, no script, and a POST.
 *
 * So it borrows `Segmented`'s drawing — the design draws one segment for all of them — and
 * none of its markup. `aria-pressed` rather than `aria-current`: these are buttons that set
 * a state, not links to a place.
 *
 * ## The buttons are hydrated, the form is not
 *
 * `PreferenceIsland` is the same buttons with a click handler on them, so a choice repaints
 * instead of navigating — see the island for why that was worth a script. The `<form>`, its
 * token and the key it posts stay here on the server, which is what gives the island a POST
 * to send and what keeps the whole thing working when the script never arrives.
 */

const rowStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
})

/*
 * Body text, not muted: where these rows appear they are most of the screen, and `9i` draws
 * them at the page's own weight.
 *
 * The same step as a field's label and as the person's name above it on the account. `9i`
 * draws that name at 13px and this at 13.5 — half a pixel apart is not two rungs of a 1.125
 * ladder, and only `Tokeny` is written in the scale at all, so the drawn number is a
 * stand-in for a step rather than a step of its own.
 */
const labelStyle = css({
  color: 'var(--color-text)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

export type PreferenceSwitchProps = {
  /** The address that stores it: a person's choices and the association's have one each. */
  action: string
  /** Whatever the server last stored; one of `options`. */
  current: string
  /**
   * Where the value holds, for the sentence a refused save leaves behind — *na dokladu*.
   *
   * The other half of `subject`, and exactly one of the two belongs on a switch: a label
   * that is a noun lends it to the sentence, a label that is the start of one has none to
   * lend and the sentence turns impersonal instead. See `couldNotSave`.
   */
  holds?: string
  /** What stands to the left of the segment. */
  label: string
  options: PreferenceOption[]
  /** The key `action` knows it by. */
  preference: string
  /**
   * The name the chosen word stands in front of, where the switch shows what it will print.
   *
   * Under the segment and in the sheet's own composition, because this is the one choice
   * whose result no screen otherwise carries: the strip is printed on no draft, so without
   * the specimen a person first reads their own grammar on a document already sent.
   */
  previewName?: string
  /** The label in the accusative, for the sentence a refused save leaves behind. */
  subject?: string
}

export function PreferenceSwitch(handle: Handle<PreferenceSwitchProps>) {
  return () => {
    let { action, current, holds, label, options, preference, previewName, subject } = handle.props

    return (
      <form action={action} method="post" mix={rowStyle}>
        <CsrfField />
        {/* Read by the action and left alone by the island, which only ever sets `value`. */}
        <input name="preference" type="hidden" value={preference} />
        <span mix={labelStyle}>{label}</span>
        <PreferenceIsland
          current={current}
          holds={holds}
          options={options}
          preference={preference}
          previewName={previewName}
          subject={subject}
        />
      </form>
    )
  }
}
