import type { Handle, Props } from 'remix/component'
import { css } from 'remix/component'

/** Everything a `<nav>` takes but a class, since the look is the tabs' own, and the name it needs. */
export type TabsProps = Omit<Props<'nav'>, 'aria-label' | 'class' | 'role'> & {
  /** What the tabs are of, for a screen reader: a page has the panel's navigation too. */
  label: string
}

/* The design system's `.vdm-tabs`. */
const tabsStyle = css({
  borderBottom: '1px solid var(--border)',
  display: 'flex',
  fontFamily: 'var(--font-family)',
  fontSize: 'var(--font-size-sm)',
  gap: '24px',
})

/**
 * The pages of one thing side by side under its heading, each a `Tab` with an address of its own:
 * links, never a switch of what the page already holds. What narrows one list is a `StateFilter`.
 */
export function Tabs(handle: Handle<TabsProps>) {
  return () => {
    let { label, mix, ...attributes } = handle.props
    return <nav {...attributes} aria-label={label} data-tabs="" mix={[tabsStyle, mix]} />
  }
}
