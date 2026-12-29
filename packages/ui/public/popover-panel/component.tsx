import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { Popover } from '../popover/component.tsx'

export type PopoverPanelProps = Omit<
  Props<'div'>,
  'aria-labelledby' | 'class' | 'id' | 'popover' | 'role' | 'style'
>

/*
 * The design system's `.vdm-popover`: under its trigger from the trigger's start edge, above it
 * where there is no room below. A browser of the floor without anchor positioning keeps its own
 * place for a popover, the middle of the window. Under 640 px a sheet along the bottom edge.
 */
const panelStyle = css({
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-md)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  gap: '10px',
  maxWidth: 'calc(100vw - 32px)',
  padding: '14px',
  positionAnchor: 'var(--vdm-popover-anchor)',
  width: '300px',
  /* Only while it stands: `display` would show a closed one. */
  '&:popover-open': { display: 'flex' },

  '@supports (position-area: bottom)': {
    inset: 'auto',
    margin: '6px 0 0',
    positionArea: 'bottom span-right',
    positionTryFallbacks: 'flip-block, flip-inline, flip-block flip-inline',
  },
  '@media (max-width: 639.98px)': {
    borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0',
    inset: 'auto 0 0 0',
    margin: 0,
    maxWidth: 'none',
    paddingBottom: 'calc(14px + env(safe-area-inset-bottom, 0px))',
    positionArea: 'none',
    width: 'auto',
  },
})

/**
 * The panel of a `Popover`: a `PopoverTitle`, one field or a short choice, and `PopoverActions`.
 * Its attributes reach the element, a `mix` with an island's `ref()` included; what a close saves
 * is the caller's, from the panel's own `toggle` event. The field takes `autofocus`: the browser
 * moves the focus into an opened panel only to what asks for it.
 */
export function PopoverPanel(handle: Handle<PopoverPanelProps>) {
  return () => {
    let { panelId, titleId } = handle.context.get(Popover)
    let { mix, ...attributes } = handle.props
    return (
      <div
        {...attributes}
        aria-labelledby={titleId}
        data-popover-panel=""
        id={panelId}
        mix={[panelStyle, mix]}
        popover="auto"
        role="dialog"
      />
    )
  }
}
