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

export type ReplyCheckEndpoint = { secret: string; url: string }

/**
 * The reply checker of the mailbox `publikace@` (`GAS_MAIL_REPLY_CHECK_URL`,
 * `GAS_MAIL_REPLY_CHECK_SECRET`), or the variables it lacks. A missing one does not refuse the
 * deployment: only the jobs that read the replies fail, and their runs say why.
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
