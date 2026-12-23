import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { ORDER_GRIP_MARK, ORDER_POSITION_MARK } from '../order-marks.ts'
import { IconGripVertical } from '../icon-grip-vertical/component.tsx'

/* The design system's `.vdm-order__lead`, `__grip` and `__position`. */
const leadStyle = css({
  alignItems: 'center',
  color: 'var(--text-secondary)',
  display: 'flex',
  gap: '8px',
})

/* Under a finger 44 px, without moving anything. */
const gripStyle = css({
  alignItems: 'center',
  borderRadius: 'var(--radius-sm)',
  boxSizing: 'border-box',
  cursor: 'grab',
  display: 'inline-flex',
  flex: 'none',
  height: '24px',
  justifyContent: 'center',
  position: 'relative',
  touchAction: 'none',
  userSelect: 'none',
  WebkitUserSelect: 'none',
  width: '24px',

  '&:hover': { backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-primary)' },
  '[data-lifted] &': {
    backgroundColor: 'transparent',
    color: 'var(--link-strong)',
    cursor: 'grabbing',
  },
  '@media (pointer: coarse)': {
    '&::after': {
      content: '""',
      inset: 'calc((100% - 44px) / 2)',
      position: 'absolute',
    },
  },
  '@media (scripting: none)': { display: 'none' },
})

const positionStyle = css({
  fontVariantNumeric: 'tabular-nums',
  minWidth: '2ch',
  textAlign: 'end',
})

/**
 * The start of an `OrderRow` being ordered: the grip `OrderDrag` drags it by and its place. The
 * grip is for a pointer alone, so a screen reader does not hear it, the keyboard does not stop on
 * it, and it is not there where scripts do not run: the row's buttons do all it does.
 */
export function OrderRowLead(handle: Handle<{ position: number }>) {
  return () => (
    <span mix={leadStyle}>
      <span {...ORDER_GRIP_MARK} aria-hidden="true" mix={gripStyle}>
        <IconGripVertical />
      </span>
      <span {...ORDER_POSITION_MARK} mix={positionStyle}>
        {handle.props.position}
      </span>
    </span>
  )
}
