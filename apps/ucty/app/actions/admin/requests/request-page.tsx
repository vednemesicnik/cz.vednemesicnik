import type { Handle, RemixNode } from 'remix/component'
import { css } from 'remix/component'
import { CalloutActionsForm } from '@vednemesicnik/ui/callout-actions-form/component.tsx'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Dialog } from '@vednemesicnik/ui/dialog/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/dialog-title/component.tsx'
import { PHONE } from '@vednemesicnik/ui/page-column.ts'
import { ParentLink } from '@vednemesicnik/ui/parent-link/component.tsx'
import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { CopyButton } from '@vednemesicnik/ui/public/copy-button/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogText } from '@vednemesicnik/ui/public/dialog-text/component.tsx'
import { NewTabMark } from '@vednemesicnik/ui/public/new-tab-mark/component.tsx'
import { PendingSubmit } from '@vednemesicnik/ui/public/pending-submit/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'
import { keepOneLetterWords, tied } from '@vednemesicnik/ui/public/typography.ts'

import type {
  Decision,
  FailedMail,
  RequestEvent,
  VerifiedRequest,
} from '../../../data/requests.server.ts'
import { NO_PROPOSED_ADDRESS } from '../../../domain/address.ts'
import { type DeclineForm, type ReasonProblem } from '../../../domain/decision-form.ts'
import { entrySourceOrigin } from '../../../domain/entry-sources.ts'
import {
  NAME_MAX_LENGTH,
  type NameForm,
  type NameProblem,
  REQUEST_KIND_LABELS,
} from '../../../domain/request-form.ts'
import { calendarDate, clockTime } from '../../../domain/time.ts'
import type { SignedInAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { DETAIL_COLUMN } from '../../../ui/detail-column.ts'
import { Layout, type PageToast } from '../../../ui/layout/component.tsx'
import { Document } from '../../document.tsx'
import { RequestStatus } from './request-status.tsx'

/** A dialog standing over the page at its own address, with what was typed and what is wrong. */
export type RequestDialog =
  /** _Opravit jméno_ (`20k`). */
  | { form: NameForm; kind: 'name' }
  /** _Označit jako založené_ (`20d`), a confirmation with no field. */
  | { kind: 'done' }
  /** _Zamítnout žádost_ (`20e`). */
  | { form: DeclineForm; kind: 'decline' }

export type RequestPageProps = {
  administrator: SignedInAdministrator
  dialog?: RequestDialog
  history: readonly RequestEvent[]
  request: VerifiedRequest
  /** The report the previous request left (`20l`, `20n`, `20p`). */
  toast?: PageToast
  waiting: number
}

/* Google's Admin console, where the administrator creates the user (decision 2). */
const ADMIN_CONSOLE_URL = 'https://admin.google.com/ac/users'

const columnStyle = css(DETAIL_COLUMN)

/* `.box` in `navrh.css`. */
const boxStyle = css({
  background: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  display: 'flex',
  flexDirection: 'column',
})

/* `.facts`: the label and its value, the label over the value on a phone. */
const factsStyle = css({
  display: 'grid',
  fontSize: '14px',
  gap: '10px 20px',
  gridTemplateColumns: '180px minmax(0, 1fr)',
  margin: 0,
  padding: '16px 20px',
  '& dt': { color: 'var(--text-secondary)' },
  '& dd': { margin: 0, minWidth: 0, overflowWrap: 'anywhere' },
  [PHONE]: {
    gap: '2px',
    gridTemplateColumns: 'minmax(0, 1fr)',
    '& dd + dt': { marginTop: '10px' },
  },
})

const metaStyle = css({ color: 'var(--text-secondary)', fontSize: '13px' })

const messageStyle = css({ whiteSpace: 'pre-wrap' })

const correctStyle = css({ display: 'flex', justifyContent: 'flex-end', padding: '0 20px 14px' })

/*
 * `.steps` and `.acts` of `20-Sprava.dc.html`. A word with no space (the contact address, the
 * numbered address) breaks anywhere, as in the facts and in the design system's Dialog.
 */
const stepsStyle = css({
  color: 'var(--text-secondary)',
  display: 'flex',
  flexDirection: 'column',
  fontSize: '14px',
  gap: '8px',
  lineHeight: 1.55,
  margin: 0,
  overflowWrap: 'anywhere',
  padding: '16px 20px 16px 40px',
  '& b': { color: 'var(--text-primary)', fontWeight: 600 },
})

const actionsStyle = css({
  alignItems: 'center',
  display: 'flex',
  flexWrap: 'wrap',
  gap: '12px',
  padding: '0 20px 20px',
})

/* _Zamítnout_ stands apart at the row's end (`20c`); on a phone it wraps under the others. */
const declineSlotStyle = css({ marginInlineStart: 'auto' })

/* The reason as the applicant got it, with its line breaks (`20o`). */
const reasonStyle = css({ whiteSpace: 'pre-line' })

const historyBoxStyle = css({ padding: '10px 20px' })

/** `30. 11. 2026, 21:14`, the history's time (`20l`). */
function historyTime(instant: Temporal.Instant): string {
  return `${calendarDate(instant)}, ${clockTime(instant)}`
}

/* The e-mail a `mail_failed` row names: the notice to the administrator, or one to the applicant. */
const MAIL_FAILED: Record<FailedMail, string> = {
  declined: tied`Nepodařilo se odeslat e-mail o zamítnutí žádosti`,
  done: tied`Nepodařilo se odeslat e-mail o založení účtu`,
  notice: tied`Nepodařilo se odeslat upozornění na žádost`,
}

/* The history's row for the decision's e-mail once the mail service took it (`20n`, `20p`). */
const DECISION_MAILED: Record<Decision['kind'], string> = {
  declined: tied`E-mail o zamítnutí žádosti odeslán`,
  done: tied`E-mail o založení účtu odeslán`,
}

/*
 * What _Označit a poslat e-mail_, _Zamítnout a poslat e-mail_ and _Poslat znovu_ say while their
 * form waits: each waits on the mail service alone, since the decision is written first (09150jo4,
 * through the copywriter in `sk926xvr`).
 */
const SENDING_MAIL = tied`Odesílá se e-mail…`

/* The title of the callout while the decision's e-mail has not gone (`20p`). */
const DECISION_UNSENT: Record<Decision['kind'], string> = {
  declined: tied`E-mail o zamítnutí žádosti se nepodařilo odeslat`,
  done: tied`E-mail o založení účtu se nepodařilo odeslat`,
}

function eventText(event: RequestEvent): string {
  switch (event.kind) {
    case 'corrected':
      return 'Opraveno jméno'
    case 'done':
      return 'Žádost označena jako založená'
    case 'declined':
      return 'Žádost zamítnuta'
    case 'mail_failed':
      return MAIL_FAILED[event.mail]
  }
}

/** When and by whom the request was decided, the value of _Vyřízeno_ (`20n`, `20o`). */
function decidedText(decision: Decision): string {
  let { at, by } = decision
  return by === null
    ? tied`${calendarDate(at)} v ${clockTime(at)}`
    : tied`${calendarDate(at)} v ${clockTime(at)} · ${by}`
}

function reasonProblemText(problem: ReasonProblem): string {
  return problem === 'missing'
    ? tied`Napište důvod pro žadatele.`
    : tied`Zkraťte důvod na nejvýš 1\u00a0000 znaků.`
}

function nameProblemText(field: 'firstName' | 'lastName', problem: NameProblem): string {
  if (problem === 'missing')
    return field === 'firstName' ? tied`Napište jméno.` : tied`Napište příjmení.`
  return field === 'firstName'
    ? tied`Zkraťte jméno na nejvýš ${NAME_MAX_LENGTH} znaků.`
    : tied`Zkraťte příjmení na nejvýš ${NAME_MAX_LENGTH} znaků.`
}

/** One fact of the request: a `<dt>` and its `<dd>`. */
function Fact(handle: Handle<{ children?: RemixNode; label: string }>) {
  return () => (
    <>
      <dt>{handle.props.label}</dt>
      <dd>{handle.props.children}</dd>
    </>
  )
}

/** The two steps in the order the administrator takes them (`20c`; `20m` without an address). */
function Steps(handle: Handle<{ request: VerifiedRequest }>) {
  return () => {
    let { contactEmail, proposedAddress } = handle.props.request
    let id = String(handle.props.request.id)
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
          <ButtonLink href={routes.admin.requests.askMarkDone.href({ id })}>
            {tied`Označit jako založené`}
          </ButtonLink>
          <span mix={declineSlotStyle}>
            <ButtonLink
              href={routes.admin.requests.askDecline.href({ id })}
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

/** `20k`: the name and the surname over the request, each with its own error. */
function NameDialog(handle: Handle<{ form: NameForm; requestId: string }>) {
  return () => {
    let { form, requestId } = handle.props
    let firstError = (['firstName', 'lastName'] as const).find((field) => form.errors[field])

    function field(name: 'firstName' | 'lastName', label: string) {
      let problem = form.errors[name]
      let id = `name-${name}`
      let errorId = `${id}-error`
      return (
        <div class="vdm-field">
          <label class="vdm-field__label" for={id}>
            {label}{' '}
            <span aria-hidden="true" class="vdm-field__required">
              *
            </span>
          </label>
          <input
            aria-describedby={problem === undefined ? undefined : errorId}
            aria-invalid={problem === undefined ? undefined : 'true'}
            autocomplete="off"
            autofocus={(firstError ?? 'firstName') === name ? true : undefined}
            class={
              problem === undefined
                ? 'vdm-field__input'
                : 'vdm-field__input vdm-field__input--error'
            }
            id={id}
            name={name}
            required
            type="text"
            value={form.values[name]}
          />
          {problem === undefined ? null : (
            <span class="vdm-field__error" id={errorId}>
              {nameProblemText(name, problem)}
            </span>
          )}
        </div>
      )
    }

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>Opravit jméno</DialogTitle>
        <form
          action={routes.admin.requests.correctName.href({ id: requestId })}
          method="post"
          noValidate
        >
          <CsrfField />
          <DialogBody>
            <DialogText>{tied`Oprava jména může změnit i navrženou adresu.`}</DialogText>
            <RequiredLegend />
            {field('firstName', 'Jméno')}
            {field('lastName', 'Příjmení')}
          </DialogBody>
          <DialogActions>
            <ButtonLink
              href={routes.admin.requests.show.href({ id: requestId })}
              size="sm"
              variant="ghost"
            >
              Zrušit
            </ButtonLink>
            <Button size="sm" type="submit">
              Uložit jméno
            </Button>
          </DialogActions>
        </form>
      </Dialog>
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

/** The ids and the class the field, its error and its hint share; the id comes from the name. */
function decisionFieldParts({ error, name }: Pick<DecisionFieldProps, 'error' | 'name'>) {
  let id = `decision-${name}`
  let errorId = `${id}-error`
  let hintId = `${id}-hint`
  return {
    describedBy: error === undefined ? hintId : `${errorId} ${hintId}`,
    errorId,
    hintId,
    id,
    inputClass:
      error === undefined ? 'vdm-field__input' : 'vdm-field__input vdm-field__input--error',
  }
}

/** The error under the field, then the hint, which stays under it; their ids come from the name. */
function DecisionFieldNotes(handle: Handle<Pick<DecisionFieldProps, 'error' | 'hint' | 'name'>>) {
  return () => {
    let { error, hint, name } = handle.props
    let { errorId, hintId } = decisionFieldParts({ error, name })

    return (
      <>
        {error === undefined ? null : (
          <span class="vdm-field__error" id={errorId}>
            {error}
          </span>
        )}
        <span class="vdm-field__hint" id={hintId}>
          {hint}
        </span>
      </>
    )
  }
}

/**
 * `20e`'s one field, the reason. Focus starts in it, as in every dialog with a field; no asterisk,
 * as a dialog with one field has none.
 */
function ReasonField(handle: Handle<DecisionFieldProps>) {
  return () => {
    let { error, hint, label, name, value } = handle.props
    let { describedBy, id, inputClass } = decisionFieldParts({ error, name })

    return (
      <div class="vdm-field">
        <label class="vdm-field__label" for={id}>
          {label}
        </label>
        <textarea
          aria-describedby={describedBy}
          aria-invalid={error === undefined ? undefined : 'true'}
          autofocus
          class={`${inputClass} vdm-field__textarea`}
          defaultValue={value}
          id={id}
          name={name}
          rows={5}
        />
        <DecisionFieldNotes error={error} hint={hint} name={name} />
      </div>
    )
  }
}

/**
 * `20d`: a confirmation with no field, since the app does not know the address created in the
 * Admin console (#1222). Focus starts on _Zrušit_, so Enter on arrival confirms nothing. While the
 * decision's e-mail goes, both are locked: the decision is already written, and _Zrušit_ would
 * open the request's `20p` callout about an e-mail still on its way (09150jo4).
 */
function DoneDialog(handle: Handle<{ contactEmail: string; requestId: string }>) {
  return () => {
    let { contactEmail, requestId } = handle.props

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{tied`Označit jako založené`}</DialogTitle>
        <form action={routes.admin.requests.markDone.href({ id: requestId })} method="post">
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
                href: routes.admin.requests.show.href({ id: requestId }),
                label: 'Zrušit',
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
  handle: Handle<{ contactEmail: string; form: DeclineForm; requestId: string }>,
) {
  return () => {
    let { contactEmail, form, requestId } = handle.props
    let problem = form.errors.reason

    return (
      <Dialog maxWidth="480px">
        <DialogTitle>{tied`Zamítnout žádost`}</DialogTitle>
        <form
          action={routes.admin.requests.decline.href({ id: requestId })}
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
              cancel={{ href: routes.admin.requests.show.href({ id: requestId }), label: 'Zrušit' }}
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
          <Fact label="Vyřízeno">{decidedText(decision)}</Fact>
        </dl>
      </div>
    )
  }
}

/**
 * `20p`: the decision stands, its e-mail has not gone. It stays on every visit until the mail
 * service takes it; _Poslat znovu_ sends the same e-mail with the same key, and waits as the
 * dialogs' submits do.
 */
function UnsentCallout(handle: Handle<{ kind: Decision['kind']; requestId: string }>) {
  return () => {
    let { kind, requestId } = handle.props
    return (
      <Callout tone="error">
        <CalloutTitle>{DECISION_UNSENT[kind]}</CalloutTitle>
        <span>{tied`Rozhodnutí platí.`}</span>
        <CalloutActionsForm action={routes.admin.requests.resendMail.href({ id: requestId })}>
          <PendingSubmit label="Poslat znovu" pendingLabel={SENDING_MAIL} variant="outline" />
        </CalloutActionsForm>
      </Callout>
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
    let { administrator, dialog, history, request, toast, waiting } = handle.props
    let { decision } = request
    let id = String(request.id)
    let name = `${request.firstName} ${request.lastName}`
    let isWaiting = request.state === 'waiting'
    let since = request.decision?.at ?? request.verifiedAt
    let origin = entrySourceOrigin(request.source)

    return (
      <Document title={name}>
        <Layout
          active="requests"
          administrator={administrator}
          isInert={dialog !== undefined}
          title="Žádosti"
          toast={toast}
          waiting={waiting}
        >
          <div mix={columnStyle}>
            <ParentLink href={routes.admin.requests.index.href()}>Žádosti</ParentLink>
            {/* The name and its state on one row at every width; the name wraps (`20r`). */}
            <div class="vdm-detail-header">
              <h1 class="vdm-page-title">{name}</h1>
              <RequestStatus detail={`od ${calendarDate(since)}`} state={request.state} />
            </div>
            {decision !== null && decision.mailedAt === null ? (
              <UnsentCallout kind={decision.kind} requestId={id} />
            ) : null}
            <section aria-label="Údaje žádosti" mix={boxStyle}>
              <dl mix={factsStyle}>
                <Fact label="Kontaktní e-mail">
                  {request.contactEmail} <span mix={metaStyle}>· ověřený kódem</span>
                </Fact>
                <Fact label="Účet chce jako">{REQUEST_KIND_LABELS[request.kind]}</Fact>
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
                    href={routes.admin.requests.askCorrectName.href({ id })}
                    size="sm"
                    variant="ghost"
                  >
                    Opravit jméno
                  </ButtonLink>
                </div>
              ) : null}
            </section>
            {decision === null ? (
              <Steps request={request} />
            ) : (
              <DecisionFacts decision={decision} />
            )}
            <div mix={boxStyle}>
              <div mix={historyBoxStyle}>
                <ol aria-label="Historie žádosti" class="vdm-history">
                  {decision?.mailedAt == null ? null : (
                    <li class="vdm-history__item">
                      <span class="vdm-history__time">{historyTime(decision.mailedAt)}</span>
                      <span class="vdm-history__event">{DECISION_MAILED[decision.kind]}</span>
                    </li>
                  )}
                  {history.map((event) => (
                    <li class="vdm-history__item" key={event.id}>
                      <span class="vdm-history__time">{historyTime(event.at)}</span>
                      <span class="vdm-history__event">
                        {eventText(event)}
                        {event.kind !== 'mail_failed' && event.administrator !== null ? (
                          <span class="vdm-history__who"> · {event.administrator}</span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                  <li class="vdm-history__item">
                    <span class="vdm-history__time">{historyTime(request.verifiedAt)}</span>
                    <span class="vdm-history__event">Kontaktní e-mail ověřen kódem</span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </Layout>
        {dialog?.kind === 'name' ? <NameDialog form={dialog.form} requestId={id} /> : null}
        {dialog?.kind === 'done' ? (
          <DoneDialog contactEmail={request.contactEmail} requestId={id} />
        ) : null}
        {dialog?.kind === 'decline' ? (
          <DeclineDialog contactEmail={request.contactEmail} form={dialog.form} requestId={id} />
        ) : null}
      </Document>
    )
  }
}
