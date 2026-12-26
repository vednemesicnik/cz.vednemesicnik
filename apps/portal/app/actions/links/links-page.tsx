import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionActions } from '@vednemesicnik/ui/public/detail-section-actions/component.tsx'
import { DetailSectionHead } from '@vednemesicnik/ui/public/detail-section-head/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { LinkRow } from '@vednemesicnik/ui/public/link-row/component.tsx'
import { LinkRowActions } from '@vednemesicnik/ui/public/link-row-actions/component.tsx'
import { LinkRowText } from '@vednemesicnik/ui/public/link-row-text/component.tsx'
import { ListBox } from '@vednemesicnik/ui/public/list-box/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { OrderingItems } from '@vednemesicnik/ui/ordering-items/component.tsx'
import { isMovedItemGone, type OrderMove } from '@vednemesicnik/ui/public/order-marks.ts'
import {
  ORDER_DONE_LABEL,
  ORDER_LABEL,
  orderingTitle,
} from '@vednemesicnik/ui/public/order-words.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Link } from '../../data/links.server.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { LinkDialog, type LinkQuestion } from './link-dialog.tsx'
import { linkAnchor, orderHref } from './link-steps.ts'
import { destinationOf, LINKS_TITLE, NO_LINK_YET, orderedDetail } from './link-words.ts'

/** One section of the page, or _Pro všechny_, as the person may see and keep it. */
export type LinkGroup = {
  canKeep: boolean
  /** The section's id, or `everyone`. */
  key: string
  links: readonly Link[]
  name: string
}

export type LinksPageProps = {
  dialog?: LinkQuestion
  groups: readonly LinkGroup[]
  /** The move that brought the page here, for this one load. */
  move: OrderMove | null
  /** The key of the section being ordered (`15c`), if one is. */
  orderKey?: string
  person: SignedInPerson
  toast?: PageToast
}

const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '28px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

/* A row's buttons are a form each or a link; the forms stand in the row of buttons as if they were
   their buttons. */
const inlineFormStyle = css({ display: 'contents' })

const emptyStyle = css({
  color: 'var(--text-secondary)',
  fontSize: 'var(--font-size-sm)',
  margin: 0,
})

const actionsStyle = css({ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: '8px' })

function KeptRow(handle: Handle<{ canKeep: boolean; link: Link }>) {
  return () => {
    let { canKeep, link } = handle.props
    let id = String(link.id)
    return (
      <LinkRow id={linkAnchor(link.id)}>
        <LinkRowText
          description={link.description}
          destination={destinationOf(link.url)}
          href={link.url}
        >
          {link.label}
        </LinkRowText>
        {canKeep ? (
          <LinkRowActions>
            {/* A whole page: the dialog's `autofocus` only takes effect when a document loads. */}
            <ButtonLink
              data-rmx-document
              href={routes.links.edit.href({ id })}
              size="sm"
              variant="ghost"
            >
              Upravit
            </ButtonLink>
            <form action={routes.links.remove.href({ id })} method="post" mix={inlineFormStyle}>
              <CsrfField />
              <input name="version" type="hidden" value={String(link.version)} />
              <Button size="sm" type="submit" variant="ghost">
                Odebrat
              </Button>
            </form>
          </LinkRowActions>
        ) : null}
      </LinkRow>
    )
  }
}

type GroupSectionProps = {
  group: LinkGroup
  /** Whether the address asks to order this section. */
  isOrderAsked: boolean
  move: OrderMove | null
}

function GroupSection(handle: Handle<GroupSectionProps>) {
  return () => {
    let { group, isOrderAsked, move } = handle.props
    let { canKeep, key, links } = group
    let isOrdering = isOrderAsked && canKeep && links.length > 1
    let hasMove = isOrderAsked && move !== null
    let isMovedGone = isOrderAsked && isMovedItemGone(move, links)

    return (
      <DetailSection id={`section-${key}`} titleId={`section-${key}-title`}>
        <DetailSectionHead>
          <DetailSectionTitle isFocused={hasMove && !isOrdering}>
            {isOrdering ? orderingTitle(group.name) : group.name}
          </DetailSectionTitle>
          {canKeep ? (
            <DetailSectionActions>
              {isOrdering ? (
                <ButtonLink
                  autofocus={isMovedGone ? true : undefined}
                  href={`${routes.links.index.href()}#section-${key}`}
                  size="sm"
                  variant="outline"
                >
                  {ORDER_DONE_LABEL}
                </ButtonLink>
              ) : (
                <span mix={actionsStyle}>
                  {links.length > 1 ? (
                    <ButtonLink href={`${orderHref(key)}#section-${key}`} size="sm" variant="ghost">
                      {ORDER_LABEL}
                    </ButtonLink>
                  ) : null}
                  <ButtonLink
                    data-rmx-document
                    href={`${routes.links.add.href()}?section=${key}`}
                    size="sm"
                    variant="outline"
                  >
                    Přidat odkaz
                  </ButtonLink>
                </span>
              )}
            </DetailSectionActions>
          ) : null}
        </DetailSectionHead>
        {links.length === 0 ? (
          <p mix={emptyStyle}>{NO_LINK_YET}</p>
        ) : isOrdering ? (
          <OrderingItems
            id="links-order"
            items={links.map((link) => ({
              action: routes.links.move.href({ id: link.id }),
              anchor: linkAnchor(link.id),
              detail: orderedDetail(link, links),
              id: link.id,
              name: link.label,
            }))}
            label={group.name}
            move={move}
          />
        ) : (
          <ListBox>
            {links.map((link) => (
              <KeptRow canKeep={canKeep} link={link} />
            ))}
          </ListBox>
        )}
      </DetailSection>
    )
  }
}

/**
 * Odkazy (`15a`–`15d`): the sections the person is in, in the overview's order, then _Pro
 * všechny_, each with its links. Who may keep a section sees its buttons, and an empty one with
 * the sentence that invites the first link; everybody else reads the same lists without them, and
 * a section with no link is left out for them. One section at a time is ordered (`15c`), and the
 * link's dialog stands over the page at its own address (`15b`).
 */
export function LinksPage(handle: Handle<LinksPageProps>) {
  return () => {
    let { dialog, groups, move, orderKey, person, toast } = handle.props
    let shown = groups.filter((group) => group.canKeep || group.links.length > 0)

    return (
      <Document title={LINKS_TITLE}>
        <Layout
          active="links"
          isInert={dialog !== undefined}
          person={person}
          title={LINKS_TITLE}
          toast={toast}
        >
          <div mix={columnStyle}>
            <PageTitle>{LINKS_TITLE}</PageTitle>
            {shown.map((group) => (
              <GroupSection group={group} isOrderAsked={group.key === orderKey} move={move} />
            ))}
          </div>
        </Layout>
        {dialog === undefined ? null : <LinkDialog question={dialog} />}
      </Document>
    )
  }
}
