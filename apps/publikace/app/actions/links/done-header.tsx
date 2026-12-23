import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { IconCheck } from '@vednemesicnik/ui/public/icon-check/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'

import { ArrivalHeading } from './public/arrival-heading.tsx'

export type DoneHeaderProps = {
  /** What stands under the heading: the lead of the page. */
  children?: RemixNode
  /**
   * The page comes through a redirect. The browser ends that page change by moving focus to what
   * carries `autofocus`, over any focus a script gave before.
   */
  isRedirected?: boolean
  /** The heading, which takes focus once the page arrives. */
  title: string
}

/* The 8 px between the title and its lead, measured from the row, which the
   44 px check sets as tall as the title on a computer and some 13 px taller on a phone. */
const headerStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

/* The heading wraps beside the check rather than widening the row. */
const rowStyle = css({
  '& > :last-child': { minWidth: 0 },
  alignItems: 'center',
  display: 'flex',
  gap: '12px',
})

const markStyle = css({
  alignItems: 'center',
  background: 'var(--bg-success)',
  borderRadius: '999px',
  color: 'var(--text-success)',
  display: 'inline-flex',
  flex: 'none',
  height: '44px',
  justifyContent: 'center',
  width: '44px',
})

/**
 * The top of a page that took the place of a sent form (`20d`, `21c`): the check beside the
 * heading, at the start of the column like every link page (`xyntr69o`), and the lead under them.
 */
export function DoneHeader(handle: Handle<DoneHeaderProps>) {
  return () => (
    <div mix={headerStyle}>
      <div mix={rowStyle}>
        <span aria-hidden="true" mix={markStyle}>
          <IconCheck size={22} />
        </span>
        {handle.props.isRedirected ? (
          <PageTitle isFocused>{handle.props.title}</PageTitle>
        ) : (
          <ArrivalHeading text={handle.props.title} />
        )}
      </div>
      {handle.props.children}
    </div>
  )
}
