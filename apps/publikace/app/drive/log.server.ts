import { logLine } from '@vednemesicnik/server-kit/log-line.ts'

/**
 * One bounded line about a failed call to Google. The text can come from Google, so `logLine`
 * cleans and caps it; no token is ever passed in.
 */
export function logDriveFailure(what: string, message: string): void {
  console.error(`[drive] ${what}: ${logLine(message)}`)
}
