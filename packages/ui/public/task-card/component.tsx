import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

import { CHANGE_SLAB } from '../change-slab.ts'

/** Everything an `<article>` takes but a class, since the look is the card's own. */
export type TaskCardProps = Omit<Props<'article'>, 'class'> & {
  /** Just changed, on the slab of a change until the next load. */
  isChanged?: boolean
  /** Whether the viewer may drag the card, which it says under a mouse where scripts run. */
  isMovable?: boolean
}

/* The design system's `.vdm-taskcard` with `.vdm-changed`, `--movable`, `--lifted` and `--away`. The
   slab of a change is its `::before` and the tab of the hint its `::after`, so a card that was just
   moved can be dragged on. */
const cardStyle = css({
  background: 'var(--card-bg)',
  border: '1px solid var(--card-border)',
  borderRadius: 'var(--radius-md)',
  boxShadow: 'var(--shadow-xs)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  gap: '8px',
  lineHeight: 1.4,
  minWidth: 0,
  overflowWrap: 'anywhere',
  padding: '10px 12px',
  position: 'relative',

  ...CHANGE_SLAB,
  '&[data-changed]': { '--changed-radius': 'var(--radius-sm)' },
  '&[data-lifted]': {
    borderColor: 'var(--border-accent)',
    boxShadow: 'var(--shadow-lg)',
    cursor: 'grabbing',
  },
  '&[data-away]': { boxShadow: 'none', opacity: 0.4 },
  '@media (scripting: enabled) and (hover: hover) and (pointer: fine)': {
    '&[data-movable]:not([data-lifted])': { cursor: 'grab' },
    '&[data-movable]': {
      transition: 'border-color var(--transition-fast), box-shadow var(--transition-fast)',
    },
    '&[data-movable]:hover:not([data-lifted], [data-away])': {
      borderColor: 'var(--border-hover)',
      boxShadow: 'var(--shadow-md)',
    },
    '&[data-movable]::after': {
      background:
        'radial-gradient(circle, currentColor 1px, transparent 1.4px) 0 0 / 5px 4px content-box, var(--bg-tertiary)',
      borderRadius: '0 0 var(--radius-sm) var(--radius-sm)',
      boxSizing: 'border-box',
      color: 'var(--text-secondary)',
      content: '""',
      height: '9px',
      insetBlockStart: 0,
      insetInline: 0,
      marginInline: 'auto',
      opacity: 0,
      padding: '0.5px 5.5px',
      position: 'absolute',
      transition: 'opacity var(--transition-fast)',
      width: '36px',
    },
    '&[data-movable]:hover::after, &[data-lifted]::after': { opacity: 1 },
    /* While a card is dragged or a drop is being saved, no other can be lifted. */
    '[data-board]:is([data-saving], :has([data-away])) &[data-movable]:not([data-lifted], [data-away])':
      { borderColor: 'var(--card-border)', boxShadow: 'var(--shadow-xs)' },
    '[data-board]:is([data-saving], :has([data-away])) &[data-movable]:not([data-lifted])::after': {
      opacity: 0,
    },
    '[data-board][data-saving] &[data-movable]': { cursor: 'auto' },
  },
})

/**
 * The design system's task card: what a `Board` says of one task at a glance. `TaskCardTitle`
 * opens the task, `TaskCardMeta` holds its facts in a line, `TaskCardPeople` who has it and
 * `TaskCardActions` what can be done with it.
 */
export function TaskCard(handle: Handle<TaskCardProps>) {
  return () => {
    let { isChanged = false, isMovable = false, mix, ...attributes } = handle.props
    return (
      <article
        {...attributes}
        data-changed={isChanged ? '' : undefined}
        data-movable={isMovable ? '' : undefined}
        data-task-card=""
        mix={[cardStyle, mix]}
      />
    )
  }
}
