/**
 * The panel's content inset, and how far a link's box reaches past it.
 *
 * The panel carries no *inline* padding: it is the scroll container, and a scroll container
 * clips at its padding box, so an inset there would cut the links' fill off. Only the inline
 * axis is affected, which is why the panel keeps its 24 px above and below. The inline inset
 * lives on the panel's children instead — the wordmark and the account sit on `PANEL_INSET`,
 * the navigation sits `NAV_LINK_BLEED` earlier, and its links pay that back as their own
 * padding. So the words land on the inset while the fill reaches past it, which is exactly
 * what the design draws for `.sb a` with `margin-inline: -9px` against the panel's own
 * `padding: 24px 22px`. Same geometry, reached without a negative margin — and nothing to clip.
 *
 * Their own module because the two sides of that arrangement are two files — the panel itself
 * and `nav-link.tsx` — and neither may read the other's constants.
 */
export const PANEL_INSET = 22
export const NAV_LINK_BLEED = 9
