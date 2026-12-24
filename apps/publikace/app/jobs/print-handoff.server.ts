import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import { logLine } from '@vednemesicnik/server-kit/log-line.ts'

import type { PrintHandoffStore } from '../data/print-handoff.server.ts'
import type { DriveAccessToken } from '../drive/access-token.server.ts'
import type { PrintDrive } from '../drive/print-drive.server.ts'
import { messageOf } from './attempt.ts'
import { fillIssue } from './print-issue.server.ts'

export type PrintHandoffDependencies = {
  handoffs: PrintHandoffStore
  now: () => Temporal.Instant
  /** Drive and Sheets for one run; once `signal` aborts, every call of it ends. */
  printDrive(accessToken: string, signal: AbortSignal): PrintDrive
  token(): Promise<DriveAccessToken>
}

/** How long after its start a run begins another issue, article, text or batch of artworks. */
const STARTING_LIMIT = Temporal.Duration.from({ minutes: 4 })

/**
 * When every call still going on is cut off, so that a run ends within `RUN_LIMIT_MINUTES` however
 * slowly Google answers.
 */
const CALLS_LIMIT_MS = 9 * 60_000

/**
 * One run of the print handoff: brings the print folder of every open issue in line with what the
 * database says is approved, and writes each issue down once it is done with. An issue, an article or
 * an artwork that fails is told of in the log by its ID, makes the run a failed one and holds up no
 * other; what the time did not reach waits for the next run and is no failure.
 *
 * A run its process died in can be repeated: every copy carries its tag from the moment it exists,
 * and the next run takes those it finds.
 */
export function createPrintHandoff({
  handoffs,
  now,
  printDrive,
  token,
}: PrintHandoffDependencies): (at: Temporal.Instant) => Promise<JobReport> {
  return async (at) => {
    let deadline = now().add(STARTING_LIMIT)
    let hasTime = () => Temporal.Instant.compare(now(), deadline) < 0
    let issues = await handoffs.listOpen(at)
    if (issues.length === 0) return { error: null, summary: null }
    let access = await token()
    if (!access.ok) return { error: `No access to Drive: ${access.reason}`, summary: null }

    let drive = printDrive(access.accessToken, AbortSignal.timeout(CALLS_LIMIT_MS))
    let failures: string[] = []
    let unfinished = 0
    for (let issue of issues) {
      if (!hasTime()) {
        unfinished += 1
        continue
      }
      try {
        let filled = await fillIssue(drive, issue, { hasTime, startedAt: at })
        failures.push(...filled.failures)
        if (filled.report === null) continue
        await handoffs.record(filled.report, at)
        if (!filled.report.isComplete && filled.failures.length === 0) unfinished += 1
      } catch (error) {
        failures.push(`issue ${issue.issueId}: ${messageOf(error)}`)
      }
    }

    for (let failure of failures) console.error(`[jobs] print handoff, ${logLine(failure)}`)
    if (unfinished > 0) {
      console.warn(`[jobs] print handoff out of time: ${unfinished} issues wait for the next run`)
    }
    return {
      error:
        failures.length === 0
          ? null
          : logLine(`${failures.length} parts failed, the first: ${failures[0]}`),
      summary: null,
    }
  }
}
