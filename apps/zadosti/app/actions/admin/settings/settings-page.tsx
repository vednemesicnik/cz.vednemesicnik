import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { accountDomain } from '@vednemesicnik/server-kit/app-account/account-address.ts'
import type { AccountState } from '@vednemesicnik/server-kit/app-account/account-store.server.ts'
import type { ConnectionRefusal } from '@vednemesicnik/server-kit/app-account/connection.ts'
import { AppAccountCard } from '@vednemesicnik/ui/app-account-card/component.tsx'
import { AccountList } from '@vednemesicnik/ui/public/account-list/component.tsx'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { AccessList } from '@vednemesicnik/ui/public/access-list/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { History } from '@vednemesicnik/ui/public/history/component.tsx'
import { HistoryItem } from '@vednemesicnik/ui/public/history-item/component.tsx'
import { MailboxCard } from '@vednemesicnik/ui/public/mailbox-card/component.tsx'
import { PHONE } from '@vednemesicnik/ui/public/page-column.ts'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { newsroomMailbox } from '@vednemesicnik/server-kit/mailboxes.ts'

import {
  ACCOUNT_CARD_TEXTS,
  connectHint,
  MAILBOX_CARD_TEXT,
  refusalMessage,
} from '../../../domain/app-account.ts'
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
import { DETAIL_COLUMN } from '../../../ui/detail-column.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { MembershipUnsure } from '../../../ui/membership-unsure/component.tsx'
import { Document } from '../../document.tsx'
import { GroupDialog, type GroupQuestion } from './group-dialog.tsx'
import { KindRow } from './kind-row.tsx'
import { changeLine, KINDS_LEAD, NOT_CONNECTED_NOTE } from './settings-words.ts'

/** The account's card: how it stands, and why the last return from Google was refused. */
export type AccountView = {
  /** `zadosti.app@…`: the only account a connection accepts. */
  expectedEmail: string
  refusal: ConnectionRefusal | null
  status: AccountState['status']
}

export type SettingsPageProps = {
  /** The account an admission is filed as, or `null` where no application for membership is taken. */
  account: AccountView | null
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

/* `20f`'s column and its boxes, `.det` and `.st` in `20-Sprava.dc.html`. */
const columnStyle = css(DETAIL_COLUMN)

const boxStyle = css({
  background: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  display: 'flex',
  flexDirection: 'column',
})

const boxHeadStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '8px 16px',
  justifyContent: 'space-between',
  padding: '14px 20px',
})

/* The label and the value, as the drawing's two tracks; on a phone the label stands over the
   value. */
const rowStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  display: 'grid',
  fontSize: '14px',
  gap: '6px 20px',
  gridTemplateColumns: '200px minmax(0, 1fr)',
  padding: '12px 20px',
  '&:last-child': { borderBottom: 0 },
  '& > :first-child': { color: 'var(--text-secondary)' },
  [PHONE]: { gridTemplateColumns: 'minmax(0, 1fr)' },
})

/* The intro of a box that holds no rows of its own, and the history inside it. */
const boxBodyStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  padding: '14px 20px',
})

const footStyle = css({ color: 'var(--text-tertiary)', fontSize: '13px', margin: 0 })

const valueStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  minWidth: 0,
  overflowWrap: 'anywhere',
  '& small': { color: 'var(--text-secondary)', fontSize: '13px' },
})

type SettingsBoxContext = { titleId: string }

/** A box of `20f`, a region named by its `SettingsBoxTitle`. */
function SettingsBox(handle: Handle<{ children?: RemixNode; id?: string }, SettingsBoxContext>) {
  let titleId = `settings-box-title-${handle.id}`
  handle.context.set({ titleId })

  return () => (
    <section aria-labelledby={titleId} id={handle.props.id} mix={boxStyle}>
      {handle.props.children}
    </section>
  )
}

/** The box's head and the heading that names it. */
function SettingsBoxTitle(handle: Handle<{ children?: RemixNode }>) {
  return () => (
    <div mix={boxHeadStyle}>
      <DetailSectionTitle id={handle.context.get(SettingsBox).titleId}>
        {handle.props.children}
      </DetailSectionTitle>
    </div>
  )
}

/** One line of a box: a `SettingsRowLabel` and a `SettingsRowValue`. */
function SettingsRow(handle: Handle<{ children?: RemixNode }>) {
  return () => <div mix={rowStyle}>{handle.props.children}</div>
}

function SettingsRowLabel(handle: Handle<{ children?: RemixNode }>) {
  return () => <span>{handle.props.children}</span>
}

/** The value, with its `SettingsRowNote` under it. */
function SettingsRowValue(handle: Handle<{ children?: RemixNode }>) {
  return () => <span mix={valueStyle}>{handle.props.children}</span>
}

function SettingsRowNote(handle: Handle<{ children?: RemixNode }>) {
  return () => <small>{handle.props.children}</small>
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
        <SettingsRowValue>
          {tied`zatím nikam`}
          <SettingsRowNote>{tied`Formulář je zavřený, žádosti nepřicházejí.`}</SettingsRowNote>
        </SettingsRowValue>
      )
    }
    return (
      <SettingsRowValue>
        <EmailAddress email={address} />
        {kind.isDecidedByAdministrator ? (
          <SettingsRowNote>
            {tied`Sem chodí upozornění na nové ověřené žádosti o ${kind.queueObject} a odpovědi žadatelů na e-maily o vyřízení.`}
          </SettingsRowNote>
        ) : (
          <SettingsRowNote>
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
          </SettingsRowNote>
        )}
        <SettingsRowNote>
          {kind.isDecidedByAdministrator
            ? tied`Vždy se používá adresa správce.`
            : tied`Pro upozornění se vždy používá adresa skupiny.`}
        </SettingsRowNote>
      </SettingsRowValue>
    )
  }
}

/**
 * `20f`: who decides which kind of request, with the changes of the groups; who administers the
 * app, `ADMIN_EMAIL`, which only a deploy changes and the page never names; and where each kind's
 * notices go. Only a kind's group changes here (`20w`); the kinds and their order are the code's.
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
          <div mix={columnStyle}>
            <PageTitle>Nastavení</PageTitle>
            {frame.isUnsure ? (
              <MembershipUnsure about="queues" retryHref={frame.retryHref} />
            ) : null}
            <SettingsBox>
              <SettingsBoxTitle>{tied`Kdo rozhoduje o žádostech`}</SettingsBoxTitle>
              <div mix={boxBodyStyle}>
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
              </div>
            </SettingsBox>
            {/* Drawn from the first change on, as a fact with no value is left out. */}
            {changes.length === 0 ? null : (
              <SettingsBox>
                <SettingsBoxTitle>{tied`Změny skupin`}</SettingsBoxTitle>
                <div mix={boxBodyStyle}>
                  <History label="Změny skupin">
                    {changes.map((change) => (
                      <HistoryItem key={change.id} time={historyTime(change.at)} who={change.by}>
                        {changeLine(kindById(kinds, change.kind), change.oldGroup, change.newGroup)}
                      </HistoryItem>
                    ))}
                  </History>
                  <p mix={footStyle}>{tied`Historii nelze mazat.`}</p>
                </div>
              </SettingsBox>
            )}
            <SettingsBox>
              <SettingsBoxTitle>Správce</SettingsBoxTitle>
              <SettingsRow>
                <SettingsRowLabel>Účet</SettingsRowLabel>
                <SettingsRowValue>
                  <EmailAddress email={adminEmail} />
                  <SettingsRowNote>
                    {tied`Mění Nastavení a vždy může rozhodovat o žádostech o účet.`}
                  </SettingsRowNote>
                </SettingsRowValue>
              </SettingsRow>
            </SettingsBox>
            {account === null ? null : (
              <SettingsBox id="accounts">
                <SettingsBoxTitle>{tied`Účty aplikace Žádosti`}</SettingsBoxTitle>
                <div mix={boxBodyStyle}>
                  <AccountList>
                    <AppAccountCard
                      connectHref={routes.admin.settings.account.connect.href()}
                      expectedEmail={account.expectedEmail}
                      hint={connectHint(account.expectedEmail)}
                      refusal={
                        account.refusal === null
                          ? null
                          : refusalMessage(
                              account.refusal,
                              account.expectedEmail,
                              account.status === 'connected',
                            )
                      }
                      status={account.status}
                      text={ACCOUNT_CARD_TEXTS[account.status]}
                    />
                    <MailboxCard
                      email={`zadosti@${accountDomain(account.expectedEmail)}`}
                      text={MAILBOX_CARD_TEXT}
                    />
                  </AccountList>
                </div>
              </SettingsBox>
            )}
            <SettingsBox>
              <SettingsBoxTitle>{tied`Upozornění na žádosti`}</SettingsBoxTitle>
              {kinds.map((kind) => (
                <SettingsRow key={kind.id}>
                  <SettingsRowLabel>{kind.queueLabel}</SettingsRowLabel>
                  <NoticeAddress
                    address={noticeAddressOf(kind, groups.get(kind.id), adminEmail)}
                    domain={domain}
                    kind={kind}
                  />
                </SettingsRow>
              ))}
            </SettingsBox>
          </div>
        </Layout>
        {question === undefined ? null : <GroupDialog domain={domain} question={question} />}
      </Document>
    )
  }
}
