import { createBodySlots } from '@vednemesicnik/server-kit/body-slots.server.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { newFormToken, type RequestCookie } from '../../../auth/request-cookie.server.ts'
import type { KindGroupStore } from '../../../data/kind-groups.server.ts'
import type { MembershipStore } from '../../../data/memberships.server.ts'
import type { ScanFiles } from '../../../data/scan-files.server.ts'
import { isMinorOn } from '../../../domain/age.ts'
import { hashSecret } from '../../../domain/code.ts'
import {
  DRAFT_KEPT_FOR,
  MEMBERSHIP_FORM_STAMP_PURPOSE,
  type MembershipForm,
  type MembershipFormErrors,
  type MembershipFormValues,
  parseMembershipForm,
} from '../../../domain/membership-form.ts'
import { contactEmail, hasErrors } from '../../../domain/request-form.ts'
import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import { atTime, calendarDate, now } from '../../../domain/time.ts'
import { MEMBERSHIP_CODE_WORDS } from '../../../mail/code-email.server.ts'
import type { AppContext } from '../../../router.ts'
import { routes } from '../../../routes.ts'
import {
  type CodeFlowDependencies,
  createCodeFlow,
  type FormRequest,
} from '../code-flow.server.tsx'
import type { FormRefusal } from '../form-refusal.ts'
import { privatePage, seeOther, sentForm } from '../private-answer.ts'
import { declarationSheet } from './declaration-sheet.server.ts'
import { DetailsPage } from './details-page.tsx'
import { DiscardedPage } from './discarded-page.tsx'
import { detailsOf, fingerprintOf, type Draft } from './draft.ts'
import { EditPage } from './edit-page.tsx'
import { createSender } from './sender.server.ts'
import { MembershipSentPage } from './sent-page.tsx'
import { SignaturePage } from './signature-page.tsx'
import { readDeclaration } from './uploaded-declaration.server.ts'
import type { UploadRefusal } from './upload-form.tsx'

export type CandidateDependencies = CodeFlowDependencies & {
  cookie: RequestCookie
  /** The association's domain, without the `@`. */
  domain: string
  /** Whether the deployment takes applications for membership at all (`requestKinds`). */
  isTaken: boolean
  kindGroups: Pick<KindGroupStore, 'all'>
  memberships: MembershipStore
  /** `APP_ORIGIN`, for the link in the notice. */
  origin: string
  reportError: ReportError
  scanFiles: ScanFiles
}

type Action = (context: AppContext) => Promise<Response>

/** The actions of the applicant's pages, which `createMembershipFormController` maps. */
export type CandidateActions = ReturnType<typeof createCandidate>

/* A whole class applies from one school's network within one lesson. */
const FORMS_PER_HOUR = 20

/* Each holds up to 8 MB, several times over while its form is read, until the file is stored. */
const UPLOADS_AT_ONCE = 4

/* What the form says to somebody whose application is no longer there (`10v`). */
const GONE_PARAMETER = 'draft'
const GONE_FORM = `${routes.form.membership.index.href()}?${GONE_PARAMETER}=gone`

function todayInPrague(): Temporal.PlainDate {
  return now().toZonedDateTimeISO('Europe/Prague').toPlainDate()
}

/**
 * The pages somebody applies for membership in the association on (`10q`–`10y`): the details, the
 * code step of the flow every public form shares (`code-flow.server.tsx`), and then what no other
 * kind has: a declaration to print and sign, whose upload sends the application.
 *
 * All of them answer 404 while the deployment takes no applications or the kind has no group in
 * Settings: nobody would see the application, and the form would only collect a birth date and an
 * address. Only the right code says that an application from the address already waits.
 */
export function createCandidate(dependencies: CandidateDependencies) {
  let { cookie, domain, isTaken, kindGroups, memberships, reportError } = dependencies
  let { membership: paths } = routes.form

  async function group(): Promise<string | undefined> {
    return isTaken ? (await kindGroups.all()).get(MEMBERSHIP_KIND.id) : undefined
  }

  function whileOpen(action: Action): Action {
    return async (context) =>
      (await group()) === undefined ? new Response('Not Found', { status: 404 }) : action(context)
  }

  let flow = createCodeFlow(dependencies, {
    cookie,
    emailWords: MEMBERSHIP_CODE_WORDS,
    formsPerHour: FORMS_PER_HOUR,
    kind: MEMBERSHIP_KIND,
    paths: {
      code: paths.code.href(),
      index: paths.index.href(),
      resend: paths.resend.href(),
      sent: paths.sent.href(),
      verify: paths.verify.href(),
    },
    prover: {
      isProven: async ({ id }) =>
        ((await memberships.find(id))?.addressVerifiedAt ?? null) !== null,
      path: paths.signature.href(),
      prove: memberships.proveAddress,
    },
    stampPurpose: MEMBERSHIP_FORM_STAMP_PURPOSE,
    submitWords: {
      label: 'Ověřit e-mail',
      noAnswer: tied`Zkuste kód ověřit znovu. Pokud už ověření prošlo, budete pokračovat podpisem.`,
      pendingLabel: tied`Ověřuje se kód…`,
    },
  })
  let send = createSender({ ...dependencies, group })
  let withBodySlot = createBodySlots(UPLOADS_AT_ONCE)

  /** Hands `action` this browser's application, once its address is proved. */
  function withDraft(action: (context: AppContext, draft: Draft) => Promise<Response>): Action {
    return whileOpen(async (context) => {
      let current = await flow.pending(context.request)
      if (current === null) return flow.noLongerPending(context.request, GONE_FORM)
      let membership = await memberships.find(current.request.id)
      if (membership === null) return seeOther(GONE_FORM)
      let { addressVerifiedAt } = membership
      if (addressVerifiedAt === null) return seeOther(paths.code.href())
      return action(context, {
        membership: { ...membership, addressVerifiedAt },
        request: current.request,
        token: current.cookie.token,
      })
    })
  }

  function detailsPage(
    context: AppContext,
    props: {
      errors?: MembershipFormErrors
      /** The form's one-time key, kept on every answer to the same form (`10g`). */
      formKey: string
      isDraftGone?: boolean
      refusal?: FormRefusal
      values: MembershipFormValues | null
    },
    status = 200,
  ) {
    return privatePage(
      context,
      <DetailsPage
        domain={domain}
        drawnAt={flow.drawnAt()}
        errors={props.errors ?? {}}
        formKey={props.formKey}
        isDraftGone={props.isDraftGone ?? false}
        refusal={props.refusal ?? null}
        values={props.values}
      />,
      status,
    )
  }

  function editPage(
    context: AppContext,
    props: {
      errors?: MembershipFormErrors
      formKey: string
      refusal?: FormRefusal
      values: MembershipFormValues
    },
    status = 200,
  ) {
    return privatePage(
      context,
      <EditPage
        errors={props.errors ?? {}}
        formKey={props.formKey}
        refusal={props.refusal ?? null}
        values={props.values}
      />,
      status,
    )
  }

  function signaturePage(
    context: AppContext,
    { membership, request }: Draft,
    state: {
      dialog?: { hasFailed: boolean }
      isCorrected?: boolean
      refusal?: UploadRefusal
    } = {},
    status = 200,
    setCookie?: string,
  ) {
    let deletedAt = membership.addressVerifiedAt.add(DRAFT_KEPT_FOR)
    return privatePage(
      context,
      <SignaturePage
        deletedAt={`${calendarDate(deletedAt)} ${atTime(deletedAt)}`}
        details={detailsOf(request, membership)}
        dialog={state.dialog}
        domain={domain}
        isCorrected={state.isCorrected ?? false}
        isMinor={isMinorOn(membership.birthDate, todayInPrague())}
        refusal={state.refusal ?? null}
        revision={newKey()}
      />,
      status,
      setCookie,
    )
  }

  /** The request a read form asks for. */
  function requestOf({ values }: MembershipForm, birthDate: string): FormRequest {
    return {
      contactEmail: contactEmail(values),
      firstName: values.firstName,
      lastName: values.lastName,
      membership: { address: values.address, birthDate, phone: values.phone },
      message: '',
      role: null,
      scope: '',
      source: null,
    }
  }

  return {
    /* `10q`; with an unverified request in the cookie, its values for _Opravit údaje_. */
    index: whileOpen(async (context) => {
      let current = await flow.pendingRequest(context)
      let membership = current === null ? null : await memberships.find(current.id)
      if (membership !== null && membership.addressVerifiedAt !== null) {
        return seeOther(paths.signature.href())
      }
      return detailsPage(context, {
        formKey: newFormToken(),
        isDraftGone: current === null && context.url.searchParams.get(GONE_PARAMETER) === 'gone',
        values: current === null || membership === null ? null : detailsOf(current, membership),
      })
    }),

    create: whileOpen(async (context) => {
      let refused = await flow.refuseBot(context)
      if (refused !== null) return refused
      let form = parseMembershipForm(sentForm(context), todayInPrague())
      let { birthDate, errors, values } = form

      let formKey = flow.formKeyOf(context)
      let resumed = await flow.resume(formKey)
      if (resumed !== null) return resumed

      if (birthDate === null || hasErrors(errors)) {
        return detailsPage(context, { errors, formKey, values }, 422)
      }
      let started = await flow.start(context, formKey, requestOf(form, birthDate))
      if (started instanceof Response) return started
      return detailsPage(context, { formKey, refusal: started, values }, 429)
    }),

    code: whileOpen(flow.code),
    resend: whileOpen(flow.resend),
    verify: whileOpen(flow.verify),

    /* `10t`. The callout of a correction is said once: a reload no longer says it. */
    signature: withDraft(async (context, draft) => {
      let value = await cookie.read(context.request)
      let isCorrected = value !== null && 'token' in value && value.notice === 'corrected'
      /* The cookie lives as long as the draft, even if the answer to the right code was lost. */
      let isKept = !isCorrected && value !== null && 'token' in value && value.isProven === true
      return signaturePage(
        context,
        draft,
        { isCorrected },
        200,
        isKept ? undefined : await cookie.write({ isProven: true, token: draft.token }),
      )
    }),

    /*
     * `10u`. The browser and the network are checked before a byte of the body is read; the
     * application is sent once the file and its row are stored.
     */
    submit: withDraft(async (context, draft) => {
      let at = now()
      if (!(await flow.reserveSend(context.request, at))) {
        return signaturePage(context, draft, { refusal: { kind: 'network' } }, 429)
      }
      let sent = await withBodySlot(async () => {
        let declaration = await readDeclaration(context.request)
        if (!declaration.ok) return declaration
        /* A page drawn before a correction in another tab: its sheet states the old details. */
        let shown = fingerprintOf(detailsOf(draft.request, draft.membership))
        if (declaration.details !== shown) return { outcome: 'corrected' } as const
        return send(draft, declaration, hashSecret(draft.token))
      })
      if ('refusal' in sent) {
        return signaturePage(context, draft, { refusal: sent.refusal }, 422)
      }
      switch (sent.outcome) {
        case 'unsaved':
          return signaturePage(context, draft, { refusal: { kind: 'unsaved' } }, 503)
        case 'gone':
          return flow.noLongerPending(context.request, GONE_FORM)
        case 'corrected':
          return seeOther(
            paths.signature.href(),
            await cookie.write({ isProven: true, notice: 'corrected', token: draft.token }),
          )
        case 'waiting':
          return seeOther(
            paths.sent.href(),
            await cookie.write({
              email: draft.request.contactEmail,
              outcome: 'waiting',
              since: calendarDate(sent.since),
              source: null,
            }),
          )
        case 'sent':
          return seeOther(
            paths.sent.href(),
            await cookie.write({
              applicationCode: sent.applicationCode,
              email: draft.request.contactEmail,
              outcome: 'sent',
              source: null,
            }),
          )
      }
    }),

    /* `10y`, the sheet alone. */
    declaration: withDraft(async (_context, { membership, request }) =>
      declarationSheet(
        detailsOf(request, membership),
        isMinorOn(membership.birthDate, todayInPrague()),
      ),
    ),

    /* `10v`. */
    edit: withDraft(async (context, { membership, request }) =>
      editPage(context, { formKey: newFormToken(), values: detailsOf(request, membership) }),
    ),

    /*
     * The same address keeps its proof and its 30 days; another one is a new request, which
     * replaces this one and proves itself by a code. Its form sent again after a lost answer finds
     * that request by the form's key, so it is looked for before the draft it replaced.
     */
    correct: whileOpen(async (context) => {
      let formKey = flow.formKeyOf(context)
      let resumed = await flow.resume(formKey)
      if (resumed !== null) return resumed

      return withDraft(async (inner, { request, token }) => {
        let form = parseMembershipForm(sentForm(inner), todayInPrague())
        let { birthDate, errors, values } = form
        if (birthDate === null || hasErrors(errors)) {
          return editPage(inner, { errors, formKey, values }, 422)
        }
        let corrected = requestOf(form, birthDate)
        if (corrected.contactEmail !== request.contactEmail) {
          let started = await flow.start(inner, formKey, corrected)
          if (started instanceof Response) return started
          return editPage(inner, { formKey, refusal: started, values }, 429)
        }
        let outcome = await memberships.correct(request.id, {
          address: values.address,
          birthDate,
          firstName: values.firstName,
          lastName: values.lastName,
          phone: values.phone,
        })
        if (outcome === 'gone') return flow.noLongerPending(inner.request, GONE_FORM)
        return seeOther(
          paths.signature.href(),
          outcome === 'corrected'
            ? await cookie.write({ isProven: true, notice: 'corrected', token })
            : undefined,
        )
      })(context)
    }),

    /* `10x`. */
    askDiscard: withDraft(async (context, draft) =>
      signaturePage(context, draft, { dialog: { hasFailed: false } }),
    ),

    discard: withDraft(async (context, draft) => {
      try {
        let outcome = await memberships.discard(draft.request.id)
        /* Sent from another tab meanwhile, say: nothing was deleted, so nothing says it was. */
        if (outcome === 'gone') return flow.noLongerPending(context.request, GONE_FORM)
      } catch (error) {
        console.error('An application for membership was not deleted by its applicant', error)
        reportError(error, 'data')
        return signaturePage(context, draft, { dialog: { hasFailed: true } }, 503)
      }
      return seeOther(paths.discarded.href(), await cookie.clear())
    }),

    discarded: whileOpen(async (context) => privatePage(context, <DiscardedPage />)),

    /* `10w`, `10s`, from the cookie; nothing to say without it. */
    sent: whileOpen(async (context) => {
      let value = await flow.outcome(context)
      if (value === null) return seeOther(paths.index.href())
      let { applicationCode, email, outcome, since } = value
      return privatePage(
        context,
        <MembershipSentPage
          domain={domain}
          email={email}
          outcome={
            outcome === 'waiting'
              ? { kind: 'waiting', since: since ?? '' }
              : { applicationCode: applicationCode ?? '', kind: 'sent' }
          }
        />,
      )
    }),
  }
}
