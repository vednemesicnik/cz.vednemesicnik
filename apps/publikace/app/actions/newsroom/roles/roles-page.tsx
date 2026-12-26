import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import { ActionMenu, type ActionMenuItem } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailSectionActions } from '@vednemesicnik/ui/public/detail-section-actions/component.tsx'
import { DetailSectionHead } from '@vednemesicnik/ui/public/detail-section-head/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { EmptyStateTitle } from '@vednemesicnik/ui/public/empty-state-title/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { HeadingCount } from '@vednemesicnik/ui/public/heading-count/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { ListHeaderAction } from '@vednemesicnik/ui/public/list-header-action/component.tsx'
import { ListHeader } from '@vednemesicnik/ui/public/list-header/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import type { OrderMove } from '@vednemesicnik/ui/public/order-marks.ts'
import { OrderList } from '@vednemesicnik/ui/public/order-list/component.tsx'
import { OrderRowDetail } from '@vednemesicnik/ui/public/order-row-detail/component.tsx'
import { OrderRowEnd } from '@vednemesicnik/ui/public/order-row-end/component.tsx'
import { OrderRowFact } from '@vednemesicnik/ui/public/order-row-fact/component.tsx'
import { OrderRowText } from '@vednemesicnik/ui/public/order-row-text/component.tsx'
import { OrderRowTitle } from '@vednemesicnik/ui/public/order-row-title/component.tsx'
import { OrderRow } from '@vednemesicnik/ui/public/order-row/component.tsx'
import {
  ORDER_DONE_LABEL,
  ORDER_LABEL,
  orderingTitle,
} from '@vednemesicnik/ui/public/order-words.ts'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import {
  EDIT_ROLE_LABEL,
  type HeldRole,
  HOLDER_COUNTS,
  holderCount,
  NO_ROLES_TEXT,
  NO_ROLES_TITLE,
  NOBODY_HAS_IT,
  REMOVE_ROLE_LABEL,
  roleMenuLabel,
  ROLES_LEAD,
  ROLES_LIST_TITLE,
  ROLES_TITLE,
  webLabelLine,
} from '../../../domain/role-list.ts'
import { ADD_ROLE_LABEL, EDITORIAL_BOARD_URL, ROSTER_TITLE } from '../../../domain/roster-list.ts'
import type { RosterState } from '../../../domain/roster.ts'
import { routes } from '../../../routes.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import type { PanelPerson } from '../../../ui/panel/component.tsx'
import type { ToastMessage } from '../../../ui/toast/component.tsx'
import { Document } from '../../document.tsx'
import type { DriveStatus } from '../../issues/overview-page.tsx'
import { listHref } from '../list-address.ts'
import { ORDER_ROLES_HREF, roleAnchor } from './page-context.ts'
import {
  HeldRoleDialog,
  type HeldRoleView,
  RemoveRoleDialog,
  type RemoveRoleView,
  type RoleDialogView,
  RoleFormDialog,
} from './role-dialogs.tsx'
import type { RoleMark } from './role-mark.ts'
import { RolesInOrder } from './roles-in-order.tsx'

export type RolesDialog =
  | ({ kind: 'form' } & RoleDialogView)
  | ({ kind: 'held' } & HeldRoleView)
  | ({ kind: 'remove' } & RemoveRoleView)

export type RolesPageProps = {
  dialog?: RolesDialog
  driveAccount: { expectedEmail: string; status: DriveStatus }
  /** The order mode (`17b`), of two roles at least. */
  isOrdering: boolean
  /** What the previous request changed, for this one load; `null` when it changed nothing. */
  mark: RoleMark | null
  /** The move that brought the page here, for this one load. */
  move: OrderMove | null
  person: PanelPerson
  roles: readonly HeldRole[]
  toasts: readonly ToastMessage[]
}

const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

const listStyle = css({ maxWidth: 'var(--detail-main-width)' })

/** The states whose counts a row shows, each a link to those people in the roster. */
const COUNTED_STATES: readonly RosterState[] = ['newsroom', 'former']

function roleItems(id: string): ActionMenuItem[] {
  return [
    {
      href: routes.newsroom.roles.askEdit.href({ id }),
      isSameTab: true,
      label: EDIT_ROLE_LABEL,
    },
    { isSeparator: true },
    {
      href: routes.newsroom.roles.askRemove.href({ id }),
      isSameTab: true,
      label: REMOVE_ROLE_LABEL,
      tone: 'danger',
    },
  ]
}

function RoleRow(handle: Handle<{ isChanged: boolean; isFocused: boolean; role: HeldRole }>) {
  return () => {
    let { isChanged, isFocused, role } = handle.props
    let { holders, id, name } = role
    return (
      <OrderRow id={roleAnchor(id)} isChanged={isChanged} isFocused={isFocused}>
        <OrderRowText>
          <OrderRowTitle href={routes.newsroom.roles.askEdit.href({ id })}>{name}</OrderRowTitle>
          <OrderRowDetail>{webLabelLine(role)}</OrderRowDetail>
        </OrderRowText>
        <OrderRowFact>
          {holderCount(holders) === 0 ? <span>{NOBODY_HAS_IT}</span> : null}
          {COUNTED_STATES.filter((state) => holders[state].length > 0).map((state) => (
            <Link href={listHref({ page: 1, query: name, state })}>
              {HOLDER_COUNTS[state](holders[state].length)}
            </Link>
          ))}
        </OrderRowFact>
        <OrderRowEnd>
          <ActionMenu items={roleItems(id)} label={roleMenuLabel(name)} />
        </OrderRowEnd>
      </OrderRow>
    )
  }
}

/**
 * `/newsroom/roles`: the newsroom's roles in the order the web shows them, each with its heading
 * there and how many people have it (`17a`), their order mode (`17b`), and the dialogs over them at
 * addresses of their own.
 */
export function RolesPage(handle: Handle<RolesPageProps>) {
  return () => {
    let { dialog, driveAccount, isOrdering, mark, move, person, roles, toasts } = handle.props
    let hasRoles = roles.length > 0
    let isRoleGone = mark !== null && mark.id === null
    let isMovedRoleGone = move !== null && !roles.some(({ id }) => id === move.id)

    return (
      <Document title={ROLES_TITLE}>
        <Layout
          active="newsroom"
          driveAccount={driveAccount}
          isInert={dialog !== undefined}
          person={person}
          title={ROLES_TITLE}
          toasts={toasts}
        >
          <div mix={headStyle}>
            <ParentLink href={routes.newsroom.index.href()}>{ROSTER_TITLE}</ParentLink>
            <ListHeader>
              <PageTitle isFocused={isRoleGone && !hasRoles}>{ROLES_TITLE}</PageTitle>
              {hasRoles ? (
                <ListHeaderAction>
                  <ButtonLink href={routes.newsroom.roles.new.href()}>{ADD_ROLE_LABEL}</ButtonLink>
                </ListHeaderAction>
              ) : null}
            </ListHeader>
            {hasRoles ? (
              <PageLead>
                {ROLES_LEAD.before}
                <Link href={EDITORIAL_BOARD_URL} rel="noopener" target="_blank">
                  {ROLES_LEAD.link}
                  <NewTabMark />
                </Link>
                {ROLES_LEAD.after}
              </PageLead>
            ) : null}
          </div>
          {hasRoles ? (
            <DetailSection mix={listStyle}>
              <DetailSectionHead>
                <DetailSectionTitle isFocused={isRoleGone}>
                  {isOrdering ? orderingTitle(ROLES_LIST_TITLE) : ROLES_LIST_TITLE}
                  {isOrdering ? null : <HeadingCount>{roles.length}</HeadingCount>}
                </DetailSectionTitle>
                {roles.length > 1 ? (
                  <DetailSectionActions>
                    <ButtonLink
                      autofocus={isMovedRoleGone ? true : undefined}
                      href={isOrdering ? routes.newsroom.roles.index.href() : ORDER_ROLES_HREF}
                      size="sm"
                      variant={isOrdering ? 'outline' : 'ghost'}
                    >
                      {isOrdering ? ORDER_DONE_LABEL : ORDER_LABEL}
                    </ButtonLink>
                  </DetailSectionActions>
                ) : null}
              </DetailSectionHead>
              {isOrdering ? (
                <RolesInOrder move={move} roles={roles} />
              ) : (
                <OrderList label={ROLES_TITLE}>
                  {roles.map((role) => (
                    <RoleRow
                      isChanged={role.id === (move?.isDone === true ? move.id : mark?.id)}
                      isFocused={role.id === (move ?? mark)?.id}
                      role={role}
                    />
                  ))}
                </OrderList>
              )}
            </DetailSection>
          ) : (
            <EmptyState>
              <EmptyStateTitle>{NO_ROLES_TITLE}</EmptyStateTitle>
              <EmptyStateText>{NO_ROLES_TEXT}</EmptyStateText>
              <ButtonLink href={routes.newsroom.roles.new.href()} size="sm" variant="outline">
                {ADD_ROLE_LABEL}
              </ButtonLink>
            </EmptyState>
          )}
        </Layout>
        {dialog === undefined ? null : dialog.kind === 'form' ? (
          <RoleFormDialog view={dialog} />
        ) : dialog.kind === 'held' ? (
          <HeldRoleDialog view={dialog} />
        ) : (
          <RemoveRoleDialog view={dialog} />
        )}
      </Document>
    )
  }
}
