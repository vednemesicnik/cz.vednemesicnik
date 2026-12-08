import type { Handle, Props } from 'remix/component'

import type { IconName } from './paths.tsx'
import { ICON_PATHS } from './paths.tsx'

export type { IconName }

/** What every icon shares is the component's, never the caller's. */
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

export type IconProps = Omit<Props<'svg'>, 'children' | 'class' | SharedAttribute> & {
  /** The icon's Lucide name; the names are the list of icons the apps draw. */
  name: IconName
  /** Width and height: pixels, or `1em` to follow the text. 16 unless the design says else. */
  size?: number | '1em'
}

/**
 * One of the design system's Lucide icons, as decoration: hidden from a screen reader and never a
 * tab stop, in the ink of its surroundings. The caller's `mix` carries what is particular to the
 * place (a tone's ink, a box one line high, a margin); a box set there wins over `size`, since CSS
 * outranks the `width` and `height` attributes.
 */
export function Icon(handle: Handle<IconProps>) {
  return () => {
    let { mix, name, size = 16, ...attributes } = handle.props
    return (
      <svg
        aria-hidden="true"
        fill="none"
        focusable="false"
        height={size}
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2"
        viewBox="0 0 24 24"
        width={size}
        {...attributes}
        mix={mix}
      >
        {ICON_PATHS[name]()}
      </svg>
    )
  }
}
