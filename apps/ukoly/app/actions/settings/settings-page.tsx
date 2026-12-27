import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { administratorHint } from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import type { Administrator } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { AccessAddForm } from '@vednemesicnik/ui/access-add-form/component.tsx'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { AccessList } from '@vednemesicnik/ui/public/access-list/component.tsx'
import { AdministratorRow } from '@vednemesicnik/ui/public/administrator-row/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionActions } from '@vednemesicnik/ui/public/detail-section-actions/component.tsx'
import { DetailSectionHead } from '@vednemesicnik/ui/public/detail-section-head/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'

import type { Board } from '../../data/boards.server.ts'
import type { Membership } from '../../domain/membership.ts'
import { calendarDate } from '../../domain/time.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { BoardAccessRow } from './board-access-row.tsx'
import { ADMINISTRATORS_LEAD, BOARDS_LEAD } from './board-words.ts'
import { SettingsDialog, type SettingsQuestion } from './settings-dialog.tsx'

/** What the add form of the administrators was sent with, when the server refused it. */
export type AdminForm = { error: string; value: string }

export type SettingsPageProps = {
  adminForm?: AdminForm
  administrators: readonly Administrator[]
  /** Every board, whoever's group it is, the closed ones last. */
  boards: readonly Board[]
  /** Without the `@`. */
  domain: string
  /** The app's own host, which a board's address is shown on. */
  host: string
  /** The administrator's own. */
  membership: Membership
  person: SignedInPerson
  question?: SettingsQuestion
  /** How many tasks each board has, by its `id`; one without any is not there. */
  taskCounts: ReadonlyMap<string, number>
  toast?: PageToast
}

/* The page column and the parts of Nastavení, as the other apps': a form, so the design system's
   form measure at the page's left edge. */
const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '28px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

/* The hairline between the parts, as the design system's detail column draws it. */
const partStyle = css({ borderTop: '1px solid var(--border)', paddingTop: '24px' })

/**
 * Nastavení (`20a`–`20d`): the boards with their groups, then the administrators with their add
 * form. A board's dialog or a removal's question stands over the page at its own address. Only an
 * administrator reaches it.
 */
export function SettingsPage(handle: Handle<SettingsPageProps>) {
  return () => {
    let {
      adminForm,
      administrators,
      boards,
      domain,
      host,
      membership,
      person,
      question,
      taskCounts,
      toast,
    } = handle.props
    let isLast = administrators.length <= 1

    return (
      <Document title="Nastavení">
        <Layout
          activePath={routes.settings.index.href()}
          boards={membership.boards}
          isInert={question !== undefined}
          pageHref={adminForm === undefined ? undefined : routes.settings.index.href()}
          person={person}
          title="Nastavení"
          toast={toast}
        >
          <div mix={columnStyle}>
            <PageTitle>Nastavení</PageTitle>

            <DetailSection mix={partStyle} titleId="boards-title">
              <DetailSectionHead>
                <DetailSectionTitle>Nástěnky</DetailSectionTitle>
                <DetailSectionActions>
                  <ButtonLink
                    data-rmx-document
                    href={routes.settings.boards.add.href()}
                    size="sm"
                    variant="outline"
                  >
                    Přidat nástěnku
                  </ButtonLink>
                </DetailSectionActions>
              </DetailSectionHead>
              <AccessLead>{BOARDS_LEAD}</AccessLead>
              {boards.length === 0 ? null : (
                <AccessList>
                  {boards.map((board) => (
                    <BoardAccessRow
                      board={board}
                      standing={membership.standings.get(board.id)}
                      taskCount={taskCounts.get(board.id) ?? 0}
                    />
                  ))}
                </AccessList>
              )}
            </DetailSection>

            <DetailSection mix={partStyle} titleId="admins-title">
              <DetailSectionTitle>Správci</DetailSectionTitle>
              <AccessLead>{ADMINISTRATORS_LEAD}</AccessLead>
              <AccessList>
                {administrators.map((administrator) => (
                  <AdministratorRow
                    addedBy={administrator.addedByName ?? administrator.addedBy}
                    addedOn={calendarDate(administrator.addedAt)}
                    displayName={administrator.displayName}
                    email={administrator.email}
                    isSelf={administrator.email === person.email}
                    removeHref={
                      isLast || administrator.email === person.email
                        ? undefined
                        : routes.settings.admins.askRemove.href({ id: administrator.id })
                    }
                  />
                ))}
              </AccessList>
              <AccessAddForm
                accountHint={administratorHint(domain)}
                action={routes.settings.admins.add.href()}
                domain={domain}
                error={adminForm?.error}
                isAccountOnly
                value={adminForm?.value}
              />
            </DetailSection>
          </div>
        </Layout>
        {question === undefined ? null : (
          <SettingsDialog domain={domain} host={host} question={question} />
        )}
      </Document>
    )
  }
}
