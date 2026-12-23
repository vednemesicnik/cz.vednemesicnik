/** The words of the jobs pages, and of the links that lead to them, in every Remix app. */

import { tied } from './typography.ts'

export const JOBS_TITLE = 'Úlohy na pozadí'
export const SHOW_JOBS_LABEL = 'Zobrazit úlohy'
export const SHOW_JOB_LABEL = 'Zobrazit'
export const DETAILS_LABEL = 'Zobrazit podrobnosti'

/** Starts a job once, by hand (`14d`, `14e`). */
export const START_LABEL = 'Spustit teď'

/**
 * By the button while the job is _Neběží_, which it reads as its description: a run by hand mends
 * no schedule (`14e`, `fbxo52ix`, the copywriter's `u2498dj6`).
 */
export const START_ONCE_TEXT = tied`Jeden běh beze změny plánu.`

/** How far back the history reaches (`14e`). */
export const HISTORY_DAYS = 30
export const HISTORY_FOOT = `Historie ukazuje posledních ${HISTORY_DAYS} dní.`
