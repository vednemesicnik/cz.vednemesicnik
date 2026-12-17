import type { Handle } from 'remix/component'
import { LinkList } from '@vednemesicnik/ui/public/link-list/component.tsx'
import { LinkListItem } from '@vednemesicnik/ui/public/link-list-item/component.tsx'
import { Link as TextLink } from '@vednemesicnik/ui/public/link/component.tsx'
import { ListBox } from '@vednemesicnik/ui/public/list-box/component.tsx'
import { ListBoxHead } from '@vednemesicnik/ui/public/list-box-head/component.tsx'
import { ListBoxTitle } from '@vednemesicnik/ui/public/list-box-title/component.tsx'

import type { GuideSummary } from '../data/guides.server.ts'
import type { Link } from '../data/links.server.ts'
import { routes } from '../routes.ts'
import { destinationOf, LINKS_TITLE } from './links/link-words.ts'
import { OverviewGuideItem } from './overview-guides.tsx'

export type OverviewLinksProps = {
  /** Whether the person may keep these links, who then sees _Spravovat_. */
  canKeep: boolean
  links: readonly Link[]
  /** The section's id on Odkazy. */
  sectionKey: string
}

function Items(handle: Handle<{ links: readonly Link[] }>) {
  return () => (
    <LinkList>
      {handle.props.links.map((link) => (
        <LinkListItem
          description={link.description}
          destination={destinationOf(link.url)}
          href={link.url}
        >
          {link.label}
        </LinkListItem>
      ))}
    </LinkList>
  )
}

/**
 * A section's links on the overview (`11a`): _Odkazy_ over the list, with _Spravovat_ beside it for
 * whoever may keep them. Each says where it leads, since another sign-in may wait there.
 */
export function OverviewLinks(handle: Handle<OverviewLinksProps>) {
  return () => {
    let { canKeep, links, sectionKey } = handle.props
    return (
      <ListBox>
        <ListBoxHead>
          <ListBoxTitle>{LINKS_TITLE}</ListBoxTitle>
          {canKeep ? (
            <TextLink href={`${routes.links.index.href()}#section-${sectionKey}`}>
              Spravovat
            </TextLink>
          ) : null}
        </ListBoxHead>
        <Items links={links} />
      </ListBox>
    )
  }
}

/**
 * What is for everybody on the overview (`11a`): one plain list under _Pro všechny_, its links and
 * then the shared guides, with no head, since the section holds nothing else to tell them from;
 * Odkazy and Návody in the panel keep them.
 */
export function OverviewEveryoneLinks(
  handle: Handle<{ guides: readonly GuideSummary[]; links: readonly Link[] }>,
) {
  return () => (
    <ListBox>
      <LinkList>
        {handle.props.links.map((link) => (
          <LinkListItem
            description={link.description}
            destination={destinationOf(link.url)}
            href={link.url}
          >
            {link.label}
          </LinkListItem>
        ))}
        {handle.props.guides.map((guide) => (
          <OverviewGuideItem guide={guide} />
        ))}
      </LinkList>
    </ListBox>
  )
}
