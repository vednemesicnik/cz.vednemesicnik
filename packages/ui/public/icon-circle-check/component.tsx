import type { Handle } from 'remix/component'

import type { IconProps } from '../icon-props.ts'

/** Lucide's `circle-check`, as decoration in the ink of its surroundings. */
export function IconCircleCheck(handle: Handle<IconProps>) {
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
        <circle cx="12" cy="12" r="10" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    )
  }
}
