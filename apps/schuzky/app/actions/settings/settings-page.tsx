import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { AccessAddForm, type AccessKind } from '@vednemesicnik/ui/access-add-form/component.tsx'
import { DialogActionsForm } from '@vednemesicnik/ui/dialog-actions-form/component.tsx'
import { AccessEnd } from '@vednemesicnik/ui/public/access-end/component.tsx'
import { AccessHeading } from '@vednemesicnik/ui/public/access-heading/component.tsx'
import { AccessLead } from '@vednemesicnik/ui/public/access-lead/component.tsx'
import { AccessList } from '@vednemesicnik/ui/public/access-list/component.tsx'
import { AccessMeta } from '@vednemesicnik/ui/public/access-meta/component.tsx'
import { AccessName } from '@vednemesicnik/ui/public/access-name/component.tsx'
import { AccessRow } from '@vednemesicnik/ui/public/access-row/component.tsx'
import { AccessText } from '@vednemesicnik/ui/public/access-text/component.tsx'
import { AccessWho } from '@vednemesicnik/ui/public/access-who/component.tsx'
import { AccessYou } from '@vednemesicnik/ui/public/access-you/component.tsx'
import { Avatar } from '@vednemesicnik/ui/public/avatar/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { DetailSection } from '@vednemesicnik/ui/public/detail-section/component.tsx'
import { DetailSectionTitle } from '@vednemesicnik/ui/public/detail-section-title/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { EmailAddress } from '@vednemesicnik/ui/public/email-address/component.tsx'
import { returnMark } from '@vednemesicnik/ui/public/page-change-failures.ts'
import { EmptyState } from '@vednemesicnik/ui/public/empty-state/component.tsx'
import { EmptyStateText } from '@vednemesicnik/ui/public/empty-state-text/component.tsx'
import { JobsSummary } from '@vednemesicnik/ui/public/jobs-summary/component.tsx'
import { PageLead } from '@vednemesicnik/ui/public/page-lead/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import type { SummaryPart } from '@vednemesicnik/server-kit/jobs/jobs-summary.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { InvitableGroup } from '../../data/invitable-groups.server.ts'
import type { OrganiserGroup } from '../../data/organiser-groups.server.ts'
import type { Administrator } from '../../data/users.server.ts'
import { calendarDate, dayOf } from '../../domain/time.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { Document } from '../document.tsx'
import { AccountsSection, type AccountView } from './accounts-section.tsx'
import { CalendarDialog, type CalendarQuestion } from './calendar-dialog.tsx'
import { CalendarSection, type CalendarView } from './calendar-section.tsx'
import { GroupRow } from './group-row.tsx'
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
  invitableGroups: readonly InvitableGroup[]
  /** The sentence under _Úlohy na pozadí_. */
  jobsSummary: readonly SummaryPart[]
  question?: RemovalQuestion
  refusedInvitable?: RefusedInvitableGroup
  toast?: PageToast
  today: Temporal.Instant
  user: SignedInUser
}

const SETTINGS_LEAD = tied`Kdo může zakládat schůzky, kdo spravuje Nastavení a které skupiny lze pozvat. Najdete tu také účty Schůzek, kalendář spolku a úlohy na pozadí.`

/* `16f`: the code holds no group and the first administrator comes with the deployment, so this is
   how the part stands until somebody adds one. */
const NO_ORGANISER_GROUP = tied`Zatím žádná. Dokud nějakou nepřidáte, nemůže schůzku založit nikdo, ani správce.`

function accessIntro(domain: string): string {
  return tied`Přihlásit se může každý s účtem @${domain}. Uvidí schůzky, které organizuje nebo na které má pozvánku. Schůzky mohou zakládat členové níže uvedených skupin. Přístup mění správci.`
}

/* The page column and the parts of Nastavení, as Publikace's: a form, so the design system's
   form measure at the page's left edge. */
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
})

/* Each access list stands 8 px further from what is above it than the section's gap. */
const listHeadStyle = css({ marginTop: '8px' })

const introStyle = css({
  color: 'var(--text-secondary)',
  fontSize: '13px',
  lineHeight: 1.5,
  margin: 0,
})

/* `16b`: who is removed, the name over the address as they are, in the ink of the dialog's
   title. */
const removalNameStyle = css({
  color: 'var(--text-primary)',
  display: 'block',
  fontWeight: 'var(--font-weight-semibold)',
})

const removalAddressStyle = css({ display: 'block' })

type AdministratorRowProps = {
  administrator: Administrator
  /** Only one administrator: their row has no _Odebrat_ either. */
  isLast: boolean
  isSelf: boolean
  today: Temporal.Instant
}

/**
 * `16a`, _Správci_: one administrator. A named account in Schůzky is always an administrator, so
 * the row carries no badge and no menu, only _Odebrat_, which one's own row and the last
 * administrator's lack.
 */
function AdministratorRow(handle: Handle<AdministratorRowProps>) {
  return () => {
    let { administrator, isLast, isSelf, today } = handle.props
    let { displayName, email, lastSignedInAt } = administrator
    let name = displayName ?? email

    let meta: RemixNode
    if (lastSignedInAt === null) {
      meta = `účet přidán ${calendarDate(administrator.adminSince)} · zatím bez přihlášení`
    } else if (isSelf) {
      meta = <EmailAddress email={email} />
    } else {
      meta = (
        <>
          <EmailAddress email={email} /> · poslední přihlášení {dayOf(lastSignedInAt, today)}
        </>
      )
    }

    return (
      <AccessRow>
        <AccessWho>
          <Avatar name={name} size={32} />
          <AccessText>
            <AccessName>
              {displayName === null ? <EmailAddress email={email} /> : name}
              {isSelf ? <AccessYou /> : null}
            </AccessName>
            <AccessMeta>{meta}</AccessMeta>
          </AccessText>
        </AccessWho>
        {isSelf || isLast ? null : (
          <AccessEnd>
            <RemoveLink
              href={routes.settings.askRemoveAdmin.href({ id: String(administrator.id) })}
            />
          </AccessEnd>
        )}
      </AccessRow>
    )
  }
}

/**
 * The way to a removal's question. A whole page (`data-rmx-document`), since `autofocus` on
 * _Zpět_ in the question only takes effect when a document loads.
 */
function RemoveLink(handle: Handle<{ href: string }>) {
  return () => (
    <ButtonLink data-rmx-document href={handle.props.href} size="sm" tone="danger" variant="ghost">
      Odebrat
    </ButtonLink>
  )
}

function removalText(question: RemovalQuestion): string {
  if (question.kind === 'administrator') {
    return tied`Účet hned přijde o možnost měnit Nastavení. Přihlásit se a hlasovat může dál. Schůzky, které organizuje, zůstanou.`
  }
  return question.isLast
    ? tied`Odebíráte poslední skupinu v seznamu. Nejpozději do 10 minut už nebude moct zakládat schůzky nikdo, ani správce. Schůzky půjde znovu zakládat po přidání skupiny do seznamu. Dosavadní schůzky i samotná skupina v Google Workspace zůstanou.`
    : tied`Členové skupiny nejpozději do 10 minut ztratí možnost zakládat schůzky. Kdo je členem další skupiny v tomto seznamu, může je zakládat dál. Dosavadní schůzky i samotná skupina v Google Workspace zůstanou.`
}

/** `16b`, the two removal dialogs, at their own address over the page. */
function RemovalDialog(handle: Handle<{ question: RemovalQuestion }>) {
  return () => {
    let { question } = handle.props
    let isAdministrator = question.kind === 'administrator'
    let { action, email, name } =
      question.kind === 'administrator'
        ? {
            action: routes.settings.removeAdmin.href({ id: String(question.administrator.id) }),
            email: question.administrator.email,
            name: question.administrator.displayName,
          }
        : {
            action: routes.settings.removeGroup.href({ id: String(question.group.id) }),
            email: question.group.email,
            name: question.group.name,
          }

    return (
      <Dialog maxWidth="360px">
        <DialogTitle>{isAdministrator ? 'Odebrat správce?' : 'Odebrat skupinu?'}</DialogTitle>
        <DialogBody>
          <DialogText>
            <strong mix={removalNameStyle}>{name ?? <EmailAddress email={email} />}</strong>
            {name === null ? null : <EmailAddress email={email} mix={removalAddressStyle} />}
          </DialogText>
          <DialogText>{removalText(question)}</DialogText>
        </DialogBody>
        <DialogActionsForm action={action} {...returnMark(routes.settings.index.href())}>
          {/* Focus starts on the way back, so Enter on arrival never removes anybody. */}
          <DialogCancel autofocus href={routes.settings.index.href()}>
            Zpět
          </DialogCancel>
          <Button size="sm" tone="danger" type="submit">
            Odebrat
          </Button>
        </DialogActionsForm>
      </Dialog>
    )
  }
}

/**
 * Nastavení (`16a`): _Přístup_, which is the organiser groups, the administrators and the add form,
 * with the removal's question over it (`16b`), _Skupiny k pozvání_, _Účty Schůzek_, _Kalendář
 * spolku_ with its dialog (`16i`), and the sentence of _Úlohy na pozadí_. Only an administrator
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
      invitableGroups,
      jobsSummary,
      question,
      refusedInvitable,
      toast,
      today,
      user,
    } = handle.props
    let isLast = administrators.length <= 1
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
          <div mix={columnStyle}>
            <div mix={headStyle}>
              <PageTitle>Nastavení</PageTitle>
              <PageLead>{SETTINGS_LEAD}</PageLead>
            </div>

            <DetailSection mix={partStyle} titleId="access-title">
              <DetailSectionTitle>Přístup</DetailSectionTitle>
              <p mix={introStyle}>{accessIntro(domain)}</p>
              {/* Shown with no group too: the code holds none, and the intro and Správci's lead
                  point at this list, the only way anybody may create a meeting. */}
              <div mix={listHeadStyle}>
                <AccessHeading>Skupiny Google</AccessHeading>
                <AccessLead>
                  {tied`Členové těchto skupin mohou zakládat schůzky. Členství se ověřuje při přihlášení. Dokud je člověk přihlášený, ověřuje se každých 10 minut.`}
                </AccessLead>
              </div>
              {groups.length === 0 ? (
                <EmptyState>
                  <EmptyStateText>{NO_ORGANISER_GROUP}</EmptyStateText>
                </EmptyState>
              ) : (
                <AccessList>
                  {groups.map((group) => (
                    <GroupRow group={group}>
                      <RemoveLink
                        href={routes.settings.askRemoveGroup.href({ id: String(group.id) })}
                      />
                    </GroupRow>
                  ))}
                </AccessList>
              )}
              <div mix={listHeadStyle}>
                <AccessHeading>Správci</AccessHeading>
                <AccessLead>
                  {tied`Správci mění Nastavení. Schůzky mohou zakládat, pokud jsou členy některé z výše uvedených skupin.`}
                </AccessLead>
              </div>
              <AccessList>
                {administrators.map((administrator) => (
                  <AdministratorRow
                    administrator={administrator}
                    isLast={isLast}
                    isSelf={administrator.email === user.email}
                    today={today}
                  />
                ))}
              </AccessList>
              <AccessAddForm
                accountHint={tied`Jen adresa @${domain}. Přidaný účet bude správcem.`}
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
              mix={partStyle}
              refused={refusedInvitable}
            />

            <AccountsSection account={account} mix={partStyle} />

            <CalendarSection account={account} calendar={calendar} mix={partStyle} />

            <JobsSummary
              href={routes.settings.jobs.index.href()}
              mix={partStyle}
              parts={jobsSummary}
            />
          </div>
        </Layout>
        {question === undefined ? null : <RemovalDialog question={question} />}
        {calendarQuestion === undefined ? null : (
          <CalendarDialog accountEmail={account.expectedEmail} question={calendarQuestion} />
        )}
      </Document>
    )
  }
}
