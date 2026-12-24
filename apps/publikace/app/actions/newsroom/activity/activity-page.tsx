import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { MarkedInView } from '@vednemesicnik/ui/public/marked-in-view/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { Pagination } from '@vednemesicnik/ui/public/pagination/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { StateFilter } from '@vednemesicnik/ui/public/state-filter/component.tsx'
import {
  ACTIVITY_FILTERS,
  type ActivityFilter,
  type ActivityListView,
} from '../../../domain/activity-list.ts'
import {
  ACTIVITY_FILTER_LABELS,
  ACTIVITY_LEAD,
  ACTIVITY_TITLE,
  EMPTY_FILTERS,
  filterNotes,
  NOT_ASKED_YET,
  OPEN_ROSTER_LABEL,
  roundsLine,
} from '../../../domain/activity-overview-text.ts'
import { ROSTER_TITLE } from '../../../domain/roster-list.ts'
import { routes } from '../../../routes.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import type { PanelPerson } from '../../../ui/panel/component.tsx'
import type { ToastMessage } from '../../../ui/toast/component.tsx'
import { Document } from '../../document.tsx'
import type { DriveStatus } from '../../issues/overview-page.tsx'
import { activityHref } from './activity-address.ts'
import { ActivityRows } from './activity-rows.tsx'

/** The round that runs under one filter. */
export type ActivityPageRound = {
  beginsOn: Temporal.PlainDate
  filter: ActivityFilter
  list: ActivityListView
  today: Temporal.PlainDate
}

export type ActivityPageProps = {
  /** Whose answer was just taken back, on the tint of a change until the next load. */
  changedId: string | null
  driveAccount: { expectedEmail: string; status: DriveStatus }
  /** Whose name has the focus: the person just changed, or whoever took their place. */
  focusedId: string | null
  isHeadingFocused: boolean
  /** `null` before the first round (`18e`). */
  overview: ActivityPageRound | null
  person: PanelPerson
  toasts: readonly ToastMessage[]
}

const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

const roundsStyle = css({
  color: 'var(--text-primary)',
  fontSize: '14px',
  fontVariantNumeric: 'tabular-nums',
  lineHeight: 1.5,
  margin: 0,
})

/* The drawing's `.intro`. */
const notesStyle = css({
  color: 'var(--text-secondary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: '14px',
  gap: '4px',
  lineHeight: 1.5,
  maxWidth: 'var(--detail-main-width)',
  textWrap: 'pretty',

  '& > p': { margin: 0 },
})

function RoundList(
  handle: Handle<Pick<ActivityPageProps, 'changedId' | 'focusedId'> & ActivityPageRound>,
) {
  return () => {
    let { beginsOn, changedId, filter, focusedId, list, today } = handle.props
    let { counts, page, pages, shown, urgent } = list
    let empty = EMPTY_FILTERS[filter]
    return (
      <>
        <div>
          <StateFilter
            items={ACTIVITY_FILTERS.map((item) => ({
              count: counts[item],
              href: activityHref({ filter: item, page: 1 }),
              isActive: item === filter,
              isWaiting: urgent.includes(item),
              label: ACTIVITY_FILTER_LABELS[item],
            }))}
            label="Stav"
          />
        </div>
        {shown.length === 0 ? (
          <EmptyState>
            <EmptyStateTitle>{empty.title}</EmptyStateTitle>
            {empty.text === null ? null : <EmptyStateText>{empty.text}</EmptyStateText>}
          </EmptyState>
        ) : (
          <>
            <div mix={notesStyle}>
              {filterNotes(filter, beginsOn).map((note) => (
                <p>{note}</p>
              ))}
            </div>
            <ActivityRows
              changedId={changedId}
              current={beginsOn}
              focusedId={focusedId}
              shown={shown}
              today={today}
              view={{ filter, page }}
            />
            <Pagination
              current={page}
              hrefOf={(number) => activityHref({ filter, page: number })}
              pages={pages}
              size="sm"
            />
          </>
        )}
      </>
    )
  }
}

/**
 * `/newsroom/activity`: who goes on with Vedneměsíčník, in five filters that open on those an answer
 * is waited for (`18a`–`18c`), and the page before the first round (`18e`).
 */
export function ActivityPage(handle: Handle<ActivityPageProps>) {
  return () => {
    let { changedId, driveAccount, focusedId, isHeadingFocused, overview, person, toasts } =
      handle.props
    let rosterHref = routes.newsroom.index.href()
    return (
      <Document title={ACTIVITY_TITLE}>
        <Layout
          active="newsroom"
          driveAccount={driveAccount}
          person={person}
          title={ACTIVITY_TITLE}
          toasts={toasts}
        >
          <div mix={headStyle}>
            <ParentLink href={rosterHref}>{ROSTER_TITLE}</ParentLink>
            <ListHeader>
              <PageTitle isFocused={isHeadingFocused}>{ACTIVITY_TITLE}</PageTitle>
            </ListHeader>
            <PageLead>{ACTIVITY_LEAD}</PageLead>
            {overview === null ? null : <p mix={roundsStyle}>{roundsLine(overview.beginsOn)}</p>}
          </div>
          {overview === null ? (
            <EmptyState>
              <EmptyStateTitle>{NOT_ASKED_YET.title}</EmptyStateTitle>
              <EmptyStateText>{NOT_ASKED_YET.text}</EmptyStateText>
              <ButtonLink href={rosterHref} size="sm" variant="outline">
                {OPEN_ROSTER_LABEL}
              </ButtonLink>
            </EmptyState>
          ) : (
            <RoundList {...overview} changedId={changedId} focusedId={focusedId} />
          )}
          <MarkedInView />
        </Layout>
      </Document>
    )
  }
}
