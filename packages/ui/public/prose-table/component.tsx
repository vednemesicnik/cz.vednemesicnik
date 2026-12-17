import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'

export type ProseTableProps = {
  /** The `<table>`. */
  children?: RemixNode
  /** The frame's name for a screen reader, which announces it as a region. */
  label: string
}

/* The design system's `.vdm-prose__table`: a table wider than the prose scrolls sideways in its
   own frame, so the page never does. */
const frameStyle = css({
  overflowX: 'auto',
  overscrollBehaviorX: 'contain',

  '&:focus-visible': { boxShadow: 'var(--focus-shadow)', outline: 'none' },
})

/**
 * The frame of a table in a `Prose`. It takes the keyboard's focus, so a table too wide for the
 * window can be scrolled without a pointer: Safari does not focus a scroller by itself.
 */
export function ProseTable(handle: Handle<ProseTableProps>) {
  return () => (
    <div
      aria-label={handle.props.label}
      data-prose-table=""
      mix={frameStyle}
      role="region"
      tabIndex={0}
    >
      {handle.props.children}
    </div>
  )
}
