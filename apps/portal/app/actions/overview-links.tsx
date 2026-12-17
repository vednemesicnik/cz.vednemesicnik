import type { Handle } from 'remix/component'
import { LinkList } from '@vednemesicnik/ui/public/link-list/component.tsx'
import { LinkListItem } from '@vednemesicnik/ui/public/link-list-item/component.tsx'
import { Link as TextLink } from '@vednemesicnik/ui/public/link/component.tsx'
import { ListBox } from '@vednemesicnik/ui/public/list-box/component.tsx'
import { ListBoxHead } from '@vednemesicnik/ui/public/list-box-head/component.tsx'

import type { Link } from '../data/links.server.ts'
import { routes } from '../routes.ts'
import { destinationOf, LINKS_TITLE } from './links/link-words.ts'

export type OverviewLinksProps = {
  /** Whether the person may keep these links, who then sees _Spravovat_. */
  canKeep: boolean
  links: readonly Link[]
  /** The section's key on Odkazy, its id or `everyone`. */
  sectionKey: string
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
        <ListBoxHead title={LINKS_TITLE}>
          {canKeep ? (
            <TextLink href={`${routes.links.index.href()}#section-${sectionKey}`}>
              Spravovat
            </TextLink>
          ) : null}
        </ListBoxHead>
        <LinkList>
          {links.map((link) => (
            <LinkListItem
              description={link.description}
              destination={destinationOf(link.url)}
              href={link.url}
            >
              {link.label}
            </LinkListItem>
          ))}
        </LinkList>
      </ListBox>
    )
  }
}
