/**
 * The keyboard ring, for links.
 *
 * One shape for the whole app — 2 px of `--color-focus` — and the only thing that varies is
 * which side of the edge it is drawn on. That is the design's rule, not a preference:
 *
 * - **{@link focusRing}, offset 2** where the element has room around it: links in the left
 *   panel, standalone links in the page, a name in a table cell.
 * - **{@link focusRingInset}, offset −2** where the element sits against the edge of a
 *   parent that clips: rows in an `overflow: auto` list, items in a scrolling dropdown.
 *   Outside, the ring on the first and last row is sliced off by the scroll box.
 *
 * Drawing it inwards rather than padding the scroll container is deliberate. Padding would
 * have to go on every scrolling list in the app, and it would cost something in the resting
 * state too: a row cut off by the edge is how a list says it continues below, and padding
 * blunts that. An inset ring costs nothing until it is needed.
 *
 * `outline` follows `border-radius` on its own, so an element with a radius gets a ring on
 * its shape without being told twice.
 *
 * Buttons draw the same ring at the same offset, but they cannot take either shape below:
 * a tone in `button.ts` paints `boxShadow` from a later cascade layer, so the ring has to be
 * declared after it. {@link RING} is what they share — see the `focus` block there.
 *
 * Spread into a `css({...})` call rather than mixed in beside it, so the ring lands in the
 * same rule as the element it belongs to and cannot be reordered away from it.
 */

/**
 * Exported for the cases the two shapes below cannot serve: a ring drawn on a child of the
 * element that holds the focus, and the buttons, whose ring has to be declared from a layer
 * of their own.
 *
 * `--color-focus` rather than `--color-accent`, though the two resolve to the same violet
 * today. `01 Primitiva a sémantika` gives the ring a token of its own so it can be strengthened without
 * moving the colour of every action on the screen — reading the accent here would tie the two
 * together at exactly the moment somebody wants to part them.
 */
export const RING = '2px solid var(--color-focus)'

/** The default: the element has room, so the ring sits outside it. */
export const focusRing = {
  '&:focus-visible': {
    outline: RING,
    outlineOffset: '2px',
  },
}

/** For anything inside a scroll box, where an outside ring would be clipped. */
export const focusRingInset = {
  '&:focus-visible': {
    outline: RING,
    outlineOffset: '-2px',
  },
}
