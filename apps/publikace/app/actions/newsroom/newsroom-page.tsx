import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { ActionMenu } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { ListHeaderAction } from '@vednemesicnik/ui/public/list-header-action/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { StateFilter } from '@vednemesicnik/ui/public/state-filter/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableActionsHeader } from '@vednemesicnik/ui/public/table-actions-header/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import {
  ADD_PERSON_LABEL,
  EDITORIAL_BOARD_URL,
  emptyFilter,
  type EmptyRoster,
  emptyRoster,
  IMPORT_PEOPLE_LABEL,
  ROSTER_LEAD,
  ROSTER_MENU_LABEL,
  ROSTER_TITLE,
  SEARCH_LABEL,
  SEARCH_PLACEHOLDER,
  SINCE_LABELS,
  STATE_LABELS,
  TABLE_LABELS,
} from '../../domain/roster-list.ts'
import type { RosterState, RosterView } from '../../domain/roster.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import type { PanelPerson } from '../../ui/panel/component.tsx'
import type { ToastMessage } from '../../ui/toast/component.tsx'
import { Document } from '../document.tsx'
import type { DriveStatus } from '../issues/overview-page.tsx'
import { listHref, type ListView, withView } from './list-address.ts'
import {
  type PersonDialogView,
  PersonFormDialog,
  RemovePersonDialog,
  type RemovePersonView,
} from './person-dialogs.tsx'
import { COLUMNS, PersonRow, PhoneRow } from './person-rows.tsx'
import { SearchField } from './public/search-field.tsx'

export type NewsroomDialog =
  | ({ kind: 'form' } & PersonDialogView)
  | ({ kind: 'remove' } & RemovePersonView)

export type NewsroomPageProps = {
  /** The person just changed, on the tint of a change until the next load. */
  changedId: string | null
  dialog?: NewsroomDialog
  driveAccount: { expectedEmail: string; status: DriveStatus }
  /** Whether the roster has anybody at all, whatever the filter and the search show. */
  hasPeople: boolean
  /** Whether the import brought the roles, without which nobody can be added. */
  hasRoles: boolean
  isHeadingFocused: boolean
  person: PanelPerson & { isAdmin: boolean }
  roster: RosterView
  toasts: readonly ToastMessage[]
  view: ListView
}

const PHONE = '@media (max-width: 767.98px)'

/* Both on wrappers: two `css()` classes on one element rank by which the page inserted first,
   so on the table itself `Table`'s own `display` could win. */
const desktopOnlyStyle = css({ [PHONE]: { display: 'none' } })
const phoneOnlyStyle = css({ display: 'none', [PHONE]: { display: 'block' } })

const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

const filtersStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
})

/* `contents`, so the field and the filter share one row, though only the field is sent. */
const searchFormStyle = css({ display: 'contents' })

function emptyHref(action: EmptyRoster['action'], view: ListView): string {
  switch (action) {
    case 'add':
      return withView(routes.newsroom.new.href(), view)
    case 'clear-search':
      return listHref({ ...view, query: '' })
    case 'import':
      return routes.newsroom.askImport.href()
    case 'settings':
      return routes.settings.index.href()
    case 'show-former':
      return listHref({ ...view, state: 'former' })
    case 'show-newsroom':
      return listHref({ ...view, state: 'newsroom' })
  }
}

function Empty(handle: Handle<{ empty: EmptyRoster; view: ListView }>) {
  return () => {
    let { empty, view } = handle.props
    return (
      <EmptyState>
        <EmptyStateTitle>{empty.title}</EmptyStateTitle>
        {empty.text === null ? null : <EmptyStateText>{empty.text}</EmptyStateText>}
        <ButtonLink href={emptyHref(empty.action, view)} size="sm" variant="outline">
          {empty.label}
        </ButtonLink>
      </EmptyState>
    )
  }
}

const STATES: readonly RosterState[] = ['newsroom', 'former']

function PeopleList(
  handle: Handle<Pick<NewsroomPageProps, 'changedId' | 'person' | 'roster' | 'view'>>,
) {
  return () => {
    let {
      changedId,
      person: { isAdmin },
      roster: { counts, shown },
      view,
    } = handle.props
    let { query, state } = view
    return (
      <>
        <div mix={filtersStyle}>
          <form action={routes.newsroom.index.href()} method="get" mix={searchFormStyle}>
            {state === 'former' ? <input name="state" type="hidden" value={state} /> : null}
            <SearchField label={SEARCH_LABEL} placeholder={SEARCH_PLACEHOLDER} query={query} />
          </form>
          <div>
            <StateFilter
              items={STATES.map((item) => ({
                count: counts[item],
                href: listHref({ query, state: item }),
                isActive: item === state,
                label: STATE_LABELS[item],
              }))}
              label="Stav"
            />
          </div>
        </div>
        {shown.length === 0 ? (
          <Empty empty={emptyFilter(state, query, counts)} view={view} />
        ) : (
          <>
            <div mix={desktopOnlyStyle}>
              <Table label={TABLE_LABELS[state]}>
                <TableRow columns={COLUMNS} isHead>
                  <span role="columnheader">Jméno</span>
                  <span role="columnheader">Role</span>
                  <span role="columnheader">{SINCE_LABELS[state]}</span>
                  <TableActionsHeader />
                </TableRow>
                {shown.map((person, index) => (
                  <PersonRow
                    isAdmin={isAdmin}
                    isChanged={person.id === changedId}
                    isLast={index === shown.length - 1}
                    person={person}
                    view={view}
                  />
                ))}
              </Table>
            </div>
            <div mix={phoneOnlyStyle}>
              {shown.map((person) => (
                <PhoneRow
                  isAdmin={isAdmin}
                  isChanged={person.id === changedId}
                  person={person}
                  view={view}
                />
              ))}
            </div>
          </>
        )}
      </>
    )
  }
}

/**
 * `/newsroom`: the people of the newsroom and those outside it (`16a`, `16b`), an empty roster and
 * a search that finds nobody (`16c`), the phone (`16d`), and the dialogs over it at addresses of
 * their own. Everybody on one page: an editor goes through the whole newsroom at once.
 */
export function NewsroomPage(handle: Handle<NewsroomPageProps>) {
  return () => {
    let {
      changedId,
      dialog,
      driveAccount,
      hasPeople,
      hasRoles,
      isHeadingFocused,
      person,
      roster,
      toasts,
      view,
    } = handle.props

    return (
      <Document title={ROSTER_TITLE}>
        <Layout
          active="newsroom"
          driveAccount={driveAccount}
          isInert={dialog !== undefined}
          person={person}
          title={ROSTER_TITLE}
          toasts={toasts}
        >
          <div mix={headStyle}>
            <ListHeader>
              <PageTitle isFocused={isHeadingFocused}>{ROSTER_TITLE}</PageTitle>
              {/* Over an empty roster the empty state offers the next step: the import until there are
                  roles, without which the form could not be saved, then the first person. */}
              {hasRoles && (hasPeople || person.isAdmin) ? (
                <ListHeaderAction>
                  {hasPeople ? (
                    <ButtonLink href={withView(routes.newsroom.new.href(), view)}>
                      {ADD_PERSON_LABEL}
                    </ButtonLink>
                  ) : null}
                  {person.isAdmin ? (
                    <ActionMenu
                      items={[
                        {
                          href: routes.newsroom.askImport.href(),
                          isSameTab: true,
                          label: IMPORT_PEOPLE_LABEL,
                        },
                      ]}
                      label={ROSTER_MENU_LABEL}
                    />
                  ) : null}
                </ListHeaderAction>
              ) : null}
            </ListHeader>
            {hasPeople ? (
              <PageLead>
                {ROSTER_LEAD.before}
                <Link href={EDITORIAL_BOARD_URL} rel="noopener" target="_blank">
                  {ROSTER_LEAD.link}
                  <NewTabMark />
                </Link>
                {ROSTER_LEAD.after}
              </PageLead>
            ) : null}
          </div>
          {hasPeople ? (
            <PeopleList changedId={changedId} person={person} roster={roster} view={view} />
          ) : (
            <Empty empty={emptyRoster({ hasRoles, isAdmin: person.isAdmin })} view={view} />
          )}
        </Layout>
        {dialog === undefined ? null : dialog.kind === 'form' ? (
          <PersonFormDialog view={dialog} />
        ) : (
          <RemovePersonDialog view={dialog} />
        )}
      </Document>
    )
  }
}
