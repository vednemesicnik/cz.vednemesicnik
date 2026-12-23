import {
  type Environment,
  isProduction,
  optionalVariable as optional,
  requiredVariable as required,
} from '@vednemesicnik/server-kit/environment.ts'
import { accountEmail, accountTokenKey } from '@vednemesicnik/server-kit/app-account/environment.ts'
import { envelopeSecret } from '@vednemesicnik/server-kit/envelope-secret.ts'
import type { EnvelopeCaller } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { appOrigin as signInOrigin } from '@vednemesicnik/server-kit/sign-in/environment.ts'

import type { TokenAudiences } from './identity-token.server.ts'

export { portalCallers } from '@vednemesicnik/server-kit/portal-waiting.server.ts'
export {
  type MailSendEndpoint,
  mailSendEndpoint,
  publicMailPerDay,
} from '@vednemesicnik/server-kit/mail/environment.ts'
export {
  authorizedDomain,
  type GoogleCredentials,
  googleCredentials,
  type GroupMembershipEndpoint,
  groupMembershipEndpoint,
  initialAdminEmail,
  sessionSecrets,
} from '@vednemesicnik/server-kit/sign-in/environment.ts'

/**
 * The app's configuration, read from the record `createPublikace` was handed and never from
 * `process.env` (`@vednemesicnik/server-kit/environment.ts` holds the rule for every Remix app,
 * `@vednemesicnik/server-kit/sign-in/environment.ts` the sign-in's variables).
 *
 * **Production never falls back.** A missing variable throws at startup, where somebody will
 * notice. Outside production the app still starts without Google, the membership service or
 * Drive, so it can be worked on with no `.env`.
 */

export { type Environment, isProduction }

/**
 * The magazine's web, the one app that may read the whole roster, by `SOURCE_SECRET_WEB`; none while it
 * is unset, which turns the path off. A secret shorter than 32 characters refuses the deployment.
 */
export function webCallers(environment: Environment): EnvelopeCaller[] {
  let secret = envelopeSecret(environment, 'SOURCE_SECRET_WEB')
  return secret === null ? [] : [{ name: 'web', secret }]
}

/**
 * Žádosti, the one app that may write to the roster, an accepted enrolment and nothing else, by
 * `SOURCE_SECRET_ZADOSTI`; none while it is unset, which turns the paths off. A secret shorter than
 * 32 characters refuses the deployment.
 */
export function zadostiCallers(environment: Environment): EnvelopeCaller[] {
  let secret = envelopeSecret(environment, 'SOURCE_SECRET_ZADOSTI')
  return secret === null ? [] : [{ name: 'zadosti', secret }]
}

/**
 * The key the links of the activity question are signed with (`ACTIVITY_LINK_SECRET`,
 * `activity-link.server.ts`); a fixed development value outside production. A secret shorter
 * than 32 characters refuses the deployment.
 */
export function activityLinkSecret(environment: Environment): string {
  let secret = envelopeSecret(environment, 'ACTIVITY_LINK_SECRET')
  if (secret !== null) return secret
  return isProduction(environment)
    ? required(environment, 'ACTIVITY_LINK_SECRET')
    : 'development-only-activity-link-secret'
}

/** Where the app is reached; `http://localhost:44100` outside production without `APP_ORIGIN`. */
export function appOrigin(environment: Environment): string {
  return signInOrigin(environment, 'http://localhost:44100')
}

/** The key the refresh token of the Drive account is encrypted with (`DRIVE_TOKEN_KEY`). */
export function driveTokenKey(environment: Environment): Buffer {
  return accountTokenKey(environment, 'DRIVE_TOKEN_KEY')
}

/** The only account the app accepts as its account on Drive, `publikace.app@` (`DRIVE_ACCOUNT_EMAIL`). */
export function driveAccountEmail(environment: Environment): string {
  return accountEmail(environment, 'DRIVE_ACCOUNT_EMAIL', 'publikace.app')
}

/**
 * The folder on the shared drive _Publikace_ that holds every issue. Optional outside
 * production; without it, creating an issue answers _Disk teď neodpovídá_ and logs why.
 */
export function issuesFolderId(environment: Environment): string {
  return isProduction(environment)
    ? required(environment, 'ISSUES_FOLDER_ID')
    : optional(environment, 'ISSUES_FOLDER_ID')
}

/**
 * The Registr spreadsheet, in which the app writes its own list and never the scripts' Vydání
 * (cz.vednemesicnik.publikace#111). Optional everywhere until the cutover: without it the Registr is skipped with one line
 * in the log and each Evidence is still written.
 */
export function registrySpreadsheetId(environment: Environment): string {
  return optional(environment, 'REGISTRY_SPREADSHEET_ID')
}

/**
 * The Doc every article is copied from, a Doc without code carrying `{{NAZEV_CLANKU}}` in its
 * body. Optional outside production; without it, creating an article answers _Zkuste článek
 * vytvořit za chvíli znovu._ and logs why.
 */
export function articleTemplateDocumentId(environment: Environment): string {
  return isProduction(environment)
    ? required(environment, 'ARTICLE_TEMPLATE_DOCUMENT_ID')
    : optional(environment, 'ARTICLE_TEMPLATE_DOCUMENT_ID')
}

/**
 * The audiences an identity token from a background job may carry: the OAuth client of the Cloud
 * project the standalone scripts run in. Required in production; any outside it.
 */
export function scriptTokenAudiences(environment: Environment): TokenAudiences {
  if (!isProduction(environment) && optional(environment, 'SCRIPT_TOKEN_AUDIENCE') === '')
    return 'any'
  return required(environment, 'SCRIPT_TOKEN_AUDIENCE')
    .split(',')
    .map((audience) => audience.trim())
    .filter((audience) => audience !== '')
}

/**
 * The account the background jobs run as, the only one whose token the job's API accepts. Outside
 * production the app's account on Drive, which is the same account.
 */
export function scriptJobAccount(environment: Environment): string {
  if (isProduction(environment)) return required(environment, 'SCRIPT_JOB_ACCOUNT').toLowerCase()
  return optional(environment, 'SCRIPT_JOB_ACCOUNT', driveAccountEmail(environment)).toLowerCase()
}

export type ReplyCheckEndpoint = { secret: string; url: string }

/**
 * The reply checker of the mailbox `publikace@` (`GAS_MAIL_REPLY_CHECK_URL`,
 * `GAS_MAIL_REPLY_CHECK_SECRET`), or the variables it lacks. A missing one does not refuse the
 * deployment: only the job that reads the replies stands still, and its failed runs say why.
 */
export function replyCheckEndpoint(
  environment: Environment,
): ReplyCheckEndpoint | { missing: string[] } {
  let url = optional(environment, 'GAS_MAIL_REPLY_CHECK_URL')
  let secret = optional(environment, 'GAS_MAIL_REPLY_CHECK_SECRET')
  if (url !== '' && secret !== '') return { secret, url }
  return {
    missing: [
      ...(url === '' ? ['GAS_MAIL_REPLY_CHECK_URL'] : []),
      ...(secret === '' ? ['GAS_MAIL_REPLY_CHECK_SECRET'] : []),
    ],
  }
}

export type JobStartEndpoint = { secret: string; url: string }

/*
 * The variables of each job's `doPost`, by the job's key as `job_runs` names it and the script's
 * name: `GAS_<NAME>_URL` and `GAS_<NAME>_SECRET`.
 */
const JOB_START_VARIABLES: Readonly<Record<string, string>> = {
  'approval-send': 'GAS_ARTICLE_APPROVALS',
}

/**
 * The `doPost` of each job that _Spustit teď_ can start (`14d`, `14e`), by the job's key: only
 * the jobs with both variables set. Optional everywhere, in production too: a job without them
 * has no button, and a missing convenience does not keep the app from starting.
 */
export function jobStartEndpoints(
  environment: Environment,
): Readonly<Record<string, JobStartEndpoint>> {
  let endpoints: Record<string, JobStartEndpoint> = {}
  for (let [job, name] of Object.entries(JOB_START_VARIABLES)) {
    let url = optional(environment, `${name}_URL`)
    let secret = optional(environment, `${name}_SECRET`)
    if (url !== '' && secret !== '') endpoints[job] = { secret, url }
  }
  return endpoints
}
