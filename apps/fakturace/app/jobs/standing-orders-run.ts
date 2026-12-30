import type { JobRunRecord } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/**
 * What a run of _Opakované faktury_ leaves in `job_runs.summary`, and what _Úlohy na pozadí_ says
 * of it (`9l`).
 */

export type StandingOrdersRun = {
  /** How many drafts it left because of who signs for the association, by the reason. */
  drafts: { outside: number; unverified: number }
  /** The numbers of the invoices still without a document. */
  unfiled: string[]
  /** The name of the signer whose membership could not be checked while an invoice waits for it. */
  waitsFor: string | null
}

const NOTHING_TO_SAY: StandingOrdersRun = {
  drafts: { outside: 0, unverified: 0 },
  unfiled: [],
  waitsFor: null,
}

export function writeStandingOrdersRun(run: Partial<StandingOrdersRun>): string {
  return JSON.stringify({ ...NOTHING_TO_SAY, ...run })
}

/** What a run left; nothing for one that threw before it could say. */
function runOf({ summary }: JobRunRecord): StandingOrdersRun {
  if (summary === null) return NOTHING_TO_SAY
  /* A run from before signers were checked named the unfiled invoices alone. */
  return { ...NOTHING_TO_SAY, ...(JSON.parse(summary) as Partial<StandingOrdersRun>) }
}

/** The sentences of what failed in a run, each without its full stop. */
function failuresOf({ unfiled, waitsFor }: StandingOrdersRun): string[] {
  let failures: string[] = []
  if (unfiled.length > 0) {
    failures.push(
      tied`U ${unfiled.length === 1 ? 'faktury' : 'faktur'} ${unfiled.join(', ')} se nepodařilo uložit PDF`,
    )
  }
  if (waitsFor !== null) {
    failures.push(tied`Členství účtu ${waitsFor}, který za spolek podepisuje, se nepodařilo ověřit`)
  }
  return failures
}

/** `2 faktury zůstaly jako koncept`. */
function leftAsDraft(count: number): string {
  if (count === 1) return '1 faktura zůstala jako koncept'
  return count < 5
    ? `${count} faktury zůstaly jako koncept`
    : `${count} faktur zůstalo jako koncept`
}

function draftsOf({ drafts }: StandingOrdersRun): string[] {
  let sentences: string[] = []
  if (drafts.outside > 0) {
    sentences.push(
      tied`${leftAsDraft(drafts.outside)}: podepisující není v žádné ze skupin s přístupem`,
    )
  }
  if (drafts.unverified > 0) {
    sentences.push(
      tied`${leftAsDraft(drafts.unverified)}: členství podepisujícího nešlo 24 hodin ověřit`,
    )
  }
  return sentences
}

/** What a run failed at and which drafts it left, in the history. */
export function standingOrdersEvent(record: JobRunRecord): string | null {
  let run = runOf(record)
  let sentences = [...failuresOf(run), ...draftsOf(run)]
  return sentences.length === 0 ? null : sentences.join(' · ')
}

/** What a run failed at, over the history, with what the next runs do about it. */
export function standingOrdersCallout(record: JobRunRecord): string | null {
  let run = runOf(record)
  let failures = failuresOf(run)
  if (failures.length === 0) return null

  let sentences = [...failures, 'Úloha to automaticky zkusí znovu']
  if (run.waitsFor !== null) {
    sentences.push(
      'Pokud se členství nepodaří ověřit do 24 hodin od prvního neúspěšného pokusu, faktury zůstanou jako koncepty',
    )
  }
  return tied`${sentences.join('. ')}.`
}

/** `2 faktury bez PDF`, after the last run in the list of jobs. */
export function standingOrdersNote(record: JobRunRecord): string | null {
  let { unfiled, waitsFor } = runOf(record)
  let notes: string[] = []
  if (unfiled.length === 1) notes.push(tied`1 faktura bez PDF`)
  else if (unfiled.length > 1 && unfiled.length < 5) {
    notes.push(tied`${unfiled.length} faktury bez PDF`)
  } else if (unfiled.length > 0) notes.push(tied`${unfiled.length} faktur bez PDF`)
  if (waitsFor !== null) notes.push(tied`neověřené členství podepisujícího`)
  return notes.length === 0 ? null : notes.join(' · ')
}
