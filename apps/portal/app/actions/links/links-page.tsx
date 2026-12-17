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
import { OrderButton } from '@vednemesicnik/ui/public/order-button/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Link } from '../../data/links.server.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { LinkDialog, type LinkQuestion } from './link-dialog.tsx'
import {
  destinationOf,
  LINKS_TITLE,
  moveDownLabel,
  moveUpLabel,
  NO_LINK_YET,
  orderingTitle,
} from './link-words.ts'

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

function linkAnchor(link: Link): string {
  return `link-${link.id}`
}

function KeptRow(handle: Handle<{ canKeep: boolean; link: Link }>) {
  return () => {
    let { canKeep, link } = handle.props
    let id = String(link.id)
    return (
      <LinkRow id={linkAnchor(link)}>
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

function OrderedRow(handle: Handle<{ index: number; link: Link; seen: string; total: number }>) {
  return () => {
    let { index, link, seen, total } = handle.props
    return (
      <LinkRow id={linkAnchor(link)}>
        <LinkRowText href={link.url}>{link.label}</LinkRowText>
        <LinkRowActions>
          {/* Updated in place, the page keeps its scroll and the pressed button its focus, so the
              next press moves the same link on; the row's key keeps the button with it, and a
              button at the end stays focusable. */}
          <form
            action={routes.links.move.href({ id: String(link.id) })}
            data-rmx-reset-focus="false"
            data-rmx-reset-scroll="false"
            method="post"
            mix={inlineFormStyle}
          >
            <CsrfField />
            <input name="seen" type="hidden" value={seen} />
            <OrderButton
              direction="up"
              isAtEnd={index === 0}
              label={moveUpLabel(link.label)}
              name="direction"
              value="up"
            />
            <OrderButton
              direction="down"
              isAtEnd={index === total - 1}
              label={moveDownLabel(link.label)}
              name="direction"
              value="down"
            />
          </form>
        </LinkRowActions>
      </LinkRow>
    )
  }
}

function GroupSection(handle: Handle<{ group: LinkGroup; isOrdering: boolean }>) {
  return () => {
    let { group, isOrdering } = handle.props
    let { canKeep, key, links } = group
    let seen = links.map(({ id }) => id).join(',')

    return (
      <DetailSection id={`section-${key}`} titleId={`section-${key}-title`}>
        <DetailSectionHead>
          <DetailSectionTitle>
            {isOrdering ? orderingTitle(group.name) : group.name}
          </DetailSectionTitle>
          {canKeep ? (
            <DetailSectionActions>
              {isOrdering ? (
                <ButtonLink
                  href={`${routes.links.index.href()}#section-${key}`}
                  size="sm"
                  variant="outline"
                >
                  Hotovo
                </ButtonLink>
              ) : (
                <span mix={actionsStyle}>
                  {links.length > 1 ? (
                    <ButtonLink
                      href={`${routes.links.index.href()}?order=${key}#section-${key}`}
                      size="sm"
                      variant="ghost"
                    >
                      Seřadit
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
        ) : (
          <ListBox>
            {links.map((link, index) =>
              isOrdering ? (
                <OrderedRow index={index} link={link} seen={seen} total={links.length} />
              ) : (
                <KeptRow canKeep={canKeep} link={link} />
              ),
            )}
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
    let { dialog, groups, orderKey, person, toast } = handle.props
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
              <GroupSection group={group} isOrdering={group.canKeep && group.key === orderKey} />
            ))}
          </div>
        </Layout>
        {dialog === undefined ? null : <LinkDialog question={dialog} />}
      </Document>
    )
  }
}
