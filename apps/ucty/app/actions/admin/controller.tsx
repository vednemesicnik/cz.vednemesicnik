import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { localPath } from '@vednemesicnik/server-kit/sign-in/local-path.ts'

import { ADMINISTRATOR_SESSION_KEY, REFUSED_EMAIL_SESSION_KEY } from '../../auth/session.server.ts'
import { SIGN_IN_REFUSALS } from '../../auth/sign-in.ts'
import type { RequestStore } from '../../data/requests.server.ts'
import { proposeAddress } from '../../domain/address.ts'
import { hasErrors, parseNameForm } from '../../domain/request-form.ts'
import { listedStateOf } from '../../domain/request-state.ts'
import { now } from '../../domain/time.ts'
import { requireAdministrator, type SignedInAdministrator } from '../../middleware/auth.server.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'
import { ListPage } from './requests/list-page.tsx'
import { RequestPage } from './requests/request-page.tsx'
import { SettingsPage } from './settings-page.tsx'
import { SignInPage } from './sign-in-page.tsx'

export type AdminControllerDependencies = {
  /** The administrator and the notice address, from the deployment. */
  adminEmail: string
  /** Without the `@`. */
  domain: string
  requests: RequestStore
}

/* The one-line report a page leaves for the next one, read once (`20l`). */
const TOAST_SESSION_KEY = 'toast'

const NOT_FOUND = () => new Response('Not Found', { status: 404 })

/** The id in the address, when it is one a request could have. */
function requestIdOf(value: string | undefined): number | null {
  if (value === undefined || !/^[1-9][0-9]{0,15}$/.test(value)) return null
  let id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}

/** What a page of a signed-in administrator draws with, whatever its route's params. */
type PageContext = Pick<AppContext, 'get' | 'render'> & {
  auth: { identity: SignedInAdministrator }
}

/** Picks up the report the previous request left, before the page is drawn. */
function takeToast(context: PageContext): string | undefined {
  let session = context.get(Session)
  let toast = session.get(TOAST_SESSION_KEY)
  if (toast !== undefined) session.unset(TOAST_SESSION_KEY)
  return typeof toast === 'string' ? toast : undefined
}

/**
 * The administrators' pages: the requests' list (`20b`), one request (`20c`) and the correction
 * of its name (`20k`), the sign-in (`20a`), the sign-out and Settings (`20f`). Google's sign-in
 * and its return have a controller of their own (`google/controller.tsx`).
 */
export default function createAdminController({
  adminEmail,
  domain,
  requests,
}: AdminControllerDependencies) {
  /** One request's page, with the dialog over it when the name is being corrected. */
  async function requestPage(
    context: PageContext,
    id: number,
    nameForm?: Parameters<typeof RequestPage>[0]['props']['nameForm'],
  ) {
    let request = await requests.findVerified(id)
    if (request === null) return NOT_FOUND()
    let [history, counts] = await Promise.all([requests.history(id), requests.countByState()])
    return context.render(
      <RequestPage
        administrator={context.auth.identity}
        history={history}
        nameForm={nameForm}
        request={request}
        toast={nameForm === undefined ? takeToast(context) : undefined}
        waiting={counts.waiting}
      />,
      { status: nameForm !== undefined && hasErrors(nameForm.errors) ? 422 : 200 },
    )
  }

  return createController(routes.admin, {
    actions: {
      index: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let state = listedStateOf(context.url.searchParams.get('state'))
          let [counts, listed] = await Promise.all([
            requests.countByState(),
            requests.listByState(state),
          ])
          return context.render(
            <ListPage
              administrator={context.auth.identity}
              adminEmail={adminEmail}
              counts={counts}
              requests={listed}
              state={state}
            />,
          )
        },
      },

      request: {
        middleware: [requireAdministrator()],
        handler(context) {
          let id = requestIdOf(context.params.id)
          return id === null ? NOT_FOUND() : requestPage(context, id)
        },
      },

      /* `20k` at its own address; a request that no longer waits has no name to correct. */
      nameDialog: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let id = requestIdOf(context.params.id)
          let request = id === null ? null : await requests.findVerified(id)
          if (id === null || request === null) return NOT_FOUND()
          if (request.state !== 'waiting') {
            return redirect(routes.admin.request.href({ id: String(id) }), 303)
          }
          let { firstName, lastName } = request
          return requestPage(context, id, { errors: {}, values: { firstName, lastName } })
        },
      },

      /* A name saved as it stood writes nothing and leaves no toast, like _Zrušit_ (`20k`). */
      correctName: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let id = requestIdOf(context.params.id)
          if (id === null) return NOT_FOUND()
          let form = parseNameForm(context.get(FormData) as FormData)
          if (hasErrors(form.errors)) {
            /* A request that stopped waiting meanwhile gets no dialog back, as on `GET` (`20k`). */
            let request = await requests.findVerified(id)
            if (request === null) return NOT_FOUND()
            if (request.state !== 'waiting') {
              return redirect(routes.admin.request.href({ id: String(id) }), 303)
            }
            return requestPage(context, id, form)
          }

          let { firstName, lastName } = form.values
          let correction = await requests.correctName(
            id,
            { firstName, lastName, proposedAddress: proposeAddress(firstName, lastName, domain) },
            context.auth.identity.id,
            now(),
          )
          if (correction.outcome === 'gone') return NOT_FOUND()
          if (correction.outcome === 'corrected') {
            context.get(Session).flash(TOAST_SESSION_KEY, 'Jméno je opravené.')
          }
          return redirect(routes.admin.request.href({ id: String(id) }), 303)
        },
      },

      signIn(context) {
        let params = context.url.searchParams
        let redirectTo = localPath(params.get('redirectTo'))
        let errorParam = params.get('error')
        let error = SIGN_IN_REFUSALS.find((code) => code === errorParam)

        // Somebody already in has nothing to do here, unless there is a refusal to read.
        if (context.auth.ok && error === undefined) {
          return redirect(redirectTo ?? routes.admin.index.href(), 303)
        }

        let refusedEmail = context.get(Session).get(REFUSED_EMAIL_SESSION_KEY)
        return context.render(
          <SignInPage
            domain={domain}
            error={error}
            redirectTo={redirectTo}
            refusedEmail={typeof refusedEmail === 'string' ? refusedEmail : undefined}
          />,
        )
      },

      /** The id is rotated, so the old one cannot be replayed, and its row goes with it. */
      signOut(context) {
        let session = context.get(Session)
        session.unset(ADMINISTRATOR_SESSION_KEY)
        session.regenerateId(true)
        return redirect(routes.admin.signIn.href(), 303)
      },

      settings: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let { waiting } = await requests.countByState()
          return context.render(
            <SettingsPage
              administrator={context.auth.identity}
              adminEmail={adminEmail}
              waiting={waiting}
            />,
          )
        },
      },
    },
  })
}
