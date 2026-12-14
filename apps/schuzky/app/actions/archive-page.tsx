import type { Handle } from 'remix/component'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { Pagination } from '@vednemesicnik/ui/public/pagination/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { OverviewEntry } from '../domain/overview.ts'
import type { SignedInUser } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { Layout } from '../ui/layout/component.tsx'
import { MeetingRow } from '../ui/meeting-row/component.tsx'
import { MeetingRows } from '../ui/meeting-rows/component.tsx'
import { Document } from './document.tsx'

/* The archive's title is the panel item's word for word, so the reader knows where they are
   (`11d`). */
export const ARCHIVE_TITLE = 'Proběhlé a zrušené'
/* `11e`: the archive fills by itself, so the sentence says when, and offers no step. */
const EMPTY_TITLE = tied`Žádné proběhlé ani zrušené schůzky`
const EMPTY_TEXT = tied`Schůzka se sem přesune, až proběhne nebo až bude zrušená. Zůstane tu 12 měsíců.`

export type ArchivePageProps = {
  entries: readonly OverviewEntry[]
  page: number
  pages: number
  user: SignedInUser
}

/** The address of one page of the archive: the first without `?page=`. */
export function archivePageHref(page: number): string {
  let base = routes.archive.href()
  return page === 1 ? base : `${base}?page=${page}`
}

/**
 * `/past` (`11d`): the meetings that took place or were cancelled, newest first, read only, with
 * the pagination under the last row when there is more than one page; with none, `11e`.
 */
export function ArchivePage(handle: Handle<ArchivePageProps>) {
  return () => {
    let { entries, page, pages, user } = handle.props

    return (
      <Document title={ARCHIVE_TITLE}>
        <Layout active="archive" title={ARCHIVE_TITLE} user={user}>
          <PageTitle>{ARCHIVE_TITLE}</PageTitle>
          {entries.length === 0 ? (
            <EmptyState>
              <EmptyStateTitle>{EMPTY_TITLE}</EmptyStateTitle>
              <EmptyStateText>{EMPTY_TEXT}</EmptyStateText>
            </EmptyState>
          ) : (
            <>
              <MeetingRows>
                {entries.map((entry) => (
                  <MeetingRow
                    detail={entry.status.detail}
                    href={routes.meetings.show.href({ key: entry.key })}
                    line={entry.line}
                    note={entry.note}
                    phoneLine={entry.phoneLine}
                    status={entry.status}
                    title={entry.title}
                  />
                ))}
              </MeetingRows>
              <Pagination current={page} hrefOf={archivePageHref} pages={pages} size="sm" />
            </>
          )}
        </Layout>
      </Document>
    )
  }
}
