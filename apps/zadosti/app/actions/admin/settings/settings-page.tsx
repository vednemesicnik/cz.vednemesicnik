import type { Handle } from 'remix/component'
import { accountDomain } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import {
  accountCard,
  type AccountView,
} from '@vednemesicnik/server-kit/app-account/account-card.ts'
import { AppAccountCard } from '@vednemesicnik/ui/app-account-card/component.tsx'
import { AccountsSection } from '@vednemesicnik/ui/public/accounts-section/component.tsx'
import { AccessAccountWho } from '@vednemesicnik/ui/public/access-account-who/component.tsx'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { AccessList } from '@vednemesicnik/ui/public/access-list/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { BlockFoot } from '@vednemesicnik/ui/public/block-foot/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { DetailRowLabel } from '@vednemesicnik/ui/public/detail-row-label/component.tsx'
import { DetailRowText } from '@vednemesicnik/ui/public/detail-row-text/component.tsx'
import { DetailRowValue } from '@vednemesicnik/ui/public/detail-row-value/component.tsx'
import { DetailRow } from '@vednemesicnik/ui/public/detail-row/component.tsx'
import { DetailRows } from '@vednemesicnik/ui/public/detail-rows/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { History } from '@vednemesicnik/ui/public/history/component.tsx'
import { HistoryItem } from '@vednemesicnik/ui/public/history-item/component.tsx'
import { MailboxCard } from '@vednemesicnik/ui/public/mailbox-card/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { Settings } from '@vednemesicnik/ui/public/settings/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { newsroomMailbox } from '@vednemesicnik/server-kit/mailboxes.ts'

import { ACCOUNT_WORDS, MAILBOX_CARD_TEXT } from '../../../domain/app-account.ts'
import { routes } from '../../../routes.ts'
import type { GroupChange } from '../../../data/kind-groups.server.ts'
import { donationsMailbox } from '../../../domain/mailboxes.ts'
import {
  DONATION_KIND,
  ENROLMENT_KIND,
  kindById,
  noticeAddressOf,
  type RequestKind,
} from '../../../domain/request-kinds.ts'
import { historyTime } from '../../../domain/time.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { MembershipUnsure } from '../../../ui/membership-unsure/component.tsx'
import { Document } from '../../document.tsx'
import { GroupDialog, type GroupQuestion } from './group-dialog.tsx'
import { KindRow } from './kind-row.tsx'
import { ADMINISTRATOR_LEAD, changeLine, KINDS_LEAD, NOT_CONNECTED_NOTE } from './settings-words.ts'

export type SettingsPageProps = {
  /** The account an admission is filed as. */
  account: AccountView
  /** `ADMIN_EMAIL`: the administrator and the notice address. */
  adminEmail: string
  /** Every change of a group, newest first. */
  changes: readonly GroupChange[]
  /** Without the `@`. */
  domain: string
  frame: AdminFrame
  /** Each kind's group, by the kind's ID. */
  groups: ReadonlyMap<string, string>
  /** The deployment names the membership service, so a group can be set. */
  isMembershipConnected: boolean
  kinds: readonly RequestKind[]
  /** The group's dialog over the page (`20w`). */
  question?: GroupQuestion
  /** The report the previous request left. */
  toast?: PageToast
  /** The kinds whose group the membership service does not know, by ID. */
  unknownGroups: ReadonlySet<string>
}

/**
 * Where a kind's notices go, the administrator's address or the group's, or nowhere while the kind's
 * form is closed; and where the answers to its e-mails go, for a group's kind an address of their own.
 */
function NoticeAddress(
  handle: Handle<{ address: string | null; domain: string; kind: RequestKind }>,
) {
  return () => {
    let { address, domain, kind } = handle.props
    if (address === null) {
      return (
        <DetailRowValue>
          {tied`zatím nikam`}
          <DetailRowText>{tied`Formulář je zavřený, žádosti nepřicházejí.`}</DetailRowText>
        </DetailRowValue>
      )
    }
    return (
      <DetailRowValue>
        <EmailAddress email={address} />
        {kind.isDecidedByAdministrator ? (
          <DetailRowText>
            {tied`Sem chodí upozornění na nové ověřené žádosti o ${kind.queueObject} a odpovědi žadatelů na e-maily o vyřízení.`}
          </DetailRowText>
        ) : (
          <DetailRowText>
            {tied`Sem chodí upozornění na nové ověřené žádosti o ${kind.queueObject}.`}
            {kind.id === DONATION_KIND.id ? (
              <>
                {tied` Odpovědi dárců chodí na `}
                <EmailAddress email={donationsMailbox(domain)} />.
              </>
            ) : null}
            {kind.id === ENROLMENT_KIND.id ? (
              <>
                {tied` Odpovědi zájemců chodí na `}
                <EmailAddress email={newsroomMailbox(domain)} />.
              </>
            ) : null}
          </DetailRowText>
        )}
        <DetailRowText>
          {kind.isDecidedByAdministrator
            ? tied`Vždy se používá adresa správce.`
            : tied`Pro upozornění se vždy používá adresa skupiny.`}
        </DetailRowText>
      </DetailRowValue>
    )
  }
}

/**
 * `20f`: who decides which kind of request, with the changes of the groups; who administers the
 * app, `ADMIN_EMAIL`, which only a deploy changes and the page never names; where each kind's
 * notices go; and the app's accounts. Only a kind's group changes here (`20w`); the kinds and their
 * order are the code's.
 */
export function SettingsPage(handle: Handle<SettingsPageProps>) {
  return () => {
    let {
      account,
      adminEmail,
      changes,
      domain,
      frame,
      groups,
      isMembershipConnected,
      kinds,
      question,
      toast,
      unknownGroups,
    } = handle.props

    return (
      <Document title="Nastavení">
        <Layout
          active="settings"
          frame={frame}
          isInert={question !== undefined}
          title="Nastavení"
          toast={toast}
        >
          <Settings>
            <PageTitle>Nastavení</PageTitle>
            {frame.isUnsure ? (
              <MembershipUnsure about="queues" retryHref={frame.retryHref} />
            ) : null}

            <DetailSection>
              <DetailSectionTitle>{tied`Kdo rozhoduje o žádostech`}</DetailSectionTitle>
              <AccessLead>{KINDS_LEAD}</AccessLead>
              {isMembershipConnected ? null : (
                <Callout tone="warning">{NOT_CONNECTED_NOTE}</Callout>
              )}
              <AccessList>
                {kinds.map((kind) => (
                  <KindRow
                    canEdit={isMembershipConnected}
                    group={groups.get(kind.id) ?? null}
                    isUnknownGroup={unknownGroups.has(kind.id)}
                    key={kind.id}
                    kind={kind}
                  />
                ))}
              </AccessList>
            </DetailSection>

            {/* Drawn from the first change on, as a fact with no value is left out. */}
            {changes.length === 0 ? null : (
              <DetailSection>
                <DetailSectionTitle>{tied`Změny skupin`}</DetailSectionTitle>
                <History label="Změny skupin">
                  {changes.map((change) => (
                    <HistoryItem key={change.id} time={historyTime(change.at)} who={change.by}>
                      {changeLine(kindById(kinds, change.kind), change.oldGroup, change.newGroup)}
                    </HistoryItem>
                  ))}
                </History>
                <BlockFoot>{tied`Historii nelze mazat.`}</BlockFoot>
              </DetailSection>
            )}

            <DetailSection>
              <DetailSectionTitle>Správce</DetailSectionTitle>
              <AccessLead>{ADMINISTRATOR_LEAD}</AccessLead>
              <AccessList>
                {/* Nobody else sees Settings, so the row is always the reader's own. */}
                <AccessRow>
                  <AccessAccountWho email={adminEmail} isSelf name={null} />
                </AccessRow>
              </AccessList>
            </DetailSection>

            <DetailSection>
              <DetailSectionTitle>{tied`Upozornění na žádosti`}</DetailSectionTitle>
              <DetailRows>
                {kinds.map((kind) => (
                  <DetailRow key={kind.id}>
                    <DetailRowLabel>{kind.queueLabel}</DetailRowLabel>
                    <NoticeAddress
                      address={noticeAddressOf(kind, groups.get(kind.id), adminEmail)}
                      domain={domain}
                      kind={kind}
                    />
                  </DetailRow>
                ))}
              </DetailRows>
            </DetailSection>

            <AccountsSection title={tied`Účty aplikace Žádosti`}>
              <AppAccountCard
                {...accountCard(account, ACCOUNT_WORDS)}
                connectHref={routes.admin.settings.account.connect.href()}
              />
              <MailboxCard
                email={`zadosti@${accountDomain(account.expectedEmail)}`}
                text={MAILBOX_CARD_TEXT}
              />
            </AccountsSection>
          </Settings>
        </Layout>
        {question === undefined ? null : <GroupDialog domain={domain} question={question} />}
      </Document>
    )
  }
}
