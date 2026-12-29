import { css } from 'remix/component'

import { focusRing } from './public/focus.ts'

/**
 * A word that does something — the design's `Základ a vstupy → 01 · Odkaz a akční slovo`.
 *
 * **One mark is enough, and which mark it is depends on the surface the word sits on.** On a
 * neutral one — a white card, the app's own chrome — the mark is the accent colour and an
 * underline does not belong there; on a tinted or dark surface the accent cannot be used
 * (a second colour in a small component, or unreadable), so there the mark is an underline in
 * that surface's own ink. This is the neutral one, and it says `textDecoration: none` out loud
 * because an `<a>` is underlined by the browser until something says otherwise.
 *
 * **What happens on click is said by the verb, not by the typesetting**: *Zobrazit* expands,
 * *Stáhnout PDF* hands over a file, *Upravit* goes to a form. Two words in one column
 * therefore look alike, and the difference between them is the one worth reading.
 *
 * The padding is the hit area and the negative margin gives the layout back, so a word can be
 * aimed at without the drawing moving. 28 px tall — under the 44 px a finger wants, which the
 * design names as a property of the density around it rather than of this word.
 *
 * Not a component: the element differs by what the word does. A link that navigates is an
 * `<a>`, the word inside a `<summary>` is a `<span>`, and both take this the same way.
 */
export const actionWord = css({
  borderRadius: 'var(--radius-sm)',
  color: 'var(--color-accent-700)',
  margin: '-4px -8px',
  padding: '4px 8px',
  textDecoration: 'none',
  whiteSpace: 'nowrap',

  '&:hover': { background: 'var(--color-accent-100)' },

  ...focusRing,
})
