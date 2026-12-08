import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { getContext } from 'remix/middleware/async-context'
import { getCsrfToken } from 'remix/middleware/csrf'

import type { AccessAccount, AccessGroup } from '../../data/access.server.ts'
import type { DriveAccountState } from '../../data/drive-account.server.ts'
import {
  accessIntro,
  type AccessKind,
  administratorsSentence,
  NO_PROOFREADERS_TEXT,
  PROOFREADERS_ADMIN_ONLY,
  PROOFREADERS_FIELD_LABEL,
  PROOFREADERS_LABEL,
  PROOFREADERS_TITLE,
  proofreadersHint,
  proofreadersSectionText,
  proofreadersUnknownGroupMessage,
  roleLostMessage,
  SETTINGS_LEAD,
} from '../../domain/access.ts'
import {
  accountDomain,
  connectedCardText,
  type ConnectionRefusal,
  connectHint,
  disconnectedCardText,
  MAILBOX_CARD_TEXT,
  NOT_CONNECTED_CARD_TEXT,
  refusalMessage,
  shortAccount,
} from '../../domain/drive-account.ts'
import {
  DRIVE_FILES_TITLE,
  type DriveFileRow,
  type DriveFileValue,
  READ_ONLY_TAG,
} from '../../domain/drive-files.ts'
import { JOBS_TITLE, SHOW_JOBS_LABEL, type SummaryPart } from '../../domain/jobs.ts'
import { formatDate, formatDay } from '../../domain/time.ts'
import type { Person } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { ActionMenu } from '@vednemesicnik/ui/public/action-menu/component.tsx'
import { Avatar } from '@vednemesicnik/ui/public/avatar/component.tsx'
import { Badge } from '@vednemesicnik/ui/public/badge/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { Link } from '@vednemesicnik/ui/public/link/component.tsx'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { Layout } from '../../ui/layout/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { ProofreadersCheck } from '../../ui/public/proofreaders-check/component.tsx'
import type { ToastMessage } from '../../ui/toast/component.tsx'
import { StatusTag } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { Document } from '../document.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DetailRowActions } from '@vednemesicnik/ui/public/detail-row-actions/component.tsx'
import { DetailRowLabel } from '@vednemesicnik/ui/public/detail-row-label/component.tsx'
import { DetailRowValue } from '@vednemesicnik/ui/public/detail-row-value/component.tsx'
import { DetailRow } from '@vednemesicnik/ui/public/detail-row/component.tsx'
import { DetailRows } from '@vednemesicnik/ui/public/detail-rows/component.tsx'
import { SegmentedChoiceOption } from '@vednemesicnik/ui/public/segmented-choice-option/component.tsx'
import { SegmentedChoice } from '@vednemesicnik/ui/public/segmented-choice/component.tsx'
import { DetailSectionActions } from '@vednemesicnik/ui/public/detail-section-actions/component.tsx'
import { DetailSectionHead } from '@vednemesicnik/ui/public/detail-section-head/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { PageChangeDialogBody } from '../../ui/public/page-change-dialog-body/component.tsx'

/** What the add form was sent with, drawn again when it was refused. */
export type AddForm = {
  error: string
  kind: AccessKind
  value: string
}

/** The dialog _Adresa korektorů_ over the page (`14f`), with what was typed and its error. */
export type ProofreadersForm = { error: string | null; value: string }

/** The removal asked at its own address, drawn over the page. */
export type RemovalQuestion =
  | { account: AccessAccount; kind: 'account' }
  | { group: AccessGroup; kind: 'group' }

/** The account the app acts as on Drive, and why the last return from Google was refused. */
export type DriveAccountView = {
  expectedEmail: string
  /** Whether the deployment names a Registr: the card's sentence about the record follows it. */
  hasRegistry: boolean
  refusal: ConnectionRefusal | null
  state: DriveAccountState
}

export type SettingsPageProps = {
  accounts: readonly AccessAccount[]
  addForm?: AddForm
  /** Without the `@`. */
  domain: string
  driveAccount: DriveAccountView
  /** Soubory na Disku: its intro and its five rows (`14a`, `14j`). */
  driveFiles: { intro: string; rows: readonly DriveFileRow[] }
  editor: Person
  groups: readonly AccessGroup[]
  /** `14b`: a change was sent from a page opened before the role was taken away. */
  isRoleLost?: boolean
  /** The sentence under _Úlohy na pozadí_, its job names apart (`14a`). */
  jobsSummary: readonly SummaryPart[]
  /** The proofreaders' address, `null` until it is first set (`14a`, `14f`). */
  proofreaders: string | null
  /**
   * `14f`: the check Nastavení asks the membership service once it stands, whose answer shows the
   * warning drawn hidden under the address. `load` is new on every load, so each load asks again.
   * `null` without an address and on a page with a dialog over it.
   */
  proofreadersCheck: { href: string; load: string } | null
  proofreadersForm?: ProofreadersForm
  question?: RemovalQuestion
  toasts?: readonly ToastMessage[]
  today: Temporal.Instant
}

/* The page column and the parts of Nastavení, as `14-Nastaveni.dc.html` sets them: a form, so
   the design system's form measure at the page's left edge (`33b`). */
const columnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '28px',
  maxInlineSize: 'var(--editor-main-width)',
  width: '100%',
})

/* The page sets the 8 px between the title and its lead, since neither carries a margin. */
const headStyle = css({ display: 'flex', flexDirection: 'column', gap: '8px' })

/* The hairline between the parts, as the design system's detail column draws it. */
const partStyle = css({
  borderTop: '1px solid var(--border)',
  paddingTop: '24px',
  '& h3': { fontSize: '14px', fontWeight: 600, margin: '8px 0 0' },
})

const partLinkStyle = css({ fontSize: '14px' })

const metaStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.5,
  margin: 0,
})

const rowStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  display: 'flex',
  gap: '12px',
  justifyContent: 'space-between',
  padding: '10px 0',
})

const whoStyle = css({
  alignItems: 'center',
  display: 'flex',
  gap: '10px',
  minWidth: 0,
})

const whoTextStyle = css({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  overflowWrap: 'anywhere',
  textWrap: 'pretty',
})

const nameStyle = css({ fontSize: '14px', fontWeight: 500 })

/* `14a`: _Skupiny Google_ with the one sentence on how membership is checked right under it. */
const groupsHeadStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  marginTop: '8px',
})

/* The cards of Účty Publikace: `.acct` and `.hintline` in `14-Nastaveni-ucet.dc.html`. */
const cardsStyle = css({
  display: 'grid',
  gap: '16px',
  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
})

const cardStyle = css({
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  minWidth: 0,
  padding: '16px',
})

const cardHeadStyle = css({
  alignItems: 'flex-start',
  display: 'flex',
  gap: '12px',
  justifyContent: 'space-between',
})

const cardNameStyle = css({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  '& strong': { fontSize: '15px', fontWeight: 600 },
})

const hintStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.5,
  margin: 0,
  overflowWrap: 'anywhere',
})

const endStyle = css({ alignItems: 'center', display: 'flex', flex: 'none', gap: '6px' })

const groupIconStyle = css({
  alignItems: 'center',
  background: 'var(--bg-tertiary)',
  borderRadius: '999px',
  color: 'var(--text-secondary)',
  display: 'inline-flex',
  flex: 'none',
  height: '32px',
  justifyContent: 'center',
  width: '32px',
})

/*
 * One field for both kinds: the label and the hint follow the switch above it, by the switch's
 * own state, so it works before and without a script.
 */
const addFormStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
  paddingTop: '4px',
  '&:has(input[name="kind"][value="group"]:checked) [data-kind="account"]': { display: 'none' },
  '&:has(input[name="kind"][value="account"]:checked) [data-kind="group"]': { display: 'none' },
})

const kindChoiceStyle = css({ alignSelf: 'flex-start' })

/*
 * The field's lines are the row's tracks (subgrid), one each for the label, the input, the error
 * when there is one and the hint, so _Přidat_ stays level with the input whatever stands under it.
 * The row's gap is the field's own 6 px: a subgrid with another gap pads its tracks, and the button
 * would sit lower than the input.
 */
const addRowStyle = css({
  columnGap: '8px',
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 380px) auto',
  rowGap: '6px',
})

const fieldStyle = css({
  display: 'grid',
  gridRow: 'span 3',
  gridTemplateRows: 'subgrid',
  '&:has([data-field-error])': { gridRow: 'span 4' },
})

const addButtonStyle = css({ alignSelf: 'end', gridColumn: 2, gridRow: 2 })

const readOnlyListStyle = css({
  display: 'flex',
  flexDirection: 'column',
  fontSize: '14px',
  gap: '6px',
  overflowWrap: 'anywhere',
})

/*
 * The add form and the way to a removal question load a whole page (`data-rmx-document`). Within
 * the page, the client runtime keeps what was typed into the field after an address was added,
 * where `14b` empties it, and `autofocus` — the refused field, _Zrušit_ in the question — only
 * takes effect when a document loads.
 */

/** Breaks a long address before the `@` first, as `14a` asks. */
function Address(handle: Handle<{ email: string }>) {
  return () => {
    let [local, domain] = handle.props.email.split('@')
    return domain === undefined ? (
      <>{local}</>
    ) : (
      <>
        {local}
        <wbr />@{domain}
      </>
    )
  }
}

function GroupIcon(_handle: Handle) {
  return () => (
    <span mix={groupIconStyle}>
      <svg
        aria-hidden="true"
        fill="none"
        height="16"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2"
        viewBox="0 0 24 24"
        width="16"
      >
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    </span>
  )
}

function accountName(account: AccessAccount): string {
  return account.displayName ?? account.email
}

type AccountRowProps = {
  account: AccessAccount
  administratorCount: number
  isSelf: boolean
  today: Temporal.Instant
}

/** `14a`, _Jednotlivé účty_: one named account. */
function AccountRow(handle: Handle<AccountRowProps>) {
  return () => {
    let { account, administratorCount, isSelf, today } = handle.props
    let name = accountName(account)

    let meta: string | null
    if (account.displayName === null) {
      meta = `účet přidán ${formatDate(account.addedAt)} · zatím bez přihlášení`
    } else if (!isSelf && account.lastSignedInAt !== null) {
      meta = `${account.email} · poslední přihlášení ${formatDay(account.lastSignedInAt, today)}`
    } else {
      meta = account.email
    }

    // Nobody changes their own row, and the last administrator keeps the role (`14a`).
    let hasMenu = !isSelf && !(account.isAdmin && administratorCount <= 1)

    return (
      <div mix={rowStyle}>
        <span mix={whoStyle}>
          <Avatar name={name} size={32} />
          <span mix={whoTextStyle}>
            <span mix={nameStyle}>
              {account.displayName === null ? <Address email={account.email} /> : name}
              {isSelf ? (
                <>
                  {' '}
                  <span mix={metaStyle}>(vy)</span>
                </>
              ) : null}
            </span>
            <span mix={metaStyle}>{meta}</span>
          </span>
        </span>
        <span mix={endStyle}>
          {account.isAdmin ? <Badge tone="violet">Správce</Badge> : null}
          {hasMenu ? (
            <ActionMenu
              items={[
                {
                  action: routes.settings.setAdmin.href({ id: String(account.id) }),
                  csrfToken: getCsrfToken(getContext()),
                  fields: { isAdmin: account.isAdmin ? '0' : '1' },
                  label: account.isAdmin ? 'Odebrat roli správce' : 'Nastavit jako správce',
                },
                { isSeparator: true },
                {
                  href: routes.settings.askRemoveAccount.href({ id: String(account.id) }),
                  isDocument: true,
                  label: 'Odebrat…',
                  tone: 'danger',
                },
              ]}
              label={`Další akce ${name}`}
            />
          ) : null}
        </span>
      </div>
    )
  }
}

/**
 * `14a`, _Skupiny Google_: one group, by its name with the address under it, as an account row
 * stands, or by the address alone while no name is known (`ooltisq0`).
 */
function GroupRow(handle: Handle<{ group: AccessGroup }>) {
  return () => {
    let { group } = handle.props

    return (
      <div mix={rowStyle}>
        <span mix={whoStyle}>
          <GroupIcon />
          <span mix={whoTextStyle}>
            <span mix={nameStyle}>
              {group.name === null ? <Address email={group.email} /> : group.name}
            </span>
            {group.name === null ? null : (
              <span mix={metaStyle}>
                <Address email={group.email} />
              </span>
            )}
          </span>
        </span>
        <ButtonLink
          data-rmx-document
          href={routes.settings.askRemoveGroup.href({ id: String(group.id) })}
          size="sm"
          tone="danger"
          variant="ghost"
        >
          Odebrat
        </ButtonLink>
      </div>
    )
  }
}

type AddAccessFormProps = {
  addForm: AddForm | undefined
  domain: string
}

/** `14a`: the switch, the address and _Přidat_. No dialog: adding takes nothing away. */
function AddAccessForm(handle: Handle<AddAccessFormProps>) {
  return () => {
    let { addForm, domain } = handle.props
    let kind = addForm?.kind ?? 'account'
    let error = addForm?.error

    return (
      <form
        action={routes.settings.addAccess.href()}
        data-rmx-document
        method="post"
        mix={addFormStyle}
        noValidate
      >
        <CsrfField />
        <SegmentedChoice aria-label="Co přidat" mix={kindChoiceStyle}>
          <SegmentedChoiceOption checked={kind === 'account'} name="kind" value="account">
            Účet
          </SegmentedChoiceOption>
          <SegmentedChoiceOption checked={kind === 'group'} name="kind" value="group">
            Skupinu
          </SegmentedChoiceOption>
        </SegmentedChoice>
        <div mix={addRowStyle}>
          <Field
            error={error}
            hint={
              <>
                <span data-kind="account">Jen adresa @{domain}. Pozvánka se neposílá.</span>
                <span data-kind="group">Skupina Google na doméně {domain}.</span>
              </>
            }
            mix={fieldStyle}
          >
            <FieldLabel>
              <span data-kind="account">Adresa účtu</span>
              <span data-kind="group">Adresa skupiny</span>
            </FieldLabel>
            <FieldInput
              autocapitalize="none"
              autocomplete="off"
              autocorrect="off"
              // A refused address gets the focus back, so it is the next thing typed into.
              autofocus={error === undefined ? undefined : true}
              name="email"
              placeholder={`jmeno@${domain}`}
              spellcheck={false}
              type="email"
              value={addForm?.value ?? ''}
            />
          </Field>
          <div mix={addButtonStyle}>
            <Button type="submit" variant="outline">
              Přidat
            </Button>
          </div>
        </div>
      </form>
    )
  }
}

type ReadOnlyAccessProps = {
  accounts: readonly AccessAccount[]
  groups: readonly AccessGroup[]
  isRoleLost: boolean
}

/** `14b`, right: Přístup as somebody who is not an administrator sees it. */
function ReadOnlyAccess(handle: Handle<ReadOnlyAccessProps>) {
  return () => {
    let { accounts, groups, isRoleLost } = handle.props
    let administrators = accounts.filter((account) => account.isAdmin).map(accountName)

    return (
      <>
        {isRoleLost ? (
          <Callout tone="info">{roleLostMessage(administrators.length)}</Callout>
        ) : null}
        <p mix={metaStyle}>{administratorsSentence(administrators)}</p>
        <div mix={readOnlyListStyle}>
          {/* A group to a line, since a name may hold a comma (`ooltisq0`). */}
          {groups.length === 0 ? null : (
            <span style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <strong style={{ fontWeight: 600 }}>Skupiny</strong>
              {groups.map((group) =>
                group.name === null ? (
                  <span>{group.email}</span>
                ) : (
                  <span>
                    {group.name} <span mix={metaStyle}>· {group.email}</span>
                  </span>
                ),
              )}
            </span>
          )}
          <span>
            <strong style={{ fontWeight: 600 }}>Účty</strong> · {accounts.length}
          </span>
        </div>
      </>
    )
  }
}

/* `14b`: who is removed, the name over the address as they are, in the ink of the dialog's
   title; a long address breaks anywhere, as everything in a dialog does. */
const removalNameStyle = css({
  color: 'var(--text-primary)',
  display: 'block',
  fontWeight: 'var(--font-weight-semibold)',
})

const removalAddressStyle = css({ display: 'block' })

/** `14b`, the two removal dialogs, at their own address over the page. */
function RemovalDialog(handle: Handle<{ question: RemovalQuestion }>) {
  return () => {
    let { question } = handle.props
    let action =
      question.kind === 'account'
        ? routes.settings.removeAccount.href({ id: String(question.account.id) })
        : routes.settings.removeGroup.href({ id: String(question.group.id) })

    return (
      <Dialog maxWidth="360px">
        <DialogTitle>
          {question.kind === 'account' ? 'Odebrat účet?' : 'Odebrat skupinu?'}
        </DialogTitle>
        <PageChangeDialogBody>
          {question.kind === 'account' ? (
            <>
              <DialogText>
                <strong mix={removalNameStyle}>{accountName(question.account)}</strong>
                {question.account.displayName === null ? null : (
                  <span mix={removalAddressStyle}>{question.account.email}</span>
                )}
              </DialogText>
              <DialogText>
                {tied`Účet bude odhlášen ze všech zařízení. Znovu se s ním lze přihlásit jen přes skupinu s přístupem. Vydání založená tímto účtem zůstanou.`}
              </DialogText>
            </>
          ) : (
            <>
              <DialogText>
                <strong mix={removalNameStyle}>
                  {question.group.name ?? question.group.email}
                </strong>
                {question.group.name === null ? null : (
                  <span mix={removalAddressStyle}>{question.group.email}</span>
                )}
              </DialogText>
              <DialogText>
                {tied`Členové skupiny přijdou o přístup nejpozději za 10 minut, pokud tu nejsou jmenovitě nebo v jiné skupině s přístupem. Skupina v Google Workspace zůstane.`}
              </DialogText>
            </>
          )}
        </PageChangeDialogBody>
        <DialogActionsForm action={action} {...returnMark(routes.settings.index.href())}>
          {/* Focus starts on the way back, so Enter on arrival never removes anybody. */}
          <DialogCancel autofocus href={routes.settings.index.href()}>
            Zrušit
          </DialogCancel>
          <Button size="sm" tone="danger" type="submit">
            Odebrat
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}

function CardName(handle: Handle<{ email: string }>) {
  return () => (
    <span mix={cardNameStyle}>
      <strong>{shortAccount(handle.props.email)}</strong>
      <span mix={metaStyle}>{accountDomain(handle.props.email)}</span>
    </span>
  )
}

const TAGS = {
  connected: { label: 'Připojeno', tone: 'done' },
  disconnected: { label: 'Odpojeno', tone: 'problem' },
  'not-connected': { label: 'Nepřipojeno', tone: 'waiting' },
} as const

/**
 * The card of `publikace.app@` in its three states: _Nepřipojeno_ (`14g`), _Připojeno_ (`14a`)
 * and _Odpojeno_ (`14c`). A refused return from Google stands above the button (`14h`); while
 * the account is connected — somebody connected it meanwhile — under the head, as the card has
 * no button then.
 */
function DriveAccountCard(handle: Handle<{ view: DriveAccountView }>) {
  return () => {
    let { expectedEmail, hasRegistry, refusal, state } = handle.props.view
    let tag = TAGS[state.status]
    let isConnected = state.status === 'connected'
    let message = refusal === null ? null : refusalMessage(refusal, expectedEmail, isConnected)

    return (
      <div mix={cardStyle}>
        <div mix={cardHeadStyle}>
          <CardName email={expectedEmail} />
          <StatusTag tone={tag.tone}>{tag.label}</StatusTag>
        </div>
        {isConnected ? (
          <>
            {message === null ? null : (
              <Callout tone="info">
                <p style={{ margin: 0 }}>{message}</p>
              </Callout>
            )}
            <p mix={metaStyle}>{connectedCardText(hasRegistry)}</p>
          </>
        ) : (
          <>
            <p mix={metaStyle}>
              {state.status === 'not-connected'
                ? NOT_CONNECTED_CARD_TEXT
                : disconnectedCardText(hasRegistry)}
            </p>
            {message === null ? null : (
              <Callout tone="error">
                <p style={{ margin: 0 }}>{message}</p>
              </Callout>
            )}
            {/* A whole-page navigation, like the sign-in: the answer sends the browser to
                accounts.google.com, which the client runtime's fetch could not follow. */}
            <form action={routes.settings.account.connect.href()} data-rmx-document method="post">
              <CsrfField />
              <Button size="sm" type="submit">
                {state.status === 'not-connected' ? 'Připojit účet' : 'Připojit znovu'}
              </Button>
            </form>
            <p mix={hintStyle}>{connectHint(expectedEmail)}</p>
          </>
        )}
      </div>
    )
  }
}

/** The mailbox `publikace@`: the app never connects it, so it has no state (`14a`). */
function MailboxCard(handle: Handle<{ email: string }>) {
  return () => (
    <div mix={cardStyle}>
      <div mix={cardHeadStyle}>
        <CardName email={handle.props.email} />
      </div>
      <p mix={metaStyle}>{MAILBOX_CARD_TEXT}</p>
    </div>
  )
}

/* `14a`'s row of the address: what it is, the button at the far end. */
const addressRowStyle = css({
  alignItems: 'center',
  borderBottom: '1px solid var(--border)',
  borderTop: '1px solid var(--border)',
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: '14px',
  gap: '8px',
  justifyContent: 'space-between',
  padding: '10px 0',
})

const addressTextStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
  minWidth: 0,
  overflowWrap: 'anywhere',
})

const addressLabelStyle = css({ color: 'var(--text-secondary)' })

const UNKNOWN_GROUP_WARNING_ID = 'proofreaders-unknown-group'

/**
 * `14a`, `14f`: the proofreaders' address and where it can be changed. Only an administrator
 * sets or changes it; everybody else sees it with the sentence that says so.
 */
function ProofreadersPart(
  handle: Handle<{
    address: string | null
    check: { href: string; load: string } | null
    domain: string
    isAdmin: boolean
  }>,
) {
  return () => {
    let { address, check, domain, isAdmin } = handle.props
    return (
      <DetailSection id="proofreading" mix={partStyle}>
        <DetailSectionTitle>{PROOFREADERS_TITLE}</DetailSectionTitle>
        <p mix={metaStyle}>{proofreadersSectionText(domain)}</p>
        <div mix={addressRowStyle}>
          <span mix={addressTextStyle}>
            <span mix={addressLabelStyle}>{PROOFREADERS_LABEL}</span>
            <span>{address ?? NO_PROOFREADERS_TEXT}</span>
            {isAdmin ? null : <span mix={metaStyle}>{PROOFREADERS_ADMIN_ONLY}</span>}
          </span>
          {isAdmin ? (
            <ButtonLink
              href={routes.settings.askProofreaders.href()}
              size="sm"
              variant={address === null ? 'outline' : 'ghost'}
            >
              {address === null ? 'Nastavit' : 'Změnit'}
              <span class="vdm-sr-only"> {PROOFREADERS_LABEL.toLowerCase()}</span>
            </ButtonLink>
          ) : null}
        </div>
        {address === null || check === null ? null : (
          <>
            {/* Drawn hidden and shown by the check's answer, so the page never reloads for it
                and keeps whatever toast it opened with. A load reconciled into the page keeps
                the live `hidden` until its own answer, so a shown warning does not blink. */}
            <div data-rmx-preserve-attrs="hidden" hidden id={UNKNOWN_GROUP_WARNING_ID}>
              <Callout tone="warning">
                <p style={{ margin: 0 }}>{proofreadersUnknownGroupMessage(address)}</p>
              </Callout>
            </div>
            <ProofreadersCheck
              csrfToken={getCsrfToken(getContext())}
              href={check.href}
              load={check.load}
              warningId={UNKNOWN_GROUP_WARNING_ID}
            />
          </>
        )}
      </DetailSection>
    )
  }
}

/** `14f`: one field, its error kept in the dialog; _Zrušit_ changes nothing. */
function ProofreadersDialog(handle: Handle<{ domain: string; form: ProofreadersForm }>) {
  return () => {
    let { domain, form } = handle.props
    let { error } = form
    return (
      <Dialog maxWidth="360px">
        <DialogTitle>{PROOFREADERS_LABEL}</DialogTitle>
        <form
          action={routes.settings.saveProofreaders.href()}
          data-rmx-document
          method="post"
          noValidate
        >
          <CsrfField />
          <PageChangeDialogBody>
            <Field error={error ?? undefined} hint={proofreadersHint(domain)}>
              <FieldLabel>{PROOFREADERS_FIELD_LABEL}</FieldLabel>
              <FieldInput
                autocapitalize="none"
                autocomplete="off"
                autocorrect="off"
                autofocus
                name="email"
                spellcheck={false}
                type="email"
                value={form.value}
              />
            </Field>
          </PageChangeDialogBody>
          <DialogActions>
            <DialogCancel href={routes.settings.index.href()}>Zrušit</DialogCancel>
            <Button size="sm" type="submit">
              Uložit
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}

/* The value of a row: grey text around the link, as `14a`'s `.loc`. */
const locStyle = css({ color: 'var(--text-secondary)' })

/* The last word keeps the icon on its line (`14a`). */
const keepStyle = css({ whiteSpace: 'nowrap' })

function DriveFileValueView(handle: Handle<{ value: DriveFileValue }>) {
  return () => {
    let { value } = handle.props
    if (value.kind === 'sentence') return <span>{value.text}</span>
    if (value.kind === 'note') return <span mix={locStyle}>{value.text}</span>

    let { after, before, link } = value
    let split = link.text.lastIndexOf(' ')
    let head = split === -1 ? '' : link.text.slice(0, split + 1)
    let last = link.text.slice(split + 1)
    return (
      <span>
        {before === null ? null : <span mix={locStyle}>{before} </span>}
        {link.href === null ? (
          link.text
        ) : (
          <Link href={link.href} rel="noopener" target="_blank">
            {head}
            <span mix={keepStyle}>
              {last}
              <NewTabMark />
            </span>
          </Link>
        )}
        {after === null ? null : <span mix={locStyle}> {after}</span>}
      </span>
    )
  }
}

/**
 * Soubory na Disku (`14a`, `14j`): where the app's files and its record are, the same for every
 * editor-in-chief. The rows are the design system's `AdminDetailRow`, whose name stands over the
 * value below 480 px of `DetailRows`. The Evidence's _jen pro čtení_ sits in the row's actions
 * column.
 */
function DriveFilesPart(handle: Handle<{ intro: string; rows: readonly DriveFileRow[] }>) {
  return () => {
    let { intro, rows } = handle.props
    return (
      <DetailSection titleId="drive-files-title" mix={partStyle}>
        <DetailSectionTitle>{DRIVE_FILES_TITLE}</DetailSectionTitle>
        <p mix={metaStyle}>{intro}</p>
        <DetailRows>
          {rows.map((row) => (
            <DetailRow>
              <DetailRowLabel>{row.label}</DetailRowLabel>
              <DetailRowValue>
                <DriveFileValueView value={row.value} />
              </DetailRowValue>
              <DetailRowActions>
                {row.isReadOnly ? <span mix={locStyle}>{READ_ONLY_TAG}</span> : null}
              </DetailRowActions>
            </DetailRow>
          ))}
        </DetailRows>
      </DetailSection>
    )
  }
}

/**
 * `/settings`: Nastavení with Přístup (`14a`, `14b`), Soubory na Disku (`14a`, `14j`), Účty
 * Publikace (`14a`, `14g`, `14h`, `14c`), Korektura (`14a`, `14f`) and the way to Úlohy na pozadí
 * (`14a`, `14d`).
 */
export function SettingsPage(handle: Handle<SettingsPageProps>) {
  return () => {
    let {
      accounts,
      addForm,
      domain,
      driveAccount,
      driveFiles,
      editor,
      groups,
      isRoleLost = false,
      jobsSummary,
      proofreaders,
      proofreadersCheck,
      proofreadersForm,
      question,
      toasts,
      today,
    } = handle.props
    let administratorCount = accounts.filter((account) => account.isAdmin).length

    return (
      <Document title="Nastavení">
        <Layout
          active="settings"
          driveAccount={{
            expectedEmail: driveAccount.expectedEmail,
            status: driveAccount.state.status,
          }}
          isInert={question !== undefined || proofreadersForm !== undefined}
          person={editor}
          title="Nastavení"
          toasts={toasts}
        >
          <div mix={columnStyle}>
            <div mix={headStyle}>
              <PageTitle>Nastavení</PageTitle>
              <PageLead>{SETTINGS_LEAD}</PageLead>
            </div>

            <DetailSection titleId="access-title" mix={partStyle}>
              <DetailSectionTitle>Přístup</DetailSectionTitle>
              {editor.isAdmin ? (
                <>
                  <p mix={metaStyle}>{accessIntro(domain)}</p>
                  {groups.length === 0 ? null : (
                    <>
                      <div mix={groupsHeadStyle}>
                        <h3 style={{ margin: 0 }}>Skupiny Google</h3>
                        <p mix={metaStyle}>
                          Členství se ověřuje při přihlášení. Dokud je člověk přihlášený, ověřuje se
                          každých 10 minut.
                        </p>
                      </div>
                      <div>
                        {groups.map((group) => (
                          <GroupRow group={group} />
                        ))}
                      </div>
                    </>
                  )}
                  <h3>Jednotlivé účty</h3>
                  <div>
                    {accounts.map((account) => (
                      <AccountRow
                        account={account}
                        administratorCount={administratorCount}
                        isSelf={account.email === editor.email}
                        today={today}
                      />
                    ))}
                  </div>
                  <AddAccessForm addForm={addForm} domain={domain} />
                </>
              ) : (
                <ReadOnlyAccess accounts={accounts} groups={groups} isRoleLost={isRoleLost} />
              )}
            </DetailSection>

            <DriveFilesPart intro={driveFiles.intro} rows={driveFiles.rows} />

            <DetailSection titleId="accounts-title" id="accounts" mix={partStyle}>
              <DetailSectionTitle>Účty Publikace</DetailSectionTitle>
              <div mix={cardsStyle}>
                <DriveAccountCard view={driveAccount} />
                <MailboxCard email={`publikace@${accountDomain(driveAccount.expectedEmail)}`} />
              </div>
            </DetailSection>

            <ProofreadersPart
              address={proofreaders}
              check={proofreadersCheck}
              domain={domain}
              isAdmin={editor.isAdmin}
            />

            <DetailSection mix={partStyle}>
              <DetailSectionHead>
                <DetailSectionTitle>{JOBS_TITLE}</DetailSectionTitle>
                <DetailSectionActions>
                  <Link href={routes.settings.jobs.index.href()} mix={partLinkStyle}>
                    {SHOW_JOBS_LABEL}
                  </Link>
                </DetailSectionActions>
              </DetailSectionHead>
              <p mix={metaStyle}>
                {jobsSummary.map((part) => (part.isName ? <em>{part.text}</em> : part.text))}
              </p>
            </DetailSection>
          </div>
        </Layout>
        {question === undefined ? null : <RemovalDialog question={question} />}
        {proofreadersForm === undefined ? null : (
          <ProofreadersDialog domain={domain} form={proofreadersForm} />
        )}
      </Document>
    )
  }
}
