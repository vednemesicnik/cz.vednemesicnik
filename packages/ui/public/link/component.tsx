import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything an `<a>` takes but a class, since the look is the link's own, and a role: a link stays a link. */
export type LinkProps = Omit<Props<'a'>, 'class' | 'role'> & { href: string }

/*
 * The design system's `.vdm-link` (`ds/components/bundle.css`, 0zgyl1ao). Inside heavier text it keeps
 * that text's weight (24972ef5), and in a callout's list it takes the callout's ink, as the list's
 * own links do. In a `SoloCard` it is smaller and centred, and where the card has
 * no frame a link on its own line is a 44 px target (np5evn40); a link in a sentence
 * stays text height. A link that wraps has a closed ring on each of its lines (`34b`), by a
 * `box-decoration-break` that stands without focus too: set on focus alone, it makes Safari break
 * the paragraph's lines anew and the link jumps.
 */
const linkStyle = css({
  boxDecorationBreak: 'clone',
  color: 'var(--link-strong)',
  fontWeight: 'var(--font-weight-medium)',
  textDecoration: 'underline',
  textUnderlineOffset: '2px',
  WebkitBoxDecorationBreak: 'clone',

  '&:hover': { textDecorationThickness: '2px' },
  '&:focus-visible': {
    borderRadius: 'var(--radius-sm)',
    boxShadow: 'var(--focus-shadow)',
    outline: 'none',
  },
  ':where([data-callout-title], strong, b, h1, h2, h3, h4) &': { fontWeight: 'inherit' },
  '[data-callout-list] &': { color: 'inherit' },
  '[data-solo-card] &': { alignSelf: 'center', fontSize: '13px' },
  '@media (max-width: 767.98px)': {
    '[data-solo-card] &:not(:is(p, span) *)': {
      alignItems: 'center',
      display: 'inline-flex',
      minHeight: '44px',
    },
  },
})

/**
 * The design system's `Link` (0zgyl1ao): a text link, in a sentence or on a line of its own.
 * Its attributes reach the `<a>` as they are, a `mix` included; a `mix` lays the link out (a
 * margin, an alignment, a size of text) and sets nothing the link's own style sets: the colour,
 * weight and underline. A link that opens a new tab ends with `NewTabMark`.
 */
export function Link(handle: Handle<LinkProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <a {...attributes} mix={[linkStyle, mix]} />
  }
}
