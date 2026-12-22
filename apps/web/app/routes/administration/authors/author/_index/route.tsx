// noinspection JSUnusedGlobalSymbols

import { Fragment, useRef, useState } from 'react'
import { href, useNavigate } from 'react-router'

import { ActionMenu } from '~/components/action-menu'
import { ActionMenuItem } from '~/components/action-menu-item'
import { useAdminDeleteConfirmationDialog } from '~/components/admin/admin-delete-confirmation-dialog'
import { AdminDetailAside } from '~/components/admin/admin-detail-aside'
import { AdminDetailItem } from '~/components/admin/admin-detail-item'
import { AdminDetailItemLabel } from '~/components/admin/admin-detail-item-label'
import { AdminDetailItemValue } from '~/components/admin/admin-detail-item-value'
import { AdminDetailLayout } from '~/components/admin/admin-detail-layout'
import { AdminDetailList } from '~/components/admin/admin-detail-list'
import { AdminDetailMain } from '~/components/admin/admin-detail-main'
import { AdminDetailSection } from '~/components/admin/admin-detail-section'
import { AdminDetailSectionTitle } from '~/components/admin/admin-detail-section-title'
import { AdminPage } from '~/components/admin/admin-page'
import { AdminParagraph } from '~/components/admin/admin-paragraph'
import { BaseLink } from '~/components/base-link'
import { HistoryList } from '~/components/history-list'
import { HistoryListActor } from '~/components/history-list-actor'
import { HistoryListEntry } from '~/components/history-list-entry'
import { HistoryListEvent } from '~/components/history-list-event'
import { HistoryListNote } from '~/components/history-list-note'
import { HistoryListTime } from '~/components/history-list-time'
import { Hyperlink } from '~/components/hyperlink'
import { Link } from '~/components/link'
import { LinkButton } from '~/components/link-button'
import { PageTitle } from '~/components/page-title'
import { StatusTag } from '~/components/status-tag'
import { NEWSROOM_ROSTER_CONFIG } from '~/config/newsroom-roster-config'
import { useAccountEvents } from '~/hooks/use-account-events'
import { useContentEvents } from '~/hooks/use-content-events'
import { RETURN_TO_OPENER_STATE } from '~/utils/return-to-opener-state'
import { getAuthorRoleLabel } from '~/utils/role-labels'

import { AuthorAvatar } from '../../components/author-avatar'
import { AuthorDeleteBlockedDialog } from '../../components/author-delete-blocked-dialog'
import { AuthorDeleteConfirmationDialog } from '../../components/author-delete-confirmation-dialog'
import { AUTHOR_CONTENT_SECTION_ID } from '../../utils/author-content-section-id'
import { useAuthorDeleteRefusal } from '../../utils/use-author-delete-refusal'

import styles from './_styles.module.css'
import type { Route } from './+types/route'

const ITEM_TYPE_LABELS = {
  article: 'Článek',
  episode: 'Epizoda',
  issue: 'Číslo',
} as const

export { action } from './_action'
export { loader } from './_loader'
export { meta } from './_meta'

export default function RouteComponent({
  loaderData,
  params,
}: Route.ComponentProps) {
  const {
    author,
    canCreateUser,
    canUpdate,
    contentCounts,
    deleteBlock,
    history,
    mayDelete,
    recentContent,
  } = loaderData
  const { authorId } = params

  const navigate = useNavigate()

  // Content events carry no authors, so every change to a type the page
  // counts reloads it (log 0035).
  useContentEvents()
  useAccountEvents()

  const deleteConfirmationDialogRef = useRef<HTMLDialogElement>(null)
  const [isBlockedDialogOpen, setIsBlockedDialogOpen] = useState(false)
  const deleteFetcherKey = `delete-author-${authorId}`
  const { dismiss, refusal } = useAuthorDeleteRefusal(deleteFetcherKey)

  const { openDialog } = useAdminDeleteConfirmationDialog(
    deleteConfirmationDialogRef,
    {
      action: href('/administration/authors/:authorId', { authorId }),
      key: deleteFetcherKey,
      withRedirect: true,
    },
  )

  const roleLabel = getAuthorRoleLabel(author.role.name)

  return (
    <AdminPage measure={'text'}>
      <div className={styles.header}>
        <div className={styles.identity}>
          <AuthorAvatar
            image={author.image}
            isAssociation={author.isAssociation}
            name={author.name}
            size={56}
          />
          <div className={styles.title}>
            <PageTitle>{author.name}</PageTitle>
            <span className={styles.subtitle}>
              {roleLabel} · vytvořeno {author.createdAt}
            </span>
          </div>
        </div>

        {/* No primary action: an author has no state waiting on a step (28a, 28b). */}
        <div className={styles.actions}>
          <ActionMenu label={'Další akce s autorem'}>
            {canCreateUser && (
              <ActionMenuItem
                onSelect={() =>
                  navigate(
                    `${href('/administration/users/new')}?${new URLSearchParams({ author: authorId })}`,
                    { state: RETURN_TO_OPENER_STATE },
                  )
                }
              >
                Založit účet…
              </ActionMenuItem>
            )}
            {mayDelete && (
              <ActionMenuItem
                danger={true}
                onSelect={
                  deleteBlock.deletable
                    ? openDialog
                    : () => setIsBlockedDialogOpen(true)
                }
              >
                Smazat…
              </ActionMenuItem>
            )}
          </ActionMenu>
          {canUpdate && (
            <LinkButton
              state={RETURN_TO_OPENER_STATE}
              to={href('/administration/authors/:authorId/edit', {
                authorId,
              })}
              variant={'outline'}
            >
              Upravit
            </LinkButton>
          )}
        </div>
      </div>

      {/* Left what the author stands on, right its data and history (28b). */}
      <AdminDetailLayout>
        <AdminDetailMain>
          <AdminDetailSection id={AUTHOR_CONTENT_SECTION_ID}>
            <AdminDetailSectionTitle>Obsah</AdminDetailSectionTitle>
            {contentCounts.length === 0 ? (
              <p className={styles.empty}>Zatím u ničeho nestojí.</p>
            ) : (
              <>
                {/* Only the article count is a link: no other list filters by author (dksfb82t). */}
                <p className={styles.counts}>
                  {contentCounts.map((count, index) => (
                    <Fragment key={count.type}>
                      {index > 0 && <span aria-hidden>·</span>}
                      {count.type === 'articles' ? (
                        <Link
                          to={`${href('/administration/articles')}?${new URLSearchParams({ author: authorId })}`}
                        >
                          {count.label}
                        </Link>
                      ) : (
                        <span>{count.label}</span>
                      )}
                    </Fragment>
                  ))}
                </p>
                {recentContent.length > 0 && (
                  <ul className={styles.items}>
                    {recentContent.map((item) => (
                      <li className={styles.item} key={item.id}>
                        <span className={styles.type}>
                          {ITEM_TYPE_LABELS[item.type]}
                        </span>
                        <BaseLink className={styles.itemLink} to={item.href}>
                          {item.title}
                        </BaseLink>
                        <StatusTag state={item.state} />
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </AdminDetailSection>
        </AdminDetailMain>

        <AdminDetailAside>
          <AdminDetailSection>
            <AdminDetailSectionTitle>Údaje</AdminDetailSectionTitle>
            <AdminDetailList>
              <AdminDetailItem>
                <AdminDetailItemLabel>Autorská role</AdminDetailItemLabel>
                <AdminDetailItemValue>{roleLabel}</AdminDetailItemValue>
              </AdminDetailItem>
              <AdminDetailItem>
                <AdminDetailItemLabel>Účet</AdminDetailItemLabel>
                <AdminDetailItemValue>
                  {author.user === null ? (
                    'Bez účtu'
                  ) : (
                    <Link
                      to={href('/administration/users/:userId', {
                        userId: author.user.id,
                      })}
                    >
                      {author.user.email}
                    </Link>
                  )}
                </AdminDetailItemValue>
              </AdminDetailItem>
              <AdminDetailItem>
                <AdminDetailItemLabel>Bio</AdminDetailItemLabel>
                <AdminDetailItemValue>{author.bio ?? '—'}</AdminDetailItemValue>
              </AdminDetailItem>
            </AdminDetailList>
          </AdminDetailSection>

          {/* Only for an author the newsroom's roster has (28b). */}
          {author.newsroom !== null && (
            <AdminDetailSection>
              <AdminDetailSectionTitle>Redakce</AdminDetailSectionTitle>
              <AdminDetailList>
                <AdminDetailItem>
                  <AdminDetailItemLabel>Stav</AdminDetailItemLabel>
                  <AdminDetailItemValue>
                    {author.newsroom.stateLabel}
                  </AdminDetailItemValue>
                </AdminDetailItem>
                <AdminDetailItem>
                  <AdminDetailItemLabel>Role v redakci</AdminDetailItemLabel>
                  <AdminDetailItemValue>
                    {author.newsroom.roleNames.length > 0
                      ? author.newsroom.roleNames.join(', ')
                      : '—'}
                  </AdminDetailItemValue>
                </AdminDetailItem>
              </AdminDetailList>
              <AdminParagraph className={styles.note}>
                Jméno, stav a role v redakci mění šéfredakce v{' '}
                <Hyperlink href={NEWSROOM_ROSTER_CONFIG.publikaceUrl}>
                  Publikaci
                </Hyperlink>
                . Změny se tu projeví do hodiny.
              </AdminParagraph>
            </AdminDetailSection>
          )}

          {/* An author older than the log, never changed, has none (as 28e). */}
          {history.length > 0 && (
            <AdminDetailSection>
              <AdminDetailSectionTitle>Historie</AdminDetailSectionTitle>
              <HistoryList entries={history}>
                {(entry) => (
                  <HistoryListEntry>
                    <HistoryListEvent>
                      {entry.label}
                      {entry.actorName !== null && (
                        <HistoryListActor>{entry.actorName}</HistoryListActor>
                      )}
                    </HistoryListEvent>
                    <HistoryListTime dateTime={entry.dateTime}>
                      {entry.formattedDateTime}
                    </HistoryListTime>
                    {entry.note && (
                      <HistoryListNote>{entry.note}</HistoryListNote>
                    )}
                  </HistoryListEntry>
                )}
              </HistoryList>
            </AdminDetailSection>
          )}
        </AdminDetailAside>
      </AdminDetailLayout>

      <AuthorDeleteConfirmationDialog
        name={author.name}
        ref={deleteConfirmationDialogRef}
      />

      {/* Opened from the detail, it never offers Zobrazit obsah (dksfb82t). */}
      {(isBlockedDialogOpen || refusal !== null) && (
        <AuthorDeleteBlockedDialog
          block={refusal ?? deleteBlock}
          name={author.name}
          onClose={() => {
            setIsBlockedDialogOpen(false)
            dismiss()
          }}
        />
      )}
    </AdminPage>
  )
}
