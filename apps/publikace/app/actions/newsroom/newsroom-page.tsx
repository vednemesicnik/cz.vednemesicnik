import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { ActionMenu, type ActionMenuItem } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { ListHeaderAction } from '@vednemesicnik/ui/public/list-header-action/component.tsx'
import { MarkedInView } from '@vednemesicnik/ui/public/marked-in-view/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { Pagination } from '@vednemesicnik/ui/public/pagination/component.tsx'
import { SearchField } from '@vednemesicnik/ui/public/search-field/component.tsx'
import { SEARCH_WHILE_TYPING_MARK } from '@vednemesicnik/ui/public/search-form.ts'
import { StateFilter } from '@vednemesicnik/ui/public/state-filter/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableActionsHeader } from '@vednemesicnik/ui/public/table-actions-header/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import type { WarnedPerson } from '../../domain/activity-list.ts'
import { activityWarning, SHOW_ACTIVITY_LABEL } from '../../domain/activity-overview-text.ts'
import { MANAGE_ROLES_LABEL } from '../../domain/role-list.ts'
import {
  ADD_PERSON_LABEL,
  EDITORIAL_BOARD_URL,
  emptyFilter,
  type EmptyRoster,
  type EmptyRosterAction,
  emptyRoster,
  FILTER_LABELS,
  FILTERS,
  ROSTER_LEAD,
  ROSTER_MENU_LABEL,
  ROSTER_TITLE,
  SEARCH_LABEL,
  SEARCH_PLACEHOLDER,
  searchResultText,
  SINCE_LABELS,
  TABLE_LABELS,
} from '../../domain/roster-list.ts'
import type { RosterState, RosterView } from '../../domain/roster.ts'
import type { SuggestionsView } from '../../domain/suggestions.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import type { PanelPerson } from '../../ui/panel/component.tsx'
import type { ToastMessage } from '../../ui/toast/component.tsx'
import { Document } from '../document.tsx'
import type { DriveStatus } from '../issues/overview-page.tsx'
import { AssignDialog, type AssignDialogView } from './assign-dialog.tsx'
import { listHref, type ListView, withView } from './list-address.ts'
import {
  type PersonDialogView,
  PersonFormDialog,
  RemovePersonDialog,
  type RemovePersonView,
} from './person-dialogs.tsx'
import { COLUMNS, PersonRow, PhoneRow } from './person-rows.tsx'
import { SuggestionQueue } from './suggestion-queue.tsx'

export type NewsroomDialog =
  | ({ kind: 'assign' } & AssignDialogView)
  | ({ kind: 'form' } & PersonDialogView)
  | ({ kind: 'remove' } & RemovePersonView)

export type NewsroomPageProps = {
  /** The person just changed, on the tint of a change until the next load. */
  changedId: string | null
  dialog?: NewsroomDialog
  driveAccount: { expectedEmail: string; status: DriveStatus }
  /** Whose name has the focus: the person just changed, or whoever took their place (`16y`). */
  focusedId: string | null
  /** Whether the roster has anybody at all, whatever the filter and the search show. */
  hasPeople: boolean
  /** Whether there is any role, without which nobody can be added or is proposed. */
  hasRoles: boolean
  /** Whether anybody is proposed, whatever the search shows. */
  hasSuggestions: boolean
  isHeadingFocused: boolean
  person: PanelPerson & { isAdmin: boolean }
  roster: RosterView
  /** When the proposal still shown was dismissed, for its _Vrátit_ (`16r`). */
  settledAt: Temporal.Instant | null
  suggestions: SuggestionsView
  toasts: readonly ToastMessage[]
  view: ListView
  /** Whom only an answer to the activity question keeps in the newsroom (`18f`). */
  warned: readonly WarnedPerson[]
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
const searchFieldStyle = css({ flex: '1 1 240px', maxWidth: '420px', minWidth: 0 })

function emptyHref(action: EmptyRosterAction['action'], view: ListView): string {
  switch (action) {
    case 'add':
      return withView(routes.newsroom.new.href(), view)
    case 'add-role':
      return routes.newsroom.roles.new.href()
    case 'clear-search':
      return listHref({ ...view, page: 1, query: '' })
    case 'settings':
      return routes.settings.index.href()
    case 'show-former':
      return listHref({ ...view, page: 1, state: 'former' })
    case 'show-newsroom':
      return listHref({ ...view, page: 1, state: 'newsroom' })
    case 'show-suggested':
      return listHref({ ...view, page: 1, state: 'suggested' })
  }
}

const emptyActionsStyle = css({ display: 'flex', flexWrap: 'wrap', gap: '8px' })

function Empty(handle: Handle<{ empty: EmptyRoster; view: ListView }>) {
  return () => {
    let { empty, view } = handle.props
    return (
      <EmptyState>
        <EmptyStateTitle>{empty.title}</EmptyStateTitle>
        {empty.text === null ? null : <EmptyStateText>{empty.text}</EmptyStateText>}
        {empty.actions.length === 0 ? null : (
          <div mix={emptyActionsStyle}>
            {empty.actions.map(({ action, label }) => (
              <ButtonLink href={emptyHref(action, view)} size="sm" variant="outline">
                {label}
              </ButtonLink>
            ))}
          </div>
        )}
      </EmptyState>
    )
  }
}

function PeopleTable(
  handle: Handle<Pick<NewsroomPageProps, 'changedId' | 'focusedId' | 'person' | 'roster' | 'view'>>,
) {
  return () => {
    let {
      changedId,
      focusedId,
      person: { isAdmin },
      roster: { page, pages, shown },
      view,
    } = handle.props
    let state: RosterState = view.state === 'former' ? 'former' : 'newsroom'
    return (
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
                isFocused={person.id === focusedId}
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
              isFocused={person.id === focusedId}
              person={person}
              view={view}
            />
          ))}
        </div>
        <Pagination
          current={page}
          hrefOf={(number) => listHref({ ...view, page: number })}
          pages={pages}
          size="sm"
        />
      </>
    )
  }
}

type RosterListProps = Pick<
  NewsroomPageProps,
  | 'changedId'
  | 'focusedId'
  | 'hasPeople'
  | 'hasRoles'
  | 'person'
  | 'roster'
  | 'settledAt'
  | 'suggestions'
  | 'view'
>

/** The search, the filter and what they show: the people of a state (`16a`), or the proposals (`16l`). */
function RosterList(handle: Handle<RosterListProps>) {
  return () => {
    let {
      changedId,
      focusedId,
      hasPeople,
      hasRoles,
      person,
      roster,
      settledAt,
      suggestions,
      view,
    } = handle.props
    let { query, state } = view
    let counts = { ...roster.counts, suggested: suggestions.count }
    let shownCount = state === 'suggested' ? suggestions.shown.length : roster.shown.length
    return (
      <>
        <div mix={filtersStyle}>
          <form
            action={routes.newsroom.index.href()}
            method="get"
            mix={searchFormStyle}
            {...SEARCH_WHILE_TYPING_MARK}
          >
            <div mix={searchFieldStyle}>
              <SearchField
                label={SEARCH_LABEL}
                name="q"
                placeholder={SEARCH_PLACEHOLDER}
                query={query}
                resultText={searchResultText(state, query, counts)}
              />
            </div>
            {/* After the field: before it, a change of the filter would draw the field anew. */}
            {state === 'newsroom' ? null : <input name="state" type="hidden" value={state} />}
          </form>
          <div>
            <StateFilter
              items={FILTERS.filter((item) => hasRoles || item !== 'suggested').map((item) => ({
                count: counts[item],
                href: listHref({ page: 1, query, state: item }),
                isActive: item === state,
                isWaiting: item === 'suggested',
                label: FILTER_LABELS[item],
              }))}
              label="Stav"
            />
          </div>
        </div>
        {shownCount === 0 ? (
          <Empty
            empty={
              /* A roster without people, whose filters stand only for the proposals (`16n`). */
              hasPeople || state === 'suggested' || query !== ''
                ? emptyFilter(state, query, counts)
                : emptyRoster({ hasRoles: true, hasSuggestions: true, isAdmin: person.isAdmin })
            }
            view={view}
          />
        ) : state === 'suggested' ? (
          <SuggestionQueue settledAt={settledAt} shown={suggestions.shown} view={view} />
        ) : (
          <PeopleTable
            changedId={changedId}
            focusedId={focusedId}
            person={person}
            roster={roster}
            view={view}
          />
        )}
      </>
    )
  }
}

/** Over every filter and search, so whoever comes for something else meets it too (`18f`). */
function ActivityWarning(handle: Handle<{ warned: readonly WarnedPerson[] }>) {
  return () => {
    let { text, title } = activityWarning(handle.props.warned)
    return (
      <Callout tone="warning">
        <CalloutTitle>{title}</CalloutTitle>
        {text}
        <CalloutActions>
          <ButtonLink href={routes.newsroom.activity.index.href()} size="sm" variant="outline">
            {SHOW_ACTIVITY_LABEL}
          </ButtonLink>
        </CalloutActions>
      </Callout>
    )
  }
}

/** The page's „⋯“: who goes on for everybody (`18f`), the roles for an administrator (`17a`). */
function menuItems({
  hasPeople,
  hasRoles,
  isAdmin,
}: Record<'hasPeople' | 'hasRoles' | 'isAdmin', boolean>): ActionMenuItem[] {
  return [
    ...(hasPeople
      ? [
          {
            href: routes.newsroom.activity.index.href(),
            isSameTab: true,
            label: SHOW_ACTIVITY_LABEL,
          },
        ]
      : []),
    ...(isAdmin && (hasPeople || hasRoles)
      ? [{ href: routes.newsroom.roles.index.href(), isSameTab: true, label: MANAGE_ROLES_LABEL }]
      : []),
  ]
}

/**
 * `/newsroom`: the people of the newsroom and those outside it (`16a`, `16b`), an empty roster and
 * a search that finds nobody (`16c`), the proposals (`16l`), the phone (`16d`), and the dialogs over
 * it at addresses of their own. The people stand twenty a page, and a change leads back to the
 * person or to whoever took their place, in sight (`16y`).
 */
export function NewsroomPage(handle: Handle<NewsroomPageProps>) {
  return () => {
    let {
      changedId,
      dialog,
      driveAccount,
      focusedId,
      hasPeople,
      hasRoles,
      hasSuggestions,
      isHeadingFocused,
      person,
      roster,
      settledAt,
      suggestions,
      toasts,
      view,
      warned,
    } = handle.props
    /* Over an empty roster the empty state offers the next step: the first role, without which the
       form of a person could not be saved, then the first person. */
    let canAdd = hasPeople && hasRoles
    let menu = menuItems({ hasPeople, hasRoles, isAdmin: person.isAdmin })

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
              {canAdd || menu.length > 0 ? (
                <ListHeaderAction>
                  {canAdd ? (
                    <ButtonLink href={withView(routes.newsroom.new.href(), view)}>
                      {ADD_PERSON_LABEL}
                    </ButtonLink>
                  ) : null}
                  {menu.length > 0 ? <ActionMenu items={menu} label={ROSTER_MENU_LABEL} /> : null}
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
          {warned.length > 0 ? <ActivityWarning warned={warned} /> : null}
          {hasPeople || hasSuggestions ? (
            <RosterList
              changedId={changedId}
              focusedId={focusedId}
              hasPeople={hasPeople}
              hasRoles={hasRoles}
              person={person}
              roster={roster}
              settledAt={settledAt}
              suggestions={suggestions}
              view={view}
            />
          ) : (
            <Empty
              empty={emptyRoster({ hasRoles, hasSuggestions: false, isAdmin: person.isAdmin })}
              view={view}
            />
          )}
          <MarkedInView />
        </Layout>
        {dialog === undefined ? null : dialog.kind === 'form' ? (
          <PersonFormDialog view={dialog} />
        ) : dialog.kind === 'assign' ? (
          <AssignDialog view={dialog} />
        ) : (
          <RemovePersonDialog view={dialog} />
        )}
      </Document>
    )
  }
}
