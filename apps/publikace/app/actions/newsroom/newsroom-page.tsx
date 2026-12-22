import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import { ActionMenu, type ActionMenuItem } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { ListHeaderAction } from '@vednemesicnik/ui/public/list-header-action/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { StateFilter } from '@vednemesicnik/ui/public/state-filter/component.tsx'
import { Table } from '@vednemesicnik/ui/public/table/component.tsx'
import { TableActionsHeader } from '@vednemesicnik/ui/public/table-actions-header/component.tsx'
import { TableRow } from '@vednemesicnik/ui/public/table-row/component.tsx'
import { TableRowTitle } from '@vednemesicnik/ui/public/table-row-title/component.tsx'
import { TabularFigure } from '@vednemesicnik/ui/public/tabular-figure/component.tsx'
import {
  ADD_PERSON_LABEL,
  EDIT_PERSON_LABEL,
  emptyFilter,
  type EmptyRoster,
  emptyRoster,
  IMPORT_PEOPLE_LABEL,
  LEAVE_LABELS,
  NO_EMAILS,
  NO_ROLES,
  personMenuLabel,
  REMOVE_PERSON_LABEL,
  ROSTER_LEAD,
  ROSTER_MENU_LABEL,
  ROSTER_TITLE,
  SEARCH_LABEL,
  SEARCH_PLACEHOLDER,
  SINCE_LABELS,
  STATE_LABELS,
  TABLE_LABELS,
  UNKNOWN_DAY,
} from '../../domain/roster-list.ts'
import {
  type RosterPerson,
  type RosterState,
  type RosterView,
  stateOf,
} from '../../domain/roster.ts'
import { formatPlainDate } from '../../domain/time.ts'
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

/* The drawing's tracks (`16a`); with three gaps of 12 px and the row's 2 × 8 px their minimums
   fit beside the panel in a 1024 px window. */
const COLUMNS = 'minmax(240px, 1.4fr) minmax(200px, 1fr) 120px 44px'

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

const quietStyle = css({ color: 'var(--text-tertiary)' })

const rolesStyle = css({ minWidth: 0, overflowWrap: 'anywhere' })

/* Each address on a line of its own, as far from the next as the first is from the name. */
const emailsStyle = css({ display: 'flex', flexDirection: 'column', gap: '3px' })

const phoneRowStyle = css({
  alignItems: 'start',
  borderBottom: '1px solid var(--border)',
  display: 'grid',
  fontSize: '14px',
  gap: '12px',
  gridTemplateColumns: 'minmax(0, 1fr) 44px',
  lineHeight: 1.45,
  padding: '14px 0',

  '&:first-child': { borderTop: '1px solid var(--border)' },
  '&[data-changed]': { backgroundColor: 'var(--bg-accent)' },
})

const phonePersonStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '3px',
  minWidth: 0,
  overflowWrap: 'anywhere',
})

const phoneNameStyle = css({
  color: 'var(--text-primary)',
  fontWeight: 600,
  textDecoration: 'none',
})

const phoneEmailsStyle = css({ color: 'var(--text-secondary)', fontSize: 'var(--font-size-xs)' })

function editHref(person: RosterPerson, view: ListView): string {
  return withView(routes.newsroom.askEdit.href({ id: person.id }), view)
}

/** The „⋯“ of a row (`16b`): the form, the other state at once, and the erasure for administrators. */
function personItems(person: RosterPerson, view: ListView, isAdmin: boolean): ActionMenuItem[] {
  let state = stateOf(person)
  let ids = { id: person.id }
  let items: ActionMenuItem[] = [
    { href: editHref(person, view), isSameTab: true, label: EDIT_PERSON_LABEL },
    {
      action: withView(routes.newsroom.setState.href(ids), view),
      csrfToken: getCsrfToken(getContext()),
      fields: { to: state === 'newsroom' ? 'former' : 'newsroom' },
      label: LEAVE_LABELS[state],
    },
  ]
  if (!isAdmin) return items
  return [
    ...items,
    { isSeparator: true },
    {
      href: withView(routes.newsroom.askRemove.href(ids), view),
      isSameTab: true,
      label: REMOVE_PERSON_LABEL,
      tone: 'danger',
    },
  ]
}

function rolesText(person: RosterPerson): string | null {
  return person.roles.length === 0 ? null : person.roles.map(({ name }) => name).join(', ')
}

function Emails(handle: Handle<{ emails: readonly string[] }>) {
  return () => {
    let { emails } = handle.props
    if (emails.length === 0) return <span mix={quietStyle}>{NO_EMAILS}</span>
    return (
      <span mix={emailsStyle}>
        {emails.map((email) => (
          <EmailAddress email={email} />
        ))}
      </span>
    )
  }
}

type PersonRowProps = {
  isAdmin: boolean
  isChanged: boolean
  person: RosterPerson
  view: ListView
}

function PersonRow(handle: Handle<PersonRowProps & { isLast: boolean }>) {
  return () => {
    let { isAdmin, isChanged, isLast, person, view } = handle.props
    let roles = rolesText(person)
    let since = person.isInNewsroom ? person.joinedOn : person.leftOn
    return (
      <TableRow columns={COLUMNS} isChanged={isChanged} isLast={isLast}>
        <TableRowTitle
          href={editHref(person, view)}
          sub={<Emails emails={person.emails} />}
          title={person.name}
        />
        {roles === null ? (
          <span mix={quietStyle} role="cell">
            {NO_ROLES}
          </span>
        ) : (
          <span mix={rolesStyle} role="cell">
            {roles}
          </span>
        )}
        {since === null ? (
          <span mix={quietStyle} role="cell">
            {UNKNOWN_DAY}
          </span>
        ) : (
          <TabularFigure role="cell">{formatPlainDate(since)}</TabularFigure>
        )}
        <span role="cell">
          <ActionMenu
            items={personItems(person, view, isAdmin)}
            label={personMenuLabel(person.name)}
          />
        </span>
      </TableRow>
    )
  }
}

/** `16d`: the name, the roles and the addresses; the date is in the form. */
function PhoneRow(handle: Handle<PersonRowProps>) {
  return () => {
    let { isAdmin, isChanged, person, view } = handle.props
    let roles = rolesText(person)
    return (
      <div data-changed={isChanged ? '' : undefined} mix={phoneRowStyle}>
        <div mix={phonePersonStyle}>
          <a href={editHref(person, view)} mix={phoneNameStyle}>
            {person.name}
          </a>
          {roles === null ? <span mix={quietStyle}>{NO_ROLES}</span> : <span>{roles}</span>}
          <span mix={phoneEmailsStyle}>
            <Emails emails={person.emails} />
          </span>
        </div>
        <ActionMenu
          items={personItems(person, view, isAdmin)}
          label={personMenuLabel(person.name)}
        />
      </div>
    )
  }
}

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
            {hasPeople ? <PageLead>{ROSTER_LEAD}</PageLead> : null}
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
