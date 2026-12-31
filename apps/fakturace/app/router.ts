import { constants } from 'node:zlib'
import type { Database } from 'remix/data-table'
import { asyncContext } from 'remix/middleware/async-context'
import { compression } from 'remix/middleware/compression'
import { cop } from 'remix/middleware/cop'
import { csrf } from 'remix/middleware/csrf'
import type { logger } from 'remix/middleware/logger'
import { session } from 'remix/middleware/session'
import { createRouter, type MiddlewareContext, type RequestContext } from 'remix/router'
import { loadAccountStatus } from '@vednemesicnik/server-kit/app-account/account-status.server.ts'
import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import type { AccountConsent } from '@vednemesicnik/server-kit/app-account/consent.server.ts'
import { loadFailingJobs } from '@vednemesicnik/server-kit/jobs/failing-jobs.server.ts'
import type { JobRunner } from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import type { JobRunStore } from '@vednemesicnik/server-kit/jobs/job-runs.server.ts'
import { readForm } from '@vednemesicnik/server-kit/middleware/read-form.server.ts'
import { referrerPolicy } from '@vednemesicnik/server-kit/middleware/referrer-policy.ts'
import { render } from '@vednemesicnik/server-kit/middleware/render.ts'
import { provideRunningVersion } from '@vednemesicnik/server-kit/middleware/running-version.ts'
import { createSettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { serveAssets } from '@vednemesicnik/server-kit/middleware/serve-assets.server.ts'
import { serveFavicons } from '@vednemesicnik/server-kit/middleware/serve-favicons.server.ts'
import { runningVersion } from '@vednemesicnik/server-kit/running-version.ts'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import type { AdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import type { MembershipCheck } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import createAuthController from './actions/auth/controller.tsx'
import createGoogleController from './actions/auth/google/controller.tsx'
import controller from './actions/controller.tsx'
import customersController from './actions/customers/controller.ts'
import recurrenceController from './actions/customers/recurrence/controller.ts'
import invoicesController from './actions/invoices/controller.ts'
import registryController from './actions/registry/controller.ts'
import createAccessController from './actions/settings/access/controller.ts'
import createAccountController from './actions/settings/account/controller.ts'
import createSettingsController from './actions/settings/controller.ts'
import createInvoicingController from './actions/settings/invoicing/controller.ts'
import createJobsController from './actions/settings/jobs/controller.ts'
import createOrganizationController from './actions/settings/organization/controller.ts'
import { createRenderSettings } from './actions/settings/render-settings.tsx'
import createSignaturesController from './actions/settings/signatures/controller.ts'
import signatureController from './actions/signature/controller.ts'
import type { Assets } from './assets.ts'
import { createAccess } from './auth/access.server.ts'
import {
  createChooseAccountCookie,
  createSessionCookie,
  createSessionStorage,
  createSignedInUntilCookie,
} from './auth/session.server.ts'
import type { AskSignerStanding } from './auth/signer-standing.server.ts'
import type { AccessGroupStore } from './data/access-groups.server.ts'
import type { InvoiceRepository } from './data/invoice-repository.ts'
import type { SignatureStore } from './data/signatures.server.ts'
import { MAX_SIGNATURE_BYTES } from './domain/public/signature-upload.ts'
import {
  appOrigin,
  authorizedDomain,
  type Environment,
  googleCredentials,
} from './environment.server.ts'
import type { GasServices } from './gas/services.server.ts'
import type { JobKey } from './jobs/jobs.ts'
import { watchedJobs } from './jobs/watched-jobs.server.ts'
import { isAdministrator, loadEditor, refusedForm } from './middleware/auth.server.ts'
import { loadDocuments } from './middleware/documents.server.ts'
import { takeFailedDownload } from './middleware/failed-download.server.ts'
import { takeWaitingDownload } from './middleware/waiting-download.server.ts'
import { loadMail } from './middleware/mail.server.ts'
import { loadOrigin } from './middleware/origin.server.ts'
import { catchProblems } from './middleware/problems.server.tsx'
import { loadRegistry } from './middleware/registry.server.ts'
import { loadRepository } from './middleware/repository.server.ts'
import { logRequests } from './middleware/request-log.server.ts'
import { loadSignatures } from './middleware/signatures.server.ts'
import { takeToasts } from './middleware/toasts.server.ts'
import type { Registry } from './registry/registry.server.ts'
import { routes } from './routes.ts'

/** The context every controller sees, which a controller's test builds a stack of its own for. */
export type AppContext = MiddlewareContext<
  [
    ReturnType<typeof logger>,
    ReturnType<typeof render>,
    ReturnType<typeof provideRunningVersion>,
    ReturnType<typeof readForm>,
    ReturnType<typeof session>,
    ReturnType<typeof loadEditor>,
    ReturnType<typeof loadAccountStatus>,
    ReturnType<typeof loadFailingJobs>,
    ReturnType<typeof loadOrigin>,
    ReturnType<typeof loadRepository>,
    ReturnType<typeof loadDocuments>,
    ReturnType<typeof loadMail>,
    ReturnType<typeof loadRegistry>,
    ReturnType<typeof loadSignatures>,
    ReturnType<typeof catchProblems>,
    ReturnType<typeof takeToasts>,
    ReturnType<typeof takeFailedDownload>,
    ReturnType<typeof takeWaitingDownload>,
  ]
>

declare module 'remix/router' {
  interface RouterTypes {
    context: AppContext
  }
}

export type AppDependencies = {
  /** The groups whose members work with invoices, kept by an administrator in Settings. */
  accessGroups: AccessGroupStore
  /** The account the accountant's sheet is written as. */
  account: AppAccount
  accountConsent: AccountConsent
  administrators: AdministratorStore
  /** Whether the person who signs for the association is in one of those groups, asked anew. */
  askSignerStanding: AskSignerStanding
  assets: Assets
  /** The membership service (`SCRIPT__Auth__Group_Membership`), or its fake, group names recorded. */
  checkMembership: MembershipCheck
  database: Database
  environment: Environment
  /** The suite's and the fake app's Google, in place of Google itself. */
  fakeGoogle?: FakeGoogle
  /** What the membership service answered lately, asked on every request. */
  groupAnswers: GroupAnswers
  jobRunner: JobRunner<JobKey>
  jobRuns: JobRunStore
  registry: Registry
  repository: InvoiceRepository
  services: GasServices
  /** The accountant's sheet; `null` while the deployment names none. */
  sheetHref: string | null
  signatures: SignatureStore
}

/** The app's router, on what `createFakturace` hands it. */
export function createAppRouter(dependencies: AppDependencies) {
  let {
    accessGroups,
    account,
    administrators,
    assets,
    database,
    environment,
    jobRuns,
    repository,
    services,
  } = dependencies
  let origin = appOrigin(environment)
  let domain = authorizedDomain(environment)
  let credentials = googleCredentials(environment)
  let signedInUntil = createSignedInUntilCookie(environment)
  let chooseAccount = createChooseAccountCookie(environment)
  let access = createAccess(dependencies.groupAnswers, accessGroups)

  let router = createRouter<AppContext>({
    /*
     * Ordering matters:
     *   - `logRequests()` outermost, so what it reports is the status and duration the
     *     browser actually saw, including a favicon and including a refusal; the sign-in and
     *     the searches lose their query there,
     *   - `referrerPolicy()` right under it, so every answer carries the header, a refusal too,
     *   - `cop()` before anything that acts on a POST: a form sent from another site is refused
     *     by its `Sec-Fetch-Site`, else its `Origin`,
     *   - `compression()` above the assets rather than below, because the
     *     stylesheet and the modules are the largest things this app sends; Brotli at quality 4, as the other apps,
     *     since Node's default of 11 costs too much per request on one shared CPU,
     *   - fast exits next, so neither a favicon nor a built module touches the
     *     session store — see `serveAssets`, which also leaves the assets in the context for
     *     the page shell,
     *   - `asyncContext()` above everything that draws a page and before `csrf()`, so
     *     `<CsrfField />` can reach the token without every page being handed it as a prop,
     *   - `readForm()` before anything that reads a submitted body,
     *   - `session()` before `loadEditor()`, which resolves identity out of it, and before
     *     `csrf()`, whose token lives in it,
     *   - `loadEditor()` before `csrf()`, so a refused form can tell a lost sign-in apart, and before
     *     `loadAccountStatus()`, which tells an administrator alone,
     *   - `loadFailingJobs()` under it, since a job that waits for the account is told by the
     *     account's banner.
     *
     * The signature upload is the only file this app accepts, so its 500 kB cap is
     * enforced at the parser rather than after the bytes are already in memory. The
     * domain check re-applies it, because a domain rule should not depend on
     * middleware configuration to hold.
     */
    middleware: [
      logRequests(),
      referrerPolicy(),
      cop(),
      compression({ brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } } }),
      serveFavicons(),
      serveAssets(assets),
      asyncContext(),
      render(assets),
      provideRunningVersion(runningVersion(environment, 'fakturace')),
      readForm({ maxFileSize: MAX_SIGNATURE_BYTES, maxFiles: 1 }),
      session(createSessionCookie(environment), createSessionStorage(database)),
      loadEditor({ access, administrators, people: repository }, { origin, signedInUntil }),
      csrf({
        // Behind a TLS-terminating proxy the request's own URL says `http:`.
        origin,
        onError: (_reason, context) => refusedForm(context as RequestContext),
      }),
      loadAccountStatus(account, isAdministrator),
      loadFailingJobs(jobRuns, { now: () => Temporal.Now.instant(), watchedBy: watchedJobs }),
      loadOrigin(origin),
      loadRepository(repository),
      loadDocuments(services.pdf),
      loadMail(services.mail),
      loadRegistry(dependencies.registry),
      loadSignatures(dependencies.signatures),
      // Last of the loaders, so it wraps every controller — and inside `render()`, whose
      // `context.render` it needs to draw the refusal as a page.
      catchProblems(),
      // After `session()`, whose store it reads, and before the controllers, so the
      // message is cleared while the session can still be written back.
      takeToasts(),
      takeFailedDownload(),
      takeWaitingDownload(),
    ],
  })

  router.map(routes, controller)
  router.map(
    routes.auth,
    createAuthController({
      chooseAccount,
      domain,
      signedInUntil,
    }),
  )
  router.map(
    routes.auth.google,
    createGoogleController({
      access,
      administrators,
      chooseAccount,
      credentials,
      domain,
      fake: dependencies.fakeGoogle,
      origin,
      people: repository,
      signedInUntil,
    }),
  )
  router.map(routes.invoices, invoicesController)
  router.map(routes.customers, customersController)
  router.map(routes.customers.recurrence, recurrenceController)
  router.map(routes.registry, registryController)
  let settingsChanges = createSettingsChangeStore(database)
  let renderSettings = createRenderSettings({
    accessGroups,
    account,
    administrators,
    domain,
    jobRuns,
    settingsChanges,
    sheetHref: dependencies.sheetHref,
  })
  let settingsDependencies = {
    accessGroups,
    administrators,
    askSignerStanding: dependencies.askSignerStanding,
    checkMembership: dependencies.checkMembership,
    domain,
    renderSettings,
    settingsChanges,
  }
  router.map(routes.settings, createSettingsController(settingsDependencies))
  router.map(routes.settings.access, createAccessController(settingsDependencies))
  router.map(
    routes.settings.account,
    createAccountController({ account, accountConsent: dependencies.accountConsent }),
  )
  router.map(
    routes.settings.jobs,
    createJobsController({ jobRunner: dependencies.jobRunner, jobRuns }),
  )
  router.map(routes.settings.organization, createOrganizationController(renderSettings))
  router.map(routes.settings.invoicing, createInvoicingController(renderSettings))
  router.map(routes.settings.signatures, createSignaturesController(settingsDependencies))
  router.map(routes.signature, signatureController)

  return router
}
