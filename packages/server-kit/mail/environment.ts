import {
  type Environment,
  isProduction,
  optionalVariable,
  requiredVariable,
} from '../environment.ts'

/** Where a mailbox's Mailer answers, and the secret its envelope is signed with. */
export type MailSendEndpoint = { secret: string; url: string }

/**
 * The Mailer of the app's mailbox (`GAS_MAIL_SEND_URL`, `GAS_MAIL_SEND_SECRET`), required in
 * production. Outside it `null` when either is missing: the app then sends nothing and logs each
 * e-mail as not sent.
 */
export function mailSendEndpoint(environment: Environment): MailSendEndpoint | null {
  if (isProduction(environment)) {
    return {
      secret: requiredVariable(environment, 'GAS_MAIL_SEND_SECRET'),
      url: requiredVariable(environment, 'GAS_MAIL_SEND_URL'),
    }
  }
  let url = optionalVariable(environment, 'GAS_MAIL_SEND_URL')
  let secret = optionalVariable(environment, 'GAS_MAIL_SEND_SECRET')
  return url === '' || secret === '' ? null : { secret, url }
}

/**
 * The most e-mails an app's public pages may start in a day (`PUBLIC_MAIL_PER_DAY`), `fallback`
 * when unset. A value that is not a positive whole number throws, in production and outside it
 * alike: a cap that silently became no cap is the failure this exists against.
 */
export function publicMailPerDay(environment: Environment, fallback: number): number {
  let value = optionalVariable(environment, 'PUBLIC_MAIL_PER_DAY')
  if (value === '') return fallback
  let parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error('PUBLIC_MAIL_PER_DAY musí být kladné celé číslo.')
  }
  return parsed
}
