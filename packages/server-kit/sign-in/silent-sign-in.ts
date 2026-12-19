/**
 * How long after a silent attempt the next request without a session goes to the sign-in page
 * instead: one attempt per visit, so a failed one is not repeated until the person acts.
 */
export const SILENT_ATTEMPT_PAUSE = Temporal.Duration.from({ minutes: 10 })

/**
 * Google's answers to `prompt=none` that only say the person has to choose: no Google session,
 * several accounts, or a step that needs them. A silent attempt ending in one is no error.
 */
export const QUIET_GOOGLE_ERRORS = [
  'account_selection_required',
  'consent_required',
  'interaction_required',
  'login_required',
] as const

export type QuietGoogleError = (typeof QUIET_GOOGLE_ERRORS)[number]

/** Whether the `error` of a return from Google is one of `QUIET_GOOGLE_ERRORS`. */
export function isQuietGoogleError(code: unknown): code is QuietGoogleError {
  return (QUIET_GOOGLE_ERRORS as readonly unknown[]).includes(code)
}

/** The query parameter that makes the way to Google a silent attempt. */
export const SILENT_PARAM = 'silent'

/** The way to Google without a click, coming back to `redirectTo`. */
export function silentStartPath(startPath: string, redirectTo: string): string {
  return `${startPath}?${new URLSearchParams({ [SILENT_PARAM]: '1', redirectTo })}`
}

/** The sign-in page as a failed silent attempt shows it: no message, and where it was headed. */
export function quietSignInPath(signInPath: string, redirectTo: string | undefined): string {
  return redirectTo === undefined
    ? signInPath
    : `${signInPath}?${new URLSearchParams({ redirectTo })}`
}
