import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything an `<a>` takes but a class, since the look is the tool's own, and a role. */
export type BoardColumnToolProps = Omit<Props<'a'>, 'class' | 'role'> & { href: string }

/* The design system's `.vdm-board__tool`. */
const toolStyle = css({
  borderRadius: 'var(--radius-sm)',
  color: 'var(--link-strong)',
  flex: 'none',
  fontSize: '13px',
  fontWeight: 'var(--font-weight-medium)',
  padding: '6px 4px',
  textDecoration: 'underline',
  textUnderlineOffset: '2px',
  whiteSpace: 'nowrap',

  '&:focus-visible': { boxShadow: 'var(--focus-shadow)', outline: 'none' },
})

/**
 * What can be done with a whole `BoardColumn`, a link at the end of its `BoardColumnHead`, one at
 * most. Several columns offer the same one, so its text goes on with the column's name for a screen
 * reader.
 */
export function BoardColumnTool(handle: Handle<BoardColumnToolProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <a {...attributes} mix={[toolStyle, mix]} />
  }
}
