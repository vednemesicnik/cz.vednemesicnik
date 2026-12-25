/**
 * The print folder of an issue made in the app (cz.vednemesicnik.publikace#110, `12t`): `_Podklady_pro_tisk`, which
 * the app's own job fills with copies of the approved texts and of the artworks with consent. The
 * database keeps what was copied, and the issue detail says how fresh the folder is and how much it
 * holds. The wording went through the copywriter (`84m2ye59`) and stands in the drawing (`12a`,
 * `12t`).
 */

import type { ExactTimes } from '@vednemesicnik/server-kit/jobs/job-schedule.ts'
import type { JobState } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { RUN_LIMIT_MINUTES } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { exactNextText } from '@vednemesicnik/server-kit/jobs/job-tag.ts'
import { atTime, formatDate, formatDayMonth, formatDay, pragueYear } from './time.ts'
import { NBSP, tied } from '@vednemesicnik/ui/public/typography.ts'

/** The job, as `job_runs` names it, and what a person reads of it (`14d`). */
export const PRINT_HANDOFF_JOB = 'print-handoff'
export const PRINT_HANDOFF_JOB_NAME = 'Podklady pro tisk'
export const PRINT_HANDOFF_SUMMARY = tied`schválené texty a díla do složky pro grafika`

/**
 * Every hour at half past, since the replies that approve a text or an artwork are read every
 * half an hour and the designer waits for the rest. At half past, because the comment digest and the
 * proofreaders' digest start on the hour. A run missed or broken off is made up for however late.
 */
export const PRINT_HANDOFF_TIMES: ExactTimes = { minute: 30 }

/**
 * How long an issue is left to a run of `SCRIPT__Publication__Print_Handoff` that took it
 * (`print_handoffs.claimed_at`): the script's run can still be copying when the app that replaces
 * it starts, and both at once would copy everything twice.
 */
export const SCRIPT_HOLD_MINUTES = RUN_LIMIT_MINUTES

/**
 * The issues one run may take, those gone through longest ago first. More than the open issues of a
 * few months.
 */
export const ISSUES_PER_RUN = 20

/**
 * The key in a copy's `appProperties` that names what it is a copy of. Before it copies, the job
 * looks in the print folder for a file with that tag and takes it, so a run that died between
 * copying and writing it down does not leave a second copy beside the first.
 */
export const COPY_PROPERTY = 'publikaceHandoff'

/** The tag of an issue's _Podklady_ sheet. */
export function sheetTag(issueId: string): string {
  return `sheet_${issueId}`
}

/** The tag of an article's folder inside the print folder. */
export function articleFolderTag(articleId: string): string {
  return `article_${articleId}`
}

/** The tag of an artwork group's folder inside the print folder (cz.vednemesicnik.publikace#133). */
export function groupFolderTag(groupId: string): string {
  return `group_${groupId}`
}

/** The tag of the copy of one approved final version of an article. */
export function textCopyTag(articleId: string, finalVersionId: string): string {
  return `text_${articleId}_${finalVersionId}`
}

/** The final version of the article a tag names, or `null` for the tag of anything else. */
export function textCopyVersion(tag: string | null, articleId: string): string | null {
  let prefix = textCopyTag(articleId, '')
  return tag?.startsWith(prefix) ? tag.slice(prefix.length) : null
}

/**
 * The tag of a copy of the article's Doc that is not yet known to be the approved version. It
 * lasts for a part of one run; one found later was left by a run that died, and is never used.
 */
export function textDraftTag(articleId: string): string {
  return `draft_${articleId}`
}

/**
 * The tag of a copy made for one approved final version whose Doc cannot be compared. It waits in the
 * bin until Drive would list an edit made before it.
 */
export function textWaitingTag(articleId: string, finalVersionId: string): string {
  return `waiting_${articleId}_${finalVersionId}`
}

/**
 * How long after an edit Drive is trusted to list it. On 24 December 2026 one was still missing after
 * 135 seconds. Shorter than the hour between two runs, so that the next one finds the wait over.
 */
export const EDIT_LISTED_MINUTES = 30

/** The tag of the copy of one artwork. */
export function artworkCopyTag(artworkId: string): string {
  return `artwork_${artworkId}`
}

export function isArtworkCopyTag(tag: string | null): boolean {
  return tag?.startsWith(artworkCopyTag('')) === true
}

/** The job's words when a run fails (`14e`, `14i`), from the copywriter (`84m2ye59`). */
export const PRINT_HANDOFF_FAILED_CALLOUT = tied`Úloha skončila s chybou. V podkladech pro tisk mohou chybět některé schválené texty nebo díla.`
export const PRINT_HANDOFF_FAILED_EVENT = 'Skončila s chybou'
export const PRINT_HANDOFF_BANNER = tied`Podklady pro tisk se teď nemusí doplňovat o nově schválené texty a díla.`

export const PRINT_SECTION_TITLE = 'Podklady pro tisk'

/**
 * What the print folder holds, as the job last wrote it down. `filledAt` is the start of the last run
 * that got through the whole issue, and a later one cut short may have changed the counts.
 */
export type PrintSummary = { artworks: number; filledAt: Temporal.Instant; texts: number }

/** _1 text_, _2 texty_, _5 textů_ — the form follows each number on its own (`12t`). */
function textsCount(count: number): string {
  if (count === 1) return '1 text'
  if (count >= 2 && count <= 4) return `${count} texty`
  return `${count} textů`
}

/** _1 dílo_, _2 díla_, _5 děl_. */
function artworksCount(count: number): string {
  if (count === 1) return '1 dílo'
  if (count >= 2 && count <= 4) return `${count} díla`
  return `${count} děl`
}

/** A part of the line keeps its words together; the line breaks only between parts (`12t`). */
function unbroken(text: string): string {
  return text.replaceAll(' ', NBSP)
}

/**
 * What the folder holds: an empty kind is left out, and an empty folder says so in words rather
 * than in two zeros (`84m2ye59`).
 */
export function contentsText(texts: number, artworks: number): string {
  if (texts === 0 && artworks === 0) return 'Zatím žádné texty ani díla'
  if (texts === 0) return artworksCount(artworks)
  if (artworks === 0) return textsCount(texts)
  return `${textsCount(texts)} a ${artworksCount(artworks)}`
}

/**
 * _poslední úplná aktualizace dnes v 6:00_, _13. 11. v 6:00_ on another day, with the year in
 * another year. _Úplná_ because a run that did not get through the whole issue does not move it, though it
 * may have changed a part of the folder (`kfqnbaxe`). The one plain space, before the day, is where
 * the part breaks when a line of a narrow phone cannot hold it.
 */
export function lastFullUpdateText(filledAt: Temporal.Instant, today: Temporal.Instant): string {
  let day =
    formatDay(filledAt, today) === 'dnes'
      ? 'dnes'
      : pragueYear(filledAt) === pragueYear(today)
        ? formatDayMonth(filledAt)
        : formatDate(filledAt)
  return `${unbroken('poslední úplná aktualizace')} ${unbroken(`${day} ${atTime(filledAt)}`)}`
}

/** The last part of the line: what the job does now. Its links lead to the job's history (14e). */
export type PrintJobPart = { isLink: boolean; text: string }

/**
 * Missed runs beat an error, which beats the next run, as the tag in `14d` does. While a run is under
 * way, or once the next run's time passed, nothing: a run in progress promises nothing. The words
 * name an _aktualizace_, since _běh_ is said only on the jobs' own pages (`kfqnbaxe`).
 */
export function jobPart(state: JobState, today: Temporal.Instant): PrintJobPart | null {
  switch (state.kind) {
    case 'stopped':
      return { isLink: true, text: unbroken('plánované aktualizace neproběhly') }
    case 'failed':
      return { isLink: true, text: unbroken('při aktualizaci nastala chyba') }
    case 'ok':
      return state.next === null
        ? null
        : { isLink: false, text: unbroken(`další aktualizace ${exactNextText(state.next, today)}`) }
    case 'never':
    case 'running':
      return null
  }
}

/**
 * The line under _Podklady pro tisk_ (`12t`): its parts, joined by „·“ at the end of a line.
 * Before a run got through the whole issue, a sentence takes the place of the count and the time, and
 * loses its full stop when the job's part follows it.
 */
export type PrintLine = { job: PrintJobPart | null; lead: string[] }

export function printLine(
  summary: PrintSummary | null,
  state: JobState,
  today: Temporal.Instant,
): PrintLine {
  let job = jobPart(state, today)
  if (summary === null) {
    let sentence = tied`První úplná aktualizace zatím neproběhla`
    return { job, lead: [job === null ? `${sentence}.` : sentence] }
  }
  return {
    job,
    lead: [
      unbroken(contentsText(summary.texts, summary.artworks)),
      lastFullUpdateText(summary.filledAt, today),
    ],
  }
}
