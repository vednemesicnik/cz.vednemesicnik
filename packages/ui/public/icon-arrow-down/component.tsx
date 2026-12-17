import type { Handle } from 'remix/component'

import type { IconProps } from '../icon-props.ts'

/** Lucide's `arrow-down`, as decoration in the ink of its surroundings. */
export function IconArrowDown(handle: Handle<IconProps>) {
  return () => {
    let { mix, size = 16, ...attributes } = handle.props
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
        <path d="M12 5v14" />
        <path d="m19 12-7 7-7-7" />
      </svg>
    )
  }
}
