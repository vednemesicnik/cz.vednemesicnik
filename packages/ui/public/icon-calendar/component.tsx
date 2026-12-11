import type { Handle } from 'remix/component'

import type { IconProps } from '../icon-props.ts'

/** Lucide's `calendar`, as decoration in the ink of its surroundings. */
export function IconCalendar(handle: Handle<IconProps>) {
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
        <path d="M8 2v4" />
        <path d="M16 2v4" />
        <rect height="18" rx="2" width="18" x="3" y="4" />
        <path d="M3 10h18" />
      </svg>
    )
  }
}
