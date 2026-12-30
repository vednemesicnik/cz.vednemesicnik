import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { DetailHeader } from '@vednemesicnik/ui/public/detail-header/component.tsx'
import { DetailHeaderAbout } from '@vednemesicnik/ui/public/detail-header-about/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { PageTitle } from '@vednemesicnik/ui/public/page-title/component.tsx'
import { History } from '@vednemesicnik/ui/public/history/component.tsx'
import { HistoryItem } from '@vednemesicnik/ui/public/history-item/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { ParentLink } from '@vednemesicnik/ui/public/parent-link/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { CopyButton } from '@vednemesicnik/ui/public/copy-button/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldTextarea } from '@vednemesicnik/ui/public/field-textarea/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { keepOneLetterWords, tied } from '@vednemesicnik/ui/public/typography.ts'
import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Decision, RequestEvent, VerifiedRequest } from '../../../data/requests.server.ts'
import { NO_PROPOSED_ADDRESS } from '../../../domain/address.ts'
import { type DeclineForm, type ReasonProblem } from '../../../domain/decision-form.ts'
import { entrySourceOrigin } from '../../../domain/entry-sources.ts'
import {
  NAME_MAX_LENGTH,
  type NameForm,
  ACCOUNT_ROLE_LABELS,
} from '../../../domain/request-form.ts'
import type { RequestKind } from '../../../domain/request-kinds.ts'
import { calendarDate, historyTime } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import type { AdminFrame } from '../../../ui/admin-frame.ts'
import { MomentBy } from '../../../ui/moment-by/component.tsx'
import { FAILED_MAIL_TEXT } from '../../../ui/failed-mail-text.ts'
import { Fact } from '../../../ui/fact/component.tsx'
import { Layout } from '../../../ui/layout/component.tsx'
import { MembershipUnsure } from '../../../ui/membership-unsure/component.tsx'
import {
  actionsStyle,
  boxStyle,
  columnStyle,
  endSlotStyle,
  factsStyle,
  historyBoxStyle,
  messageStyle,
  metaStyle,
  stepsStyle,
} from '../../../ui/request-detail-style.ts'
import { Document } from '../../document.tsx'
import { DECISION_STANDS, decisionWords, SENDING_MAIL } from './decision-words.ts'
import { NameDialog } from './name-dialog.tsx'
import { RequestStatus } from './request-status.tsx'
import { UnsentCallout } from './unsent-callout.tsx'
import { type OpenedRequest, type QueueView, requestHref, wayBackHref } from './queue-view.ts'

/** A dialog standing over the page at its own address, with what was typed and what is wrong. */
export type RequestDialog =
  /** _Opravit jméno_ (`20k`). */
  | { form: NameForm; kind: 'name' }
  /** _Označit jako založené_ (`20d`), a confirmation with no field. */
  | { kind: 'done' }
  /** _Zamítnout žádost_ (`20e`). */
  | { form: DeclineForm; kind: 'decline' }

export type RequestPageProps = {
  dialog?: RequestDialog
  frame: AdminFrame
  history: readonly RequestEvent[]
  /** The request's kind, which the person decides. */
  kind: RequestKind
  request: VerifiedRequest
  /** The report the previous request left (`20l`, `20n`, `20p`). */
  toast?: PageToast
  /** Where the person opened the request, or `null` from an e-mail or Portál. */
  view: QueueView | null
}

/* Google's Admin console, where the administrator creates the user (decision 2). */
const ADMIN_CONSOLE_URL = 'https://admin.google.com/ac/users'

const correctStyle = css({ display: 'flex', justifyContent: 'flex-end', padding: '0 20px 14px' })

/* The reason as the applicant got it, with its line breaks (`20o`). */
const reasonStyle = css({ whiteSpace: 'pre-line' })

function eventText(event: RequestEvent): string | null {
  switch (event.kind) {
    case 'corrected':
      return 'Opraveno jméno'
    case 'done':
      return 'Žádost označena jako založená'
    case 'declined':
      return 'Žádost zamítnuta'
    case 'mail_failed':
      return FAILED_MAIL_TEXT[event.mail]
    case 'refused':
    case 'unconfirmed':
      /* Of the kinds with pages of their own. */
      return null
  }
}

function reasonProblemText(problem: ReasonProblem): string {
  return problem === 'missing'
    ? tied`Napište důvod pro žadatele.`
    : tied`Zkraťte důvod na nejvýš 1\u00a0000 znaků.`
}

/** The two steps in the order the administrator takes them (`20c`; `20m` without an address). */
function Steps(handle: Handle<{ opened: OpenedRequest; request: VerifiedRequest }>) {
  return () => {
    let { opened, request } = handle.props
    let { contactEmail, proposedAddress } = request
    let numbered = proposedAddress === null ? null : `${proposedAddress.split('@')[0]}2`

    return (
      <section aria-label="Postup" mix={boxStyle}>
        <ol mix={stepsStyle}>
          <li>
            <b>{tied`Založte uživatele v Admin konzoli`}</b>{' '}
            {numbered === null
              ? tied`s adresou podle vzoru jmeno.prijmeni, jméno přepsané latinkou. Přihlašovací údaje nechte Google poslat na ${contactEmail}.`
              : tied`s navrženou adresou. Když je obsazená, přidejte číslo: ${numbered}. Přihlašovací údaje nechte Google poslat na ${contactEmail}.`}
          </li>
          <li>
            <b>{tied`Označte žádost jako založenou.`}</b>{' '}
            {tied`Aplikace odešle žadateli e-mail o založení účtu.`}
          </li>
        </ol>
        <div mix={actionsStyle}>
          <ButtonLink href={ADMIN_CONSOLE_URL} rel="noopener" target="_blank" variant="outline">
            Otevřít Admin konzoli
            <NewTabMark />
          </ButtonLink>
          <ButtonLink href={requestHref(opened, routes.admin.requests.askMarkDone)}>
            {tied`Označit jako založené`}
          </ButtonLink>
          <span mix={endSlotStyle}>
            <ButtonLink
              href={requestHref(opened, routes.admin.requests.askDecline)}
              tone="danger"
              variant="ghost"
            >
              Zamítnout
            </ButtonLink>
          </span>
        </div>
      </section>
    )
  }
}

/** What `20d` and `20e` give their one field: label, error, then the hint, which says where the text goes. */
type DecisionFieldProps = {
  error?: string
  hint: string
  label: string
  name: string
  value: string
}

/**
 * `20e`'s one field, the reason. Focus starts in it, as in every dialog with a field; no asterisk,
 * as a dialog with one field has none.
 */
function ReasonField(handle: Handle<DecisionFieldProps>) {
  return () => {
    let { error, hint, label, name, value } = handle.props

    return (
      <Field error={error} hint={hint}>
        <FieldLabel>{label}</FieldLabel>
        <FieldTextarea autofocus defaultValue={value} name={name} rows={5} />
      </Field>
    )
  }
}

/**
 * `20d`: a confirmation with no field, since the app does not know the address created in the
 * Admin console (#1222). Focus starts on _Zpět_, so Enter on arrival confirms nothing. While the
 * decision's e-mail goes, both are locked: the decision is already written, and _Zpět_ would
 * open the request's `20p` callout about an e-mail still on its way (09150jo4).
 */
function DoneDialog(handle: Handle<{ contactEmail: string; opened: OpenedRequest }>) {
  return () => {
    let { contactEmail, opened } = handle.props

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{tied`Označit jako založené`}</DialogTitle>
        <form action={requestHref(opened, routes.admin.requests.markDone)} method="post">
          <CsrfField />
          <DialogBody>
            <DialogText>{tied`Rozhodnutí nejde později změnit.`}</DialogText>
            <DialogText>
              {tied`Aplikace odešle e-mail o založení účtu na ${contactEmail}. Zkontrolujte, že jste v Admin konzoli zvolili odeslání přihlašovacích údajů na tuto adresu.`}
            </DialogText>
          </DialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{
                hasFocus: true,
                href: requestHref(opened),
                label: 'Zpět',
              }}
              label={tied`Označit a poslat e-mail`}
              pendingLabel={SENDING_MAIL}
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}

/** `20e`: the reason, sent to the applicant word for word once it is stored. */
function DeclineDialog(
  handle: Handle<{ contactEmail: string; form: DeclineForm; opened: OpenedRequest }>,
) {
  return () => {
    let { contactEmail, form, opened } = handle.props
    let problem = form.errors.reason

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{tied`Zamítnout žádost`}</DialogTitle>
        {/* A whole page loads (`data-rmx-document`), so that after an error page the browser's step
            back finds the reason written: within the page, the send leaves no step to go back to. */}
        <form
          action={requestHref(opened, routes.admin.requests.decline)}
          data-rmx-document
          method="post"
          noValidate
        >
          <CsrfField />
          <DialogBody>
            <DialogText>{tied`Rozhodnutí ani důvod nejde později změnit.`}</DialogText>
            <ReasonField
              error={problem === undefined ? undefined : reasonProblemText(problem)}
              hint={tied`Aplikace odešle důvod beze změn na ${contactEmail}.`}
              label={tied`Důvod pro žadatele`}
              name="reason"
              value={form.values.reason}
            />
          </DialogBody>
          <DialogActions>
            <PendingSubmit
              cancel={{ href: requestHref(opened), label: 'Zpět' }}
              label={tied`Zamítnout a poslat e-mail`}
              pendingLabel={SENDING_MAIL}
              tone="danger"
            />
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}

/**
 * `20n`, `20o`: how the request ended, in place of the steps: who decided when, and for a decline
 * the reason in full. A done request shows no address, even when its row holds one in
 * `created_address`.
 */
function DecisionFacts(handle: Handle<{ decision: Decision }>) {
  return () => {
    let { decision } = handle.props
    return (
      <div mix={boxStyle}>
        <dl mix={factsStyle}>
          {decision.kind === 'declined' ? (
            <Fact label={tied`Důvod zamítnutí`}>
              <span mix={reasonStyle}>{decision.reason}</span>
            </Fact>
          ) : null}
          <Fact label="Vyřízeno">
            <MomentBy at={decision.at} by={decision.by} />
          </Fact>
        </dl>
      </div>
    )
  }
}

/**
 * `20c`: everything the administrator needs to decide on one page: who asks, why, the proposed
 * address to copy and the two steps, with the request's history last. A decided request shows
 * how it ended in place of the steps (`20n`, `20o`), and the callout of `20p` while its e-mail
 * has not gone.
 */
export function RequestPage(handle: Handle<RequestPageProps>) {
  return () => {
    let { dialog, frame, history, kind, request, toast, view } = handle.props
    let { decision } = request
    let opened = { id: request.id, view }
    let name = `${request.firstName} ${request.lastName}`
    let isWaiting = request.state === 'waiting'
    let since = request.decision?.at ?? request.verifiedAt
    let origin = entrySourceOrigin(request.source)

    return (
      <Document title={name}>
        <Layout
          active={{ queue: kind.id }}
          frame={frame}
          isInert={dialog !== undefined}
          title={kind.queueLabel}
          toast={toast}
        >
          <div mix={columnStyle}>
            <ParentLink href={wayBackHref(opened, { kind: kind.id, state: request.state })}>
              {kind.queueLabel}
            </ParentLink>
            <DetailHeader>
              <DetailHeaderAbout>
                <PageTitle>{name}</PageTitle>
                <RequestStatus detail={`od ${calendarDate(since)}`} state={request.state} />
              </DetailHeaderAbout>
            </DetailHeader>
            {frame.isUnsure ? (
              <MembershipUnsure about="queues" retryHref={frame.retryHref} />
            ) : null}
            {decision !== null && decision.mailedAt === null ? (
              <UnsentCallout
                opened={opened}
                text={DECISION_STANDS}
                title={decisionWords(kind.id, decision.kind).unsent}
              />
            ) : null}
            <section aria-label="Údaje žádosti" mix={boxStyle}>
              <dl mix={factsStyle}>
                <Fact label="Kontaktní e-mail">
                  {request.contactEmail} <span mix={metaStyle}>· ověřený kódem</span>
                </Fact>
                {request.role === null ? null : (
                  <Fact label="Účet chce jako">{ACCOUNT_ROLE_LABELS[request.role]}</Fact>
                )}
                {origin === null ? null : <Fact label="Odkud žádost přišla">{origin}</Fact>}
                {request.message === '' ? null : (
                  <Fact label="Zpráva">
                    <span mix={messageStyle}>{request.message}</span>
                  </Fact>
                )}
                {decision === null ? (
                  <Fact label="Navržená adresa">
                    {request.proposedAddress === null ? (
                      <span mix={metaStyle}>{keepOneLetterWords(NO_PROPOSED_ADDRESS)}</span>
                    ) : (
                      <CopyButton shown={request.proposedAddress} value={request.proposedAddress} />
                    )}
                  </Fact>
                ) : null}
              </dl>
              {isWaiting ? (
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
            {decision === null ? <Steps opened={opened} request={request} /> : null}
            {decision === null ? null : <DecisionFacts decision={decision} />}
            <div mix={boxStyle}>
              <div mix={historyBoxStyle}>
                <History label="Historie žádosti">
                  {decision?.mailedAt == null ? null : (
                    <HistoryItem time={historyTime(decision.mailedAt)}>
                      {decisionWords(kind.id, decision.kind).mailed}
                    </HistoryItem>
                  )}
                  {history.map((event) => (
                    <HistoryItem
                      key={event.id}
                      time={historyTime(event.at)}
                      who={
                        event.kind !== 'mail_failed' && event.administrator !== null
                          ? event.administrator
                          : undefined
                      }
                    >
                      {eventText(event)}
                    </HistoryItem>
                  ))}
                  <HistoryItem time={historyTime(request.verifiedAt)}>
                    Kontaktní e-mail ověřen kódem
                  </HistoryItem>
                </History>
              </div>
            </div>
          </div>
        </Layout>
        {dialog?.kind === 'name' ? (
          <NameDialog
            form={dialog.form}
            maxLength={NAME_MAX_LENGTH}
            opened={opened}
            text={tied`Oprava jména může změnit i navrženou adresu.`}
          />
        ) : null}
        {dialog?.kind === 'done' ? (
          <DoneDialog contactEmail={request.contactEmail} opened={opened} />
        ) : null}
        {dialog?.kind === 'decline' ? (
          <DeclineDialog contactEmail={request.contactEmail} form={dialog.form} opened={opened} />
        ) : null}
      </Document>
    )
  }
}
