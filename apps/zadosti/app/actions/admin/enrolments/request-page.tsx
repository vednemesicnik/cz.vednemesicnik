import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { DetailHeader } from '@vednemesicnik/ui/public/detail-header/component.tsx'
import { DetailHeaderAbout } from '@vednemesicnik/ui/public/detail-header-about/component.tsx'
import { History } from '@vednemesicnik/ui/public/history/component.tsx'
import { HistoryItem } from '@vednemesicnik/ui/public/history-item/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { StoredEnrolment } from '../../../data/enrolments.server.ts'
import type { RequestEvent, VerifiedRequest } from '../../../data/requests.server.ts'
import type { AcceptForm } from '../../../domain/acceptance-form.ts'
import type { DeclineForm } from '../../../domain/decision-form.ts'
import { ENROLMENT_NAME_MAX_LENGTH } from '../../../domain/enrolment-form.ts'
import type { NameForm } from '../../../domain/request-form.ts'
import { ENROLMENT_KIND } from '../../../domain/request-kinds.ts'
import type { Acceptance, RosterLookup } from '../../../domain/roster.ts'
import { calendarDate, calendarMoment, historyTime } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { ENROLMENT_FAILED_MAIL_TEXT } from '../../../ui/failed-mail-text.ts'
import { Layout } from '../../../ui/layout/component.tsx'
import { MembershipUnsure } from '../../../ui/membership-unsure/component.tsx'
import {
  boxStyle,
  columnStyle,
  factsStyle,
  historyBoxStyle,
} from '../../../ui/request-detail-style.ts'
import { Document } from '../../document.tsx'
import { DECISION_STANDS, decisionWords } from '../requests/decision-words.ts'
import { NameDialog } from '../requests/name-dialog.tsx'
import { UnsentCallout } from '../requests/unsent-callout.tsx'
import { AcceptDialog, type AcceptNotice } from './accept-dialog.tsx'
import { type Block, BlockedDialog } from './blocked-dialog.tsx'
import { ContactFacts } from './contact-facts.tsx'
import { DecidedFacts } from './decided-facts.tsx'
import { DecisionBox } from './decision-box.tsx'
import { EnrolmentStatus } from './enrolment-status.tsx'
import { FinishDialog } from './finish-dialog.tsx'
import { RefuseDialog } from './refuse-dialog.tsx'
import { type RefusalObstacle, UNCONFIRMED_LABEL } from './roster-words.ts'
import {
  type OpenedRequest,
  type QueueView,
  requestHref,
  wayBackHref,
} from '../requests/queue-view.ts'

/** A dialog standing over the page at its own address. */
export type EnrolmentDialog =
  /** _Přijmout do redakce_, or the choice again after an acceptance that was not written. */
  | { form: AcceptForm; kind: 'accept'; lookup: RosterLookup; notice: AcceptNotice | null }
  /** A decision that cannot be made now. */
  | { block: Block; kind: 'blocked' }
  /** _Dokončit přijetí_ of an acceptance the roster has. */
  | { acceptance: Acceptance; isFromRefusal: boolean; kind: 'finish' }
  /** _Opravit jméno_ (`22c`). */
  | { form: NameForm; kind: 'name' }
  /** _Nepřijmout do redakce_. */
  | { form: DeclineForm; kind: 'refuse'; obstacle: RefusalObstacle | null }

export type EnrolmentRequestPageProps = {
  dialog?: EnrolmentDialog
  enrolment: StoredEnrolment
  frame: AdminFrame
  history: readonly RequestEvent[]
  request: VerifiedRequest
  /** Publikace's roster, or `null` where no roster is set. */
  rosterHref: string | null
  toast?: PageToast
  /** Where the person opened the request, or `null` from an e-mail or Portál. */
  view: QueueView | null
}

const correctStyle = css({ display: 'flex', justifyContent: 'flex-end', padding: '0 20px 14px' })

const NAME_TEXT = tied`Při přijetí nového člověka se jméno z přihlášky zapíše do soupisky redakce a zveřejní na webu. U lidí, kteří už v soupisce jsou, se zveřejní jméno ze soupisky.`

function eventText(event: RequestEvent): string | null {
  switch (event.kind) {
    case 'corrected':
      return event.previousName === null
        ? 'Opraveno jméno'
        : tied`Opraveno jméno z ${event.previousName}`
    case 'declined':
      return tied`Rozhodnuto o nepřijetí do redakce`
    case 'done':
      return tied`Rozhodnuto o přijetí do redakce`
    case 'mail_failed':
      return ENROLMENT_FAILED_MAIL_TEXT[event.mail]
    case 'refused':
      /* An application for membership's alone. */
      return null
    case 'unconfirmed':
      return tied`Publikace přijetí nepotvrdila`
  }
}

/** The state that lasts until somebody finishes it, whoever it happened to (`22k`). */
function UnconfirmedCallout(handle: Handle<{ attemptedAt: Temporal.Instant }>) {
  return () => (
    <Callout tone="warning">
      <CalloutTitle>{UNCONFIRMED_LABEL}</CalloutTitle>
      {tied`Dokončete přijetí. Druhý záznam nevznikne. Publikace ${calendarMoment(handle.props.attemptedAt)} neodpověděla, takže není jasné, zda se přijetí zapsalo. E-mail zatím neodešel.`}
    </Callout>
  )
}

function dialogOver(
  dialog: EnrolmentDialog,
  {
    enrolment,
    opened,
    request,
    rosterHref,
  }: {
    enrolment: StoredEnrolment
    opened: OpenedRequest
    request: VerifiedRequest
    rosterHref: string | null
  },
): RemixNode {
  let { contactEmail } = request
  let isUnconfirmed = enrolment.attemptedAt !== null
  switch (dialog.kind) {
    case 'accept':
      return (
        <AcceptDialog
          applicant={{ email: contactEmail, name: `${request.firstName} ${request.lastName}` }}
          form={dialog.form}
          isFinishing={isUnconfirmed || dialog.notice === 'not-written'}
          lookup={dialog.lookup}
          notice={dialog.notice}
          opened={opened}
          rosterHref={rosterHref}
        />
      )
    case 'blocked':
      return <BlockedDialog block={dialog.block} opened={opened} />
    case 'finish':
      return (
        <FinishDialog
          acceptance={dialog.acceptance}
          attemptedAt={enrolment.attemptedAt}
          contactEmail={contactEmail}
          isFromRefusal={dialog.isFromRefusal}
          opened={opened}
        />
      )
    case 'name':
      return (
        <NameDialog
          form={dialog.form}
          maxLength={ENROLMENT_NAME_MAX_LENGTH}
          opened={opened}
          text={NAME_TEXT}
        />
      )
    case 'refuse':
      return (
        <RefuseDialog
          contactEmail={contactEmail}
          form={dialog.form}
          isUnconfirmed={isUnconfirmed}
          obstacle={dialog.obstacle}
          opened={opened}
        />
      )
  }
}

/**
 * `22b`: one enrolment in the order of the work: how to reach the applicant, what they would like
 * to do, the decision and the history. A decided one says how it ended in place of the decision
 * (`22g`, `22h`), and keeps the contact, since the talking only starts then.
 */
export function EnrolmentRequestPage(handle: Handle<EnrolmentRequestPageProps>) {
  return () => {
    let { dialog, enrolment, frame, history, request, rosterHref, toast, view } = handle.props
    let { contactEmail, decision, id, message, state, verifiedAt } = request
    let { id: kind, queueLabel } = ENROLMENT_KIND
    let opened = { id, view }
    let name = `${request.firstName} ${request.lastName}`
    let unconfirmedSince = decision === null ? enrolment.attemptedAt : null

    return (
      <Document title={name}>
        <Layout
          active={{ queue: kind }}
          frame={frame}
          isInert={dialog !== undefined}
          title={queueLabel}
          toast={toast}
        >
          <div mix={columnStyle}>
            <ParentLink href={wayBackHref(opened, { kind, state })}>{queueLabel}</ParentLink>
            <DetailHeader>
              <DetailHeaderAbout>
                <PageTitle>{name}</PageTitle>
                <EnrolmentStatus
                  detail={`od ${calendarDate(decision?.at ?? verifiedAt)}`}
                  state={state}
                />
              </DetailHeaderAbout>
            </DetailHeader>
            {frame.isUnsure ? (
              <MembershipUnsure about="queues" retryHref={frame.retryHref} />
            ) : null}
            {decision !== null && decision.mailedAt === null ? (
              <UnsentCallout
                opened={opened}
                text={DECISION_STANDS}
                title={decisionWords(kind, decision.kind).unsent}
              />
            ) : null}
            {unconfirmedSince === null ? null : (
              <UnconfirmedCallout attemptedAt={unconfirmedSince} />
            )}
            <section aria-label="Údaje přihlášky" mix={boxStyle}>
              <dl mix={factsStyle}>
                <ContactFacts
                  contactEmail={contactEmail}
                  interest={message}
                  phone={enrolment.phone}
                />
              </dl>
              {decision === null && unconfirmedSince === null ? (
                <div mix={correctStyle}>
                  <ButtonLink
                    href={requestHref(opened, routes.admin.requests.askCorrectName)}
                    size="sm"
                    variant="ghost"
                  >
                    Opravit jméno
                  </ButtonLink>
                </div>
              ) : null}
            </section>
            {decision === null ? (
              <DecisionBox isUnconfirmed={unconfirmedSince !== null} opened={opened} />
            ) : (
              <DecidedFacts
                acceptance={enrolment.acceptance}
                applicantName={name}
                decision={decision}
                rosterHref={rosterHref}
              />
            )}
            <div mix={boxStyle}>
              <div mix={historyBoxStyle}>
                <History label="Historie přihlášky">
                  {decision?.mailedAt == null ? null : (
                    <HistoryItem time={historyTime(decision.mailedAt)}>
                      {decisionWords(kind, decision.kind).mailed}
                    </HistoryItem>
                  )}
                  {history.map((event) => (
                    <HistoryItem
                      key={event.id}
                      time={historyTime(event.at)}
                      who={
                        event.kind === 'mail_failed'
                          ? undefined
                          : (event.administrator ?? undefined)
                      }
                    >
                      {eventText(event)}
                    </HistoryItem>
                  ))}
                  <HistoryItem time={historyTime(verifiedAt)}>
                    Kontaktní e-mail ověřen kódem
                  </HistoryItem>
                </History>
              </div>
            </div>
          </div>
        </Layout>
        {dialog === undefined
          ? null
          : dialogOver(dialog, { enrolment, opened, request, rosterHref })}
      </Document>
    )
  }
}
