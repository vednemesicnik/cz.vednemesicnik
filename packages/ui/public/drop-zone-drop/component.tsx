import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

/* The design system's `.vdm-dropzone__drop`: a finger has nothing to drag. */
const dropStyle = css({
  '@media (hover: none), (pointer: coarse)': { display: 'none' },
})

/** The words of a `DropZone` about dragging a file onto it, drawn only where there is a mouse. */
export function DropZoneDrop(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <span data-drop-zone-drop="" mix={dropStyle}>
      {handle.props.children}
    </span>
  )
}
