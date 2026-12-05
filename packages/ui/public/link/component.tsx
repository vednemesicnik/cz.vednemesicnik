import type { Handle, Props } from 'remix/component'

/** Everything an `<a>` takes but its class, which is the design system's, and a role: a link stays a link. */
export type LinkProps = Omit<Props<'a'>, 'class' | 'role'> & { href: string }

/**
 * The design system's `Link` (0zgyl1ao): a text link, in a sentence or on a line of its own.
 * Its attributes reach the `<a>` as they are, a `mix` included; a `mix` lays the link out (a
 * margin, an alignment, a size of text), and the colour, weight and underline stay the design
 * system's. A link that opens a new tab ends with `NewTabMark`.
 */
export function Link(handle: Handle<LinkProps>) {
  return () => <a {...handle.props} class="vdm-link" />
}
