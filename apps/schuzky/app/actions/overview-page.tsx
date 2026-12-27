import type { Handle } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { ByWidth } from '@vednemesicnik/ui/public/by-width/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { HeadingCount } from '@vednemesicnik/ui/public/heading-count/component.tsx'
import { ListHeaderAction } from '@vednemesicnik/ui/public/list-header-action/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { RecordList } from '@vednemesicnik/ui/public/record-list/component.tsx'
import { RecordRow } from '@vednemesicnik/ui/public/record-row/component.tsx'
import { RecordRowMeta } from '@vednemesicnik/ui/public/record-row-meta/component.tsx'
import { RecordRowTag } from '@vednemesicnik/ui/public/record-row-tag/component.tsx'
import { RecordRowTitle } from '@vednemesicnik/ui/public/record-row-title/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { GROUP_ORDER, GROUP_TITLES, type OverviewEntry } from '../domain/overview.ts'
import type { SignedInUser } from '../middleware/auth.server.ts'
import { routes } from '../routes.ts'
import { Layout } from '../ui/layout/component.tsx'
import { MeetingGroup } from '../ui/meeting-group/component.tsx'
import { MeetingGroupTitle } from '../ui/meeting-group-title/component.tsx'
import { Document } from './document.tsx'

/* `11b`, copy `vnd8eoj5`. */
const EMPTY_TITLE = 'Žádné aktuální schůzky'
const EMPTY_TEXT = tied`Tady se zobrazí schůzky, na které vás někdo pozve přes váš účet na doméně.`
const EMPTY_ORGANISER_TEXT = tied`Vlastní schůzku založíte tlačítkem Nová schůzka.`

export type OverviewPageProps = {
  /** A member of an organiser group, who gets the way to _Nová schůzka_. */
  canOrganise: boolean
  /** The meetings in the overview, in the order they are listed within a group. */
  entries: readonly OverviewEntry[]
  toast?: PageToast
  user: SignedInUser
}

/**
 * `/`, the signed-in user's meetings (`11a`–`11c`): a group for what waits on them, one for what
 * is still being agreed, one for what is settled, each only when it has a row; with none, the
 * empty state `11b`, whose second sentence is for an organiser alone.
 */
export function OverviewPage(handle: Handle<OverviewPageProps>) {
  return () => {
    let { canOrganise, entries, toast, user } = handle.props

    return (
      <Document>
        <Layout active="meetings" title="Schůzky" toast={toast} user={user}>
          <ListHeader>
            <PageTitle>Schůzky</PageTitle>
            {canOrganise ? (
              <ListHeaderAction>
                <ButtonLink href={routes.meetings.new.href()}>Nová schůzka</ButtonLink>
              </ListHeaderAction>
            ) : null}
          </ListHeader>
          {entries.length === 0 ? (
            <EmptyState>
              <EmptyStateTitle>{EMPTY_TITLE}</EmptyStateTitle>
              <EmptyStateText>
                {canOrganise ? `${EMPTY_TEXT} ${EMPTY_ORGANISER_TEXT}` : EMPTY_TEXT}
              </EmptyStateText>
            </EmptyState>
          ) : (
            GROUP_ORDER.map((group) => {
              let rows = entries.filter((entry) => entry.group === group)
              if (rows.length === 0) return null
              return (
                <MeetingGroup>
                  <MeetingGroupTitle>
                    {GROUP_TITLES[group]}
                    <HeadingCount>{rows.length}</HeadingCount>
                  </MeetingGroupTitle>
                  <RecordList>
                    {rows.map(({ key, line, phoneLine, status, title }) => (
                      <RecordRow href={routes.meetings.show.href({ key })}>
                        <RecordRowTitle>{title}</RecordRowTitle>
                        <RecordRowMeta>
                          <ByWidth narrow={phoneLine} wide={line} />
                        </RecordRowMeta>
                        <RecordRowTag>
                          <StatusTag tone={status.tone}>{status.label}</StatusTag>
                        </RecordRowTag>
                      </RecordRow>
                    ))}
                  </RecordList>
                </MeetingGroup>
              )
            })
          )}
        </Layout>
      </Document>
    )
  }
}
