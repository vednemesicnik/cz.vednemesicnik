import type { Handle } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'
import { AccessGroupWho } from '@vednemesicnik/ui/public/access-group-who/component.tsx'
import { SettingsAction } from '@vednemesicnik/ui/public/settings-action/component.tsx'
import { QuestionDialog } from '@vednemesicnik/ui/question-dialog/component.tsx'
import { AccessAddForm, type AccessKind } from '@vednemesicnik/ui/access-add-form/component.tsx'
import { AppAccountCard } from '@vednemesicnik/ui/app-account-card/component.tsx'
import { AdministratorRemovalDialog } from '@vednemesicnik/ui/administrator-removal-dialog/component.tsx'
import { AccessEnd } from '@vednemesicnik/ui/public/access-end/component.tsx'
import { AccessHeading } from '@vednemesicnik/ui/public/access-heading/component.tsx'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { AccessList } from '@vednemesicnik/ui/public/access-list/component.tsx'
import { AccessNote } from '@vednemesicnik/ui/public/access-note/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { AccountsSection } from '@vednemesicnik/ui/public/accounts-section/component.tsx'
import { AdministratorRow } from '@vednemesicnik/ui/public/administrator-row/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { JobsSummary } from '@vednemesicnik/ui/public/jobs-summary/component.tsx'
import { MailboxCard } from '@vednemesicnik/ui/public/mailbox-card/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { Settings } from '@vednemesicnik/ui/public/settings/component.tsx'
import { SettingsChangesSummary } from '@vednemesicnik/ui/public/settings-changes-summary/component.tsx'
import { SettingsListHead } from '@vednemesicnik/ui/public/settings-list-head/component.tsx'
import { unknownGroupMark } from '@vednemesicnik/ui/public/unknown-group-mark.ts'
import { UnknownGroupsCheck } from '@vednemesicnik/ui/public/unknown-groups-check/component.tsx'
import {
  accountCard,
  type AccountView,
} from '@vednemesicnik/server-kit/app-account/account-card.ts'
import { accountDomain } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import type { SummaryPart } from '@vednemesicnik/server-kit/jobs/jobs-summary.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import {
  administratorHint,
  unknownGroupMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import type { SettingsChange } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { administratorRows } from '@vednemesicnik/server-kit/sign-in/administrator-rows.ts'
import type { Administrator } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import type { InvitableGroup } from '../../data/invitable-groups.server.ts'
import type { OrganiserGroup } from '../../data/organiser-groups.server.ts'
import { ACCOUNT_WORDS, MAILBOX_CARD_TEXT } from '../../domain/app-account.ts'
import { mailboxAddress } from '../../domain/app-accounts.ts'
import { historyTime } from '../../domain/time.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { CalendarDialog, type CalendarQuestion } from './calendar-dialog.tsx'
import { CalendarSection, type CalendarView } from './calendar-section.tsx'
import { InvitableGroupsSection, type RefusedInvitableGroup } from './invitable-groups-section.tsx'

/** What the add form was sent with, when the server refused it (`16a`). */
export type AddForm = { error: string; kind: AccessKind; value: string }

/** The removal asked about, drawn as a dialog over the page (`16b`). */
export type RemovalQuestion =
  | { administrator: Administrator; kind: 'administrator' }
  | { group: OrganiserGroup; isLast: boolean; kind: 'group' }

export type SettingsPageProps = {
  account: AccountView
  addForm?: AddForm
  administrators: readonly Administrator[]
  calendar: CalendarView
  /** The dialog of the calendar, over the page (`16i`). */
  calendarQuestion?: CalendarQuestion
  /** Without the `@`. */
  domain: string
  groups: readonly OrganiserGroup[]
  /**
   * New on every load that asks the membership service, once the page stands, about the groups, whose
   * answer shows the notes drawn hidden under them. `null` without a group and under a dialog.
   */
  groupsCheckLoad: string | null
  invitableGroups: readonly InvitableGroup[]
  /** The sentence under _Úlohy na pozadí_. */
  jobsSummary: readonly SummaryPart[]
  /** `null` before the first one, so that Settings do not end with the way to an empty page. */
  latestChange: SettingsChange | null
  question?: RemovalQuestion
  refusedInvitable?: RefusedInvitableGroup
  toast?: PageToast
  user: SignedInUser
}

/* `16f`: the code holds no group and the first administrator comes with the deployment, so this is
   how the part stands until somebody adds one. */
const NO_ORGANISER_GROUP = tied`Zatím žádná. Dokud nějakou nepřidáte, nemůže schůzku založit nikdo, ani správce.`

function accessIntro(domain: string): string {
  return tied`Přihlásit se může každý s účtem @${domain}. Uvidí schůzky, které organizuje nebo na které má pozvánku. Schůzky mohou zakládat členové níže uvedených skupin. Přístup mění správci.`
}

/** Under a group that is no longer on the domain: what to do, and what it means here. */
function unknownGroupNote(email: string): string {
  return tied`${unknownGroupMessage(email)} Přes tuto skupinu teď nikdo schůzku nezaloží.`
}

function groupRemovalText(isLast: boolean): string {
  return isLast
    ? tied`Odebíráte poslední skupinu v seznamu. Do 10 minut už nebude moct zakládat schůzky nikdo, ani správce. Schůzky půjde znovu zakládat po přidání skupiny do seznamu. Dosavadní schůzky i samotná skupina v Google Workspace zůstanou.`
    : tied`Členové skupiny do 10 minut ztratí možnost zakládat schůzky. Kdo je členem další skupiny v tomto seznamu, může je zakládat dál. Dosavadní schůzky i samotná skupina v Google Workspace zůstanou.`
}

/** `16b`, the two removal dialogs, at their own address over the page. */
function RemovalDialog(handle: Handle<{ question: RemovalQuestion }>) {
  return () => {
    let { question } = handle.props
    if (question.kind === 'administrator') {
      let { displayName, email, id } = question.administrator
      return (
        <AdministratorRemovalDialog
          action={routes.settings.removeAdmin.href({ id: String(id) })}
          backHref={routes.settings.index.href()}
          displayName={displayName}
          email={email}
          whatStays={tied`Přihlásit se a hlasovat může dál. Schůzky, které organizuje, zůstanou.`}
        />
      )
    }

    let { email, id, name } = question.group
    return (
      <QuestionDialog
        act="Odebrat skupinu"
        action={routes.settings.removeGroup.href({ id: String(id) })}
        backHref={routes.settings.index.href()}
        subject={{ email, name }}
      >
        <DialogText>{groupRemovalText(question.isLast)}</DialogText>
      </QuestionDialog>
    )
  }
}

/**
 * Nastavení (`16a`): _Přístup_, which is the organiser groups, the administrators and the add form,
 * with the removal's question over it (`16b`), _Skupiny k pozvání_, _Kalendář spolku_ with its
 * dialog (`16i`), _Účty Schůzek_, the sentence of _Úlohy na pozadí_ and the latest change. Only an administrator
 * reaches it.
 */
export function SettingsPage(handle: Handle<SettingsPageProps>) {
  return () => {
    let {
      account,
      addForm,
      administrators,
      calendar,
      calendarQuestion,
      domain,
      groups,
      groupsCheckLoad,
      invitableGroups,
      jobsSummary,
      latestChange,
      question,
      refusedInvitable,
      toast,
      user,
    } = handle.props
    let administratorList = administratorRows(
      /* Nobody stands beside the first one, and also beside whoever administered before the app kept
         who adds them, so the row leaves that out rather than call them all the first. */
      administrators.map((administrator) => ({
        ...administrator,
        addedBy: administrator.addedBy ?? undefined,
      })),
      { removeHref: (id) => routes.settings.askRemoveAdmin.href({ id }), self: user.email },
    )
    let isRefused = addForm !== undefined || refusedInvitable !== undefined

    return (
      <Document title="Nastavení">
        <Layout
          active="settings"
          isInert={question !== undefined || calendarQuestion !== undefined}
          pageHref={isRefused ? routes.settings.index.href() : undefined}
          title="Nastavení"
          toast={toast}
          user={user}
        >
          <Settings>
            <PageTitle>Nastavení</PageTitle>

            <DetailSection titleId="access-title">
              <DetailSectionTitle>Přístup</DetailSectionTitle>
              <AccessLead>{accessIntro(domain)}</AccessLead>
              {/* Shown with no group too: the code holds none, and the intro and Správci's lead
                  point at this list, the only way anybody may create a meeting. */}
              <SettingsListHead>
                <AccessHeading>Skupiny Google</AccessHeading>
                <AccessLead>
                  {tied`Členové těchto skupin mohou zakládat schůzky. Členství se ověřuje při přihlášení. Dokud je člověk přihlášený, ověřuje se každých 10 minut.`}
                </AccessLead>
              </SettingsListHead>
              {groups.length === 0 ? (
                <EmptyState>
                  <EmptyStateText>{NO_ORGANISER_GROUP}</EmptyStateText>
                </EmptyState>
              ) : (
                <AccessList>
                  {groups.map((group) => (
                    <AccessRow data-rmx-key={String(group.id)}>
                      <AccessGroupWho email={group.email} name={group.name} />
                      <AccessEnd>
                        <SettingsAction
                          href={routes.settings.askRemoveGroup.href({ id: String(group.id) })}
                          thing={`skupinu ${group.name ?? group.email}`}
                          tone="danger"
                        >
                          Odebrat
                        </SettingsAction>
                      </AccessEnd>
                      <AccessNote {...unknownGroupMark(group.email)}>
                        <Callout tone="warning">
                          <p style={{ margin: 0 }}>{unknownGroupNote(group.email)}</p>
                        </Callout>
                      </AccessNote>
                    </AccessRow>
                  ))}
                </AccessList>
              )}
              <SettingsListHead>
                <AccessHeading>Správci</AccessHeading>
                <AccessLead>
                  {tied`Správci mění Nastavení. Schůzky mohou zakládat, pokud jsou členy některé z výše uvedených skupin.`}
                </AccessLead>
              </SettingsListHead>
              <AccessList>
                {administratorList.map((administrator) => (
                  <AdministratorRow {...administrator} />
                ))}
              </AccessList>
              <AccessAddForm
                accountHint={administratorHint(domain)}
                action={routes.settings.addAccess.href()}
                domain={domain}
                error={addForm?.error}
                // Without a group nobody may create a meeting, so a group is what is added first.
                kind={addForm?.kind ?? (groups.length === 0 ? 'group' : 'account')}
                value={addForm?.value}
              />
            </DetailSection>

            <InvitableGroupsSection
              account={account}
              domain={domain}
              groups={invitableGroups}
              refused={refusedInvitable}
            />

            <CalendarSection account={account} calendar={calendar} />

            <AccountsSection title="Účty Schůzek">
              <AppAccountCard
                {...accountCard(account, ACCOUNT_WORDS)}
                connectHref={routes.settings.account.connect.href()}
              />
              <MailboxCard
                email={mailboxAddress(accountDomain(account.expectedEmail))}
                text={MAILBOX_CARD_TEXT}
              />
            </AccountsSection>

            <JobsSummary href={routes.settings.jobs.index.href()} parts={jobsSummary} />
            {latestChange === null ? null : (
              <SettingsChangesSummary
                href={routes.settings.changes.href()}
                time={historyTime(latestChange.at)}
                who={latestChange.by}
              />
            )}
            {groupsCheckLoad === null ? null : (
              <UnknownGroupsCheck
                csrfToken={getCsrfToken(getContext())}
                href={routes.settings.checkGroups.href()}
                load={groupsCheckLoad}
              />
            )}
          </Settings>
        </Layout>
        {question === undefined ? null : <RemovalDialog question={question} />}
        {calendarQuestion === undefined ? null : (
          <CalendarDialog accountEmail={account.expectedEmail} question={calendarQuestion} />
        )}
      </Document>
    )
  }
}
