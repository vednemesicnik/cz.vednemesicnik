import { folderUrl, type Issue, issueState } from '../../domain/issue.ts'
import { jobState } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { PRINT_HANDOFF_JOB, PRINT_HANDOFF_TIMES, printLine } from '../../domain/print-handoff.ts'
import { now } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import type { PrintSectionView } from './detail-page.tsx'
import { articlesOf } from './page-context.ts'
import type { PageContext } from './render.tsx'

/**
 * _Podklady pro tisk_ (`12t`), on an active issue with a print folder: unfinished and closed issues
 * have none, the job skips a closed one, so its count would stand still (`12h`).
 */
export async function printOf(
  context: PageContext,
  issue: Issue,
): Promise<PrintSectionView | undefined> {
  let folderId = issue.folderIds.print
  if (issueState(issue) !== 'active' || folderId === null) return undefined
  let { printHandoffs, runs } = articlesOf(context)
  let today = now()
  let snapshot = await runs.snapshot(PRINT_HANDOFF_JOB, today)
  let state = jobState(snapshot.latest, today, PRINT_HANDOFF_TIMES, snapshot)
  return {
    folderHref: folderUrl(folderId),
    jobHref: routes.settings.jobs.show.href({ job: PRINT_HANDOFF_JOB }),
    line: printLine(await printHandoffs.summaryOf(issue.id), state, today),
  }
}
