import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<div>` takes but a class, since the look is the card's own. */
export type AccountCardProps = Omit<Props<'div'>, 'class'>

/* The design system's `.vdm-account`. */
const cardStyle = css({
  background: 'var(--bg-primary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  boxSizing: 'border-box',
  color: 'var(--text-primary)',
  display: 'flex',
  flexDirection: 'column',
  fontFamily: 'var(--font-family)',
  gap: '10px',
  minWidth: 0,
  padding: '16px',
})

/**
 * One account an app works with: an `AccountCardHead`, then an `AccountCardText`, and where the
 * account can be connected an `AccountCardAction` and an `AccountCardHint`.
 */
export function AccountCard(handle: Handle<AccountCardProps>) {
  return () => {
    let { mix, ...attributes } = handle.props
    return <div {...attributes} mix={[cardStyle, mix]} />
  }
}
