import type { Handle } from 'remix/component'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { administratorHint } from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import { administratorRows } from '@vednemesicnik/server-kit/sign-in/administrator-rows.ts'
import type { RefusedAdministrator } from '@vednemesicnik/server-kit/sign-in/administrator-steps.server.ts'
import type { Administrator } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { AdministratorsSection } from '@vednemesicnik/ui/administrators-section/component.tsx'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { AccessList } from '@vednemesicnik/ui/public/access-list/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionActions } from '@vednemesicnik/ui/public/detail-section-actions/component.tsx'
import { DetailSectionHead } from '@vednemesicnik/ui/public/detail-section-head/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { Settings } from '@vednemesicnik/ui/public/settings/component.tsx'
import { SettingsChangesSummary } from '@vednemesicnik/ui/public/settings-changes-summary/component.tsx'

import type { Board } from '../../data/boards.server.ts'
import type { Membership } from '../../domain/membership.ts'
import { historyTime } from '../../domain/time.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { BoardAccessRow } from './board-access-row.tsx'
import { ADMINISTRATORS_LEAD, BOARDS_LEAD } from './board-words.ts'
import { SettingsDialog, type SettingsQuestion } from './settings-dialog.tsx'

export type SettingsPageProps = {
  administrators: readonly Administrator[]
  /** Every board, whoever's group it is, the closed ones last. */
  boards: readonly Board[]
  /** Without the `@`. */
  domain: string
  /** The app's own host, which a board's address is shown on. */
  host: string
  /** The latest change of Settings; `null` before the first. */
  latestChange: SettingsChange | null
  /** The administrator's own. */
  membership: Membership
  person: SignedInPerson
  question?: SettingsQuestion
  /** The form that adds an administrator, as the server refused it. */
  refusedAdministrator?: RefusedAdministrator
  /** How many tasks each board has, by its `id`; one without any is not there. */
  taskCounts: ReadonlyMap<string, number>
  toast?: PageToast
}

/**
 * Nastavení (`20a`–`20d`): the boards with their groups, then the administrators with their add
 * form, and last the latest change of them. A board's dialog or a removal's question stands over the page at its own address. Only an
 * administrator reaches it.
 */
export function SettingsPage(handle: Handle<SettingsPageProps>) {
  return () => {
    let {
      administrators,
      boards,
      domain,
      host,
      latestChange,
      membership,
      person,
      question,
      refusedAdministrator,
      taskCounts,
      toast,
    } = handle.props

    return (
      <Document title="Nastavení">
        <Layout
          activePath={routes.settings.index.href()}
          boards={membership.boards}
          isInert={question !== undefined}
          pageHref={refusedAdministrator === undefined ? undefined : routes.settings.index.href()}
          person={person}
          title="Nastavení"
          toast={toast}
        >
          <Settings>
            <PageTitle>Nastavení</PageTitle>

            <DetailSection titleId="boards-title">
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
                <AccessList stacksActions>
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

            <AdministratorsSection
              accountHint={administratorHint(domain)}
              addAction={routes.settings.admins.add.href()}
              administrators={administratorRows(administrators, {
                removeHref: (id) => routes.settings.admins.askRemove.href({ id }),
                self: person.email,
              })}
              domain={domain}
              lead={ADMINISTRATORS_LEAD}
              refused={refusedAdministrator}
            />

            {latestChange === null ? null : (
              <SettingsChangesSummary
                href={routes.settings.changes.href()}
                time={historyTime(latestChange.at)}
                who={latestChange.by}
              />
            )}
          </Settings>
        </Layout>
        {question === undefined ? null : (
          <SettingsDialog domain={domain} host={host} question={question} />
        )}
      </Document>
    )
  }
}
