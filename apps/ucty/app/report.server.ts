/**
 * Hands an unexpected error to the host's error tracking, with the part of the app it came from
 * (`request`). The host behind `ucty.vednemesicnik.cz` will pass one to `createUcty`; the log line
 * is written beside it either way.
 */
export type ReportError = (error: unknown, area: string) => void

/** Účty on its own (`server.ts`, the fake app, the suite): the log line is all there is. */
export const ignoreErrors: ReportError = () => {}
