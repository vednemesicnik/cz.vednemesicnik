import type { Props } from 'remix/component'

/** What every icon shares is the icon's own, never the caller's. */
type SharedAttribute =
  | 'aria-hidden'
  | 'fill'
  | 'focusable'
  | 'height'
  | 'stroke'
  | 'stroke-linecap'
  | 'stroke-linejoin'
  | 'stroke-width'
  | 'viewBox'
  | 'width'

/**
 * The props of every `icon-*` component: the element's own attributes and a `mix`, which carries
 * what is particular to the place (a tone's ink, a box one line high, a margin), and the size.
 */
export type IconProps = Omit<Props<'svg'>, 'children' | 'class' | SharedAttribute> & {
  /** Width and height: pixels, or `1em` to follow the text. 16 unless the design says else. */
  size?: number | '1em'
}
