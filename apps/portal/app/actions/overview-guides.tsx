import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { Badge } from '@vednemesicnik/ui/public/badge/component.tsx'
import { Link as TextLink } from '@vednemesicnik/ui/public/link/component.tsx'
import { LinkList } from '@vednemesicnik/ui/public/link-list/component.tsx'
import { LinkListItem } from '@vednemesicnik/ui/public/link-list-item/component.tsx'
import { ListBox } from '@vednemesicnik/ui/public/list-box/component.tsx'
import { ListBoxHead } from '@vednemesicnik/ui/public/list-box-head/component.tsx'
import { ListBoxTitle } from '@vednemesicnik/ui/public/list-box-title/component.tsx'

import type { GuideSummary } from '../data/guides.server.ts'
import { calendarDate } from '../domain/time.ts'
import { routes } from '../routes.ts'
import { ALL_GUIDES_LABEL, changedOn, GUIDES_TITLE, SHARED_BADGE } from './guides/guide-words.ts'

/* The canvas's `.bdg` in a signpost's row: the badge a size smaller, beside a line of small text. */
const smallBadgeStyle = css({ fontSize: '12px', padding: '1px 8px' })

/**
 * One guide among a box's links: its title, and when it last changed in place of where a link
 * leads; a shared one says so.
 */
export function OverviewGuideItem(handle: Handle<{ guide: GuideSummary }>) {
  return () => {
    let { guide } = handle.props
    return (
      <LinkListItem
        badge={
          guide.sectionId === null ? (
            <Badge mix={smallBadgeStyle} tone="outline">
              {SHARED_BADGE}
            </Badge>
          ) : undefined
        }
        destination={changedOn(calendarDate(guide.updatedAt))}
        href={routes.guides.show.href({ key: guide.key })}
      >
        {guide.title}
      </LinkListItem>
    )
  }
}

/** A section's guides on the overview (`11a`): _Návody_ over them, with _Všechny návody_. */
export function OverviewGuides(handle: Handle<{ guides: readonly GuideSummary[] }>) {
  return () => (
    <ListBox>
      <ListBoxHead>
        <ListBoxTitle>{GUIDES_TITLE}</ListBoxTitle>
        <TextLink href={routes.guides.index.href()}>{ALL_GUIDES_LABEL}</TextLink>
      </ListBoxHead>
      <LinkList>
        {handle.props.guides.map((guide) => (
          <OverviewGuideItem guide={guide} />
        ))}
      </LinkList>
    </ListBox>
  )
}
