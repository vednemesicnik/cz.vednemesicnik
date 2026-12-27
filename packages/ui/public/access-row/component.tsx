import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything an `<li>` takes but a class, since the look is the row's own. */
export type AccessRowProps = Omit<Props<'li'>, 'class'>

/* The design system's `.vdm-access__row`: who on the left, the one action or tag on the right,
   under a hairline. With an `AccessNote` that shows the row wraps, the note on a line of its own, and
   so do the buttons of a narrow list that stacks them. */
const rowStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  display: 'flex',
  gap: '12px',
  justifyContent: 'space-between',
  minWidth: 0,
  padding: '10px 0',

  '&:has(> [data-access-note]:not([hidden]))': { flexWrap: 'wrap', rowGap: '8px' },
  '@container access-list (width < 480px)': {
    '[data-stacks-actions] > &:has(> [data-access-end] > :is(a, button, form))': {
      flexWrap: 'wrap',
      rowGap: '4px',
    },
  },
})

/**
 * One account or group of an `AccessList`: an `AccessWho` and an `AccessEnd`, and an `AccessNote`
 * under them when something about it needs putting right.
 */
export function AccessRow(handle: Handle<AccessRowProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <li {...attributes} mix={[rowStyle, mix]} />
  }
}
