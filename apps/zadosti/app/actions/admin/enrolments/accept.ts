import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { EnrolmentStore } from '../../../data/enrolments.server.ts'
import {
  ACCEPT_FIELDS,
  EMPTY_ACCEPT_FORM,
  NEW_PERSON,
  parseAcceptForm,
} from '../../../domain/acceptance-form.ts'
import { hasErrors } from '../../../domain/request-form.ts'
import type { Acceptance } from '../../../domain/roster.ts'
import { now } from '../../../domain/time.ts'
import { requireDecider } from '../../../middleware/auth.server.ts'
import type { Roster } from '../../../roster/roster.server.ts'
import { routes } from '../../../routes.ts'
import { backToRequest } from '../requests/back-to-request.ts'
import type { DecideRequest } from '../requests/decide-request.ts'
import type { DecisionQueue } from '../requests/decision-queue.ts'
import { type OpenedRequest, viewParameters } from '../requests/queue-view.ts'
import type { PageContext } from '../requests/request-access.tsx'
import type { EnrolmentPages } from './pages.tsx'
import type { EnrolmentDialog } from './request-page.tsx'
import { earlierAcceptance } from './roster-words.ts'
import { settleAttempt } from './settle-attempt.ts'
import type { FindWaitingEnrolment, WaitingEnrolment } from './waiting-enrolment.ts'

export type AcceptDependencies = {
  decide: DecideRequest
  enrolments: Pick<EnrolmentStore, 'clearAttempt' | 'noteAttempt' | 'recordUnconfirmed'>
  findWaiting: FindWaitingEnrolment
  oneDecisionAtATime: DecisionQueue
  pages: EnrolmentPages
  roster: Roster
}

/** Set on the dialog's address by a refusal the roster no longer allows (`22m`). */
const FROM_PARAM = 'from'
const FROM_REFUSAL = 'refuse'

export function finishInsteadOfRefusingHref({ id, view }: OpenedRequest): string {
  return routes.admin.enrolments.askAccept.href(
    { id },
    { searchParams: { ...viewParameters(view), [FROM_PARAM]: FROM_REFUSAL } },
  )
}

/** @param attemptedAt When an acceptance nobody confirmed was sent, if one was. */
function unanswered(attemptedAt: Temporal.Instant | null): EnrolmentDialog {
  return { block: { kind: attemptedAt === null ? 'accept' : 'finish' }, kind: 'blocked' }
}

function erased({ enrolment }: WaitingEnrolment): EnrolmentDialog {
  return { block: { attemptedAt: enrolment.attemptedAt, kind: 'erased' }, kind: 'blocked' }
}

/** The dialog over the enrolment, whichever of its forms the roster's answer gives (`22d`–`22l`). */
export function askAccept({ enrolments, findWaiting, pages, roster }: AcceptDependencies) {
  return createAction(routes.admin.enrolments.askAccept, {
    middleware: [requireDecider()],
    async handler(context) {
      let found = await findWaiting(context, { isDecision: false })
      if (found instanceof Response) return found
      let show = (dialog: EnrolmentDialog) =>
        pages.request(context, found.id, { dialog, status: 200 })

      let outcome = await roster.lookUp(found.question)
      if (outcome.kind === 'unanswered') return show(unanswered(found.enrolment.attemptedAt))
      let { lookup } = outcome
      if (lookup.earlier?.kind === 'erased') return show(erased(found))
      if (lookup.earlier?.kind === 'accepted') {
        return show({
          acceptance: lookup.earlier.acceptance,
          isFromRefusal: context.url.searchParams.get(FROM_PARAM) === FROM_REFUSAL,
          kind: 'finish',
        })
      }
      await settleAttempt(enrolments, found)
      return show({
        form: EMPTY_ACCEPT_FORM,
        kind: 'accept',
        lookup,
        notice: found.enrolment.attemptedAt === null ? null : 'not-written',
      })
    },
  })
}

/**
 * Accepts the enrolment: the roster first, then the decision, then the e-mail. The attempt is
 * noted before the call, so whatever cuts it short leaves an enrolment that says its acceptance is
 * unconfirmed, and Publikace writes one enrolment once however often it is asked. An earlier
 * acceptance it already has wins over what was chosen now.
 */
export function accept(dependencies: AcceptDependencies) {
  let { decide, enrolments, findWaiting, oneDecisionAtATime, pages, roster } = dependencies

  /** Finishes with what the roster has already, and says so when it is not what was chosen. */
  function finish(
    context: PageContext,
    { enrolment, request }: WaitingEnrolment,
    acceptance: Acceptance,
    isChoiceUnused: boolean,
  ) {
    return decide(
      context,
      request,
      { acceptance, kind: 'done' },
      isChoiceUnused
        ? {
            message: tied`Platí ${earlierAcceptance(enrolment.attemptedAt)}. Nový výběr se nepoužil.`,
            tone: 'error',
          }
        : undefined,
    )
  }

  async function handle(context: PageContext & { params: { id?: string } }): Promise<Response> {
    let found = await findWaiting(context, { isDecision: true })
    if (found instanceof Response) return found
    let { enrolment, id, question } = found
    let show = (dialog: EnrolmentDialog, status: 200 | 422 = 200) =>
      pages.request(context, id, { dialog, status })

    let sent = context.get(FormData) as FormData
    let isFinishing = sent.has(ACCEPT_FIELDS.finish)
    let outcome = await roster.lookUp(question)
    if (outcome.kind === 'unanswered') return show(unanswered(enrolment.attemptedAt))
    let { lookup } = outcome
    if (lookup.earlier?.kind === 'erased') return show(erased(found))
    if (lookup.earlier?.kind === 'accepted') {
      return finish(context, found, lookup.earlier.acceptance, !isFinishing)
    }
    let isEarlierOnItsWay = (await settleAttempt(enrolments, found)) !== null
    if (isFinishing) {
      return show({ form: EMPTY_ACCEPT_FORM, kind: 'accept', lookup, notice: 'not-written' })
    }

    let { form, kind } = parseAcceptForm(sent, lookup)
    if (kind === 'changed') return show({ form, kind: 'accept', lookup, notice: 'changed' })
    if (hasErrors(form.errors)) {
      return show({ form, kind: 'accept', lookup, notice: null }, 422)
    }

    let person = context.auth.identity
    let at = now()
    let earlierAttempt = isEarlierOnItsWay ? enrolment.attemptedAt : null
    await enrolments.noteAttempt(id, at)
    let answer = await roster.accept({
      ...question,
      acceptedBy: { email: person.email, name: person.displayName },
      personId: form.values.choice === NEW_PERSON ? null : form.values.choice,
      roleIds: form.values.roleIds,
      seenPersonIds: lookup.people.map((each) => each.id),
    })
    switch (answer.kind) {
      case 'accepted':
        return finish(context, found, answer.acceptance, answer.isRepeated)
      case 'unanswered':
        await enrolments.recordUnconfirmed(id, person.id, at)
        flashToast(context, {
          message: tied`Přijetí není potvrzené.`,
          tone: 'error',
        })
        return backToRequest(context, id)
      /* This attempt wrote nothing; an earlier unconfirmed one stays unconfirmed. */
      case 'refused':
        await enrolments.noteAttempt(id, earlierAttempt)
        return show({ form, kind: 'accept', lookup, notice: 'refused' })
      case 'erased':
        await enrolments.noteAttempt(id, earlierAttempt)
        return show(erased(found))
      case 'changed': {
        await enrolments.noteAttempt(id, earlierAttempt)
        let again = await roster.lookUp(question)
        if (again.kind === 'unanswered') return show(unanswered(earlierAttempt))
        return show({
          form: { errors: {}, values: { choice: null, roleIds: form.values.roleIds } },
          kind: 'accept',
          lookup: again.lookup,
          notice: 'changed',
        })
      }
    }
  }

  return createAction(routes.admin.enrolments.accept, {
    middleware: [requireDecider()],
    handler: (context) => oneDecisionAtATime(context.params.id, () => handle(context)),
  })
}
