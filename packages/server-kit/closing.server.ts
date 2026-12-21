/**
 * How long an app's closing waits for the questions it still has out: three seconds, inside the
 * host's shutdown limit for every app (`server/register-shutdown.ts`), so the database is closed
 * by the app and not by the end of the process.
 */
const SETTLE_MS = 3000

/**
 * Waits for `work`, whose answers still write into the database, before an app closes it, and
 * goes on without it when it takes too long. What fails in it is its own to report.
 *
 * @param settleMs Replaced in tests.
 */
export async function settleBeforeClosing(
  work: readonly Promise<unknown>[],
  settleMs = SETTLE_MS,
): Promise<void> {
  let limit = new Promise((resolve) => setTimeout(resolve, settleMs).unref())
  await Promise.race([Promise.allSettled(work), limit])
}
