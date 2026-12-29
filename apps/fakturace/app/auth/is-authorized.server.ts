/**
 * Deciding who may use this app.
 *
 * Signing in with Google proves *who you are*. It does not prove you are allowed
 * in — a Google ID token carries no group membership at all. So authentication and
 * authorization are two separate steps, and this file is the second one.
 *
 * Everything sits behind a single function type so the policy can be swapped
 * without touching the sign-in flow:
 *
 *   - `allowlist`    — hosted-domain check plus an explicit list of e-mails.
 *                      Needs nothing external, so it is what local development uses.
 *   - `apps-script`  — asks a small Apps Script web app whether the account is in
 *                      the Workspace group named by `AUTHORIZED_GROUP`. The real
 *                      policy.
 *
 * Both fail **closed**: an empty allowlist means nobody, not everybody, and an
 * unreachable group service denies access rather than assuming the best. That is
 * the same stance `require-editor.gs` takes today.
 */

import type { AccountId } from '../domain/account.ts'

/** The identity Google vouched for, after the ID token has been verified. */
export type VerifiedGoogleProfile = {
  email: string
  emailVerified: boolean
  /** Google Workspace hosted domain, or null for a personal account. */
  hostedDomain: string | null
  name: string | null
  /** Google's stable account identifier. */
  subject: string
}

/** Who is allowed in, and under what name they appear in the app. */
export type AuthorizedPerson = {
  displayName: string
  email: string
}

/**
 * The same person, once the row that belongs to them is known.
 *
 * The group service answers about an address and knows nothing about accounts, so the id
 * is attached where the account is written — at sign-in — and carried in the session from
 * there. That is also why the ten-minute re-check in `app/middleware/auth.server.ts` keeps
 * the id it already had rather than looking one up: a re-check is about permission, not
 * about identity.
 */
export type Editor = AuthorizedPerson & { id: AccountId }

export type AuthorizationDecision =
  | { allowed: false; reason: string; retryable: boolean }
  | { allowed: true; editor: AuthorizedPerson }

export type AuthorizationCheck = (profile: VerifiedGoogleProfile) => Promise<AuthorizationDecision>

const DENIED: AuthorizationDecision = {
  allowed: false,
  reason: 'K této aplikaci nemáte přístup.',
  // A settled "no". Safe to remember for the session's authorization window.
  retryable: false,
}

const UNVERIFIED: AuthorizationDecision = {
  allowed: false,
  reason: 'Google nepotvrdil vaši e‑mailovou adresu.',
  retryable: false,
}

const UNAVAILABLE: AuthorizationDecision = {
  allowed: false,
  reason: 'Oprávnění se teď nepodařilo ověřit. Zkuste to prosím za chvíli znovu.',
  // Not a "no", a "don't know". Must never be cached, or one blip locks people
  // out for the whole window.
  retryable: true,
}

function normaliseEmail(email: string): string {
  return email.trim().toLowerCase()
}

export type AllowlistEntry = { email: string; name?: string }

/**
 * Parses `AUTHORIZED_EDITORS`: semicolon-separated e-mails, each optionally
 * followed by `=Display Name`.
 */
export function parseAllowlist(value: string): AllowlistEntry[] {
  return value
    .split(';')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '')
    .map((entry) => {
      let separator = entry.indexOf('=')
      if (separator === -1) return { email: normaliseEmail(entry) }

      return {
        email: normaliseEmail(entry.slice(0, separator)),
        name: entry.slice(separator + 1).trim(),
      }
    })
}

/**
 * Local-development policy: the account must be on the hosted domain, or named
 * explicitly in the allowlist.
 */
export function createAllowlistAuthorization(options: {
  allowedDomain: string
  editors: readonly AllowlistEntry[]
}): AuthorizationCheck {
  let byEmail = new Map(options.editors.map((editor) => [editor.email, editor]))

  return async (profile) => {
    if (!profile.emailVerified) return UNVERIFIED

    let email = normaliseEmail(profile.email)
    if (email === '') return DENIED

    let named = byEmail.get(email)
    if (named !== undefined) {
      return { allowed: true, editor: { displayName: named.name ?? profile.name ?? email, email } }
    }

    // No domain and no allowlist means NOBODY. Getting this backwards would open
    // the app to every Google account on the internet.
    if (options.allowedDomain === '') return DENIED
    if (profile.hostedDomain !== options.allowedDomain) return DENIED
    if (!email.endsWith(`@${options.allowedDomain}`)) return DENIED

    return { allowed: true, editor: { displayName: profile.name ?? email, email } }
  }
}

/** The response shape of SCRIPT__Auth__Group_Membership. */
type GroupMembershipResponse =
  | { displayName?: string; isMember: boolean; ok: true }
  | { error: string; ok: false }

/**
 * Production policy: ask the Apps Script group-membership service.
 *
 * Delegating to Apps Script rather than calling the Admin SDK from here is a
 * deliberate trade. Reading group membership needs a Workspace administrator, so
 * doing it in-process would mean a service account with domain-wide delegation and
 * the `googleapis` client. A tiny web app deployed under admin@ needs neither — on
 * this side it is one `fetch` and no new dependency.
 */
export function createAppsScriptAuthorization(options: {
  endpoint: string
  group: string
  secret: string
  timeoutMs?: number
}): AuthorizationCheck {
  return async (profile) => {
    if (!profile.emailVerified) return UNVERIFIED

    let email = normaliseEmail(profile.email)
    if (email === '') return DENIED

    try {
      let response = await fetch(options.endpoint, {
        body: JSON.stringify({ email, group: options.group, secret: options.secret }),
        // Apps Script reads `e.postData.contents` whatever the type; text/plain
        // avoids the CORS preflight that some deployments reject outright.
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        method: 'POST',
        // Apps Script answers /exec with a 302 to script.googleusercontent.com.
        redirect: 'follow',
        signal: AbortSignal.timeout(options.timeoutMs ?? 5000),
      })

      if (!response.ok) {
        console.error(`[auth] group service answered HTTP ${response.status}`)
        return UNAVAILABLE
      }

      let payload = (await response.json()) as GroupMembershipResponse

      if (!payload.ok) {
        /*
         * `unauthorized` and `unknown_group` are our own misconfiguration, not a
         * transient fault: a wrong secret does not fix itself. They still deny
         * access — everything here fails closed — but they are logged loudly,
         * because otherwise the app would quietly tell every single person to
         * "try again in a moment" forever and nobody would look at the cause.
         */
        console.error(`[auth] group service refused the request: ${payload.error}`)
        return UNAVAILABLE
      }

      if (!payload.isMember) return DENIED

      return {
        allowed: true,
        editor: { displayName: payload.displayName ?? profile.name ?? email, email },
      }
    } catch {
      // Timeout, DNS failure, malformed JSON — all "don't know", never "no".
      return UNAVAILABLE
    }
  }
}
