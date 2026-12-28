import type { Handle } from 'remix/component'
import { css } from 'remix/component'

/**
 * The design's tab strip: three views of one record, told apart by an underline.
 *
 * ## Why links, and why not `remix/component`'s Tabs
 *
 * `layout.tsx` rejects that one for the navigation between pages, and the reason holds
 * here too — it switches locally-held panels, and these are server-rendered pages at
 * addresses of their own. Links make each tab bookmarkable, shareable and correct under
 * the back button, which a panel switch never is.
 *
 * Nearly `Segmented`, and deliberately not the same component: a segmented control filters
 * one list in place, a tab moves between different views of the same record. Drawing them
 * alike would say they do the same thing.
 *
 * `aria-current="page"` is what carries "you are here" to assistive tech; the underline is
 * the visible half of it.
 */

const stripStyle = css({
  borderBottom: '1px solid var(--color-divider)',
  display: 'flex',
  gap: '20px',
  marginBottom: '22px',
})

const tabStyle = css({
  alignItems: 'center',
  boxShadow: 'inset 0 -2px 0 transparent',
  color: 'var(--color-ink-soft)',
  display: 'flex',
  fontSize: 'var(--font-size-sm)',
  fontWeight: 500,
  gap: '6px',
  lineHeight: 'var(--line-height-sm)',
  padding: '9px 0',
  textDecoration: 'none',

  '&:hover': {
    color: 'var(--color-text)',
  },

  '&[aria-current="page"]': {
    boxShadow: 'inset 0 -2px 0 var(--color-accent)',
    color: 'var(--color-accent-800)',
    fontWeight: 600,
  },
})

const countStyle = css({
  background: 'var(--color-neutral-100)',
  border: '1px solid var(--color-neutral-300)',
  borderRadius: 'var(--radius-pill)',
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-3xs)',
  fontWeight: 500,
  lineHeight: 'var(--line-height-3xs)',
  padding: '1px 7px',
})

export type Tab = {
  /** Sits in a pill after the label — the design counts only what can be plural. */
  count?: number
  current: boolean
  href: string
  label: string
}

export function Tabs(handle: Handle<{ label: string; tabs: Tab[] }>) {
  return () => {
    let { label, tabs } = handle.props

    return (
      <nav aria-label={label} mix={stripStyle}>
        {tabs.map((tab) => (
          <a
            aria-current={tab.current ? 'page' : undefined}
            href={tab.href}
            key={tab.label}
            mix={tabStyle}
          >
            {tab.label}
            {tab.count === undefined || tab.count === 0 ? null : (
              <span mix={countStyle}>{tab.count}</span>
            )}
          </a>
        ))}
      </nav>
    )
  }
}

/** The three tabs every view of a customer carries, with the one you are on marked. */
export function customerTabs(
  id: string,
  current: 'overview' | 'recurrence' | 'details',
  recurrenceCount: number,
  hrefs: { details: string; overview: string; recurrence: string },
): Tab[] {
  return [
    { current: current === 'overview', href: hrefs.overview, label: 'Přehled' },
    {
      count: recurrenceCount,
      current: current === 'recurrence',
      href: hrefs.recurrence,
      label: 'Opakování',
    },
    { current: current === 'details', href: hrefs.details, label: 'Údaje' },
  ]
}
