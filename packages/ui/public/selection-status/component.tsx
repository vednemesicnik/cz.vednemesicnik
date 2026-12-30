import type { Handle, RemixNode } from 'remix/component'

/**
 * How many rows of a `Selection` are picked, said by a screen reader as it changes: the same words
 * as `SelectionBarCount`, empty while none is. Outside the `SelectionBar`, since a bar that has only
 * just appeared is not read out as a change.
 */
export function SelectionStatus(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <span class="vdm-sr-only" role="status">
      {handle.props.children}
    </span>
  )
}
