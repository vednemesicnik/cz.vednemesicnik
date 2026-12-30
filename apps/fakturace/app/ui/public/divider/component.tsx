import type { Handle } from 'remix/component'
import { css } from 'remix/component'

/* `.dvd` from `Navigace a hlášky → Oddělovač`. `border: 0` first, because a `<hr>` arrives carrying
   one of its own. */
const dividerStyle = css({
  border: 0,
  borderTop: '1px solid var(--color-divider)',
  height: 0,
  margin: '11px 0',
})

/* The **těsný** of the three measures. Its own block rather than a value on the one above:
   both blocks weigh one class, so the second wins by being inserted after the first — which it
   is, since the two are only ever mixed together. */
const tightDividerStyle = css({ margin: '5px 0' })

/**
 * The edge a footer draws along its own top — the **patkový** of the three measures.
 *
 * Not a `Divider`, and deliberately not named like one: by the test below, a line that cannot
 * outlive the sentence under it is that sentence's top edge, so this is a style a footer wears
 * and never an element between two things. The whole edge lives here and not just the two
 * numbers, because a footer left to draw its own `border-top` is three quarters of this
 * decision copied out again, free to drift in colour or thickness instead of in spacing.
 */
export const footRule = css({
  borderTop: '1px solid var(--color-divider)',
  marginTop: '14px',
  paddingTop: '12px',
})

export type DividerProps = {
  /**
   * `row` between siblings in a card or a panel, `tight` between groups of actions inside a
   * layer. Nothing between the two: the card names three measures and the third is `footRule`.
   */
  spacing?: 'row' | 'tight'
}

/**
 * The line between two siblings.
 *
 * **Whether a line is this component at all** is decided by one question, from
 * `Navigace a hlášky → Oddělovač`: *can the thing below the line disappear and the line stay?* Yes,
 * and the line belongs to neither neighbour — it is this element. No, and it is the top edge
 * of what stands below it: the footer under the history is its own line and its own sentence,
 * and it wears `footRule` instead.
 *
 * **A column that holds a `Divider` sets no `gap`.** The air belongs to the line, both sides
 * of it, and a column that spaces its children too would give the same line two numbers. This
 * is the rule in the direction that fails safely: forget it and there is visibly twice the air,
 * mended on one line at the column. The other way round — the column owing the line its air —
 * a `Divider` would never be right on its own, and `tight` could not exist at all, because the
 * items of a menu have to touch for the hover band to run unbroken.
 *
 * **Not announced.** `<hr>` is `role="separator"`, and the line speaks only where it is the
 * sole carrier of the grouping. Wherever the words already say it — every row of versions opens
 * with *Verze 1*, *Verze 2* — a screen reader would read one "separator" per line for nothing.
 * `tight` is the exception and needs no second prop to say so: it is by definition the line
 * between groups of actions in a layer, and there nothing but the line says the actions below
 * it are a different group.
 */
export function Divider(handle: Handle<DividerProps>) {
  return () => {
    let tight = handle.props.spacing === 'tight'

    return (
      <hr
        aria-hidden={tight ? undefined : 'true'}
        mix={tight ? [dividerStyle, tightDividerStyle] : dividerStyle}
      />
    )
  }
}
