/**
 * Hands an unexpected error to the host's error tracking, with the part of the app it came from
 * (`request`, `auth`, `data`, …). The host passes one to an app's `create<App>()`; it is the shape
 * `server/start-publikace.ts` gives it. The log line is written beside it either way.
 */
export type ReportError = (error: unknown, area: string) => void

/** An app on its own (`server.ts`, the fake app, a suite): the log line is all there is. */
export const ignoreErrors: ReportError = () => {}
