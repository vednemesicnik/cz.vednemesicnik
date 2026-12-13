import type {
  AvailabilityAnswer,
  DateAvailability,
} from '../../../domain/public/date-availability.ts'

/** A date of the form, by its fields. */
export type EstimateDate = { day: string; time: string }

/** What is known of who is free at one date. */
export type DateEstimate =
  /** Asked, or about to be. */
  | { status: 'waiting' }
  /** The app did not answer. */
  | { status: 'failed' }
  | {
      /** Some calendar did not answer, so asking again may say more. */
      isSilent: boolean
      /** `null` for a date the app has nothing to say of, such as one without a length. */
      said: DateAvailability | null
      status: 'known'
    }

/** In milliseconds. */
export type EstimateDelays = {
  /** How long the form rests before the app is asked. */
  rest: number
  /** When a date some calendar or the app did not answer for is asked about once more. */
  retry: number
}

export const DELAYS: EstimateDelays = { rest: 400, retry: 5_000 }

/** Answers after which asking again cannot help: no sign-in, no right to ask, no more voting. */
const REFUSALS: ReadonlySet<number> = new Set([401, 403, 404, 409])

const WAITING: DateEstimate = { status: 'waiting' }
const FAILED: DateEstimate = { status: 'failed' }

function keyOf(date: EstimateDate): string {
  return `${date.day}T${date.time}`
}

/* What of an estimate a row shows: that a calendar was silent is said once, under all of them. */
function shownOf(estimate: DateEstimate | undefined) {
  return estimate?.status === 'known' ? estimate.said : estimate?.status
}

export type DateEstimates = ReturnType<typeof createDateEstimates>

/**
 * Asks the app who is free at the form's dates and keeps what it said for as long as it holds: a
 * date's numbers until the length or the people change, when all of them go. Only dates nothing is
 * known of are asked about, once the form has rested, and a newer question gives up the older one.
 *
 * A date some calendar or the app did not answer for is asked about once more by itself, its own
 * while after that answer: a calendar that was only slow has answered the app by then. After that it
 * waits for the next change of the dates.
 *
 * @param onAnswer - Called with the dates whose estimate an answer changed, perhaps none.
 * @param signal - Ends it for good.
 */
export function createDateEstimates({
  delays = DELAYS,
  href,
  onAnswer,
  signal,
}: {
  delays?: EstimateDelays
  href: string
  onAnswer: (changed: EstimateDate[]) => void
  signal: AbortSignal
}) {
  /* The length and the people, as fields of the body; '' while nothing can be asked. */
  let about = ''
  let dates: readonly EstimateDate[] = []
  let estimates = new Map<string, DateEstimate>()
  /* When each incomplete date is asked about again; `Infinity` once it has been. */
  let retryAt = new Map<string, number>()
  let isRefused = false
  let restTimer: ReturnType<typeof setTimeout> | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let asking: AbortController | null = null
  let retrying = new AbortController()
  signal.addEventListener('abort', stop)

  function stop(): void {
    stopAsking()
    clearTimeout(retryTimer)
    retrying.abort()
  }

  function stopAsking(): void {
    clearTimeout(restTimer)
    asking?.abort()
  }

  function isIncomplete(date: EstimateDate): boolean {
    let estimate = estimates.get(keyOf(date))
    return estimate?.status === 'failed' || (estimate?.status === 'known' && estimate.isSilent)
  }

  async function post(
    asked: readonly EstimateDate[],
    abort: AbortController,
  ): Promise<AvailabilityAnswer | null> {
    let body = new URLSearchParams(about)
    for (let { day, time } of asked) {
      body.append('slot_day', day)
      body.append('slot_time', time)
    }
    try {
      let response = await fetch(href, { body, method: 'POST', signal: abort.signal })
      if (REFUSALS.has(response.status)) isRefused = !abort.signal.aborted
      return response.ok ? ((await response.json()) as AvailabilityAnswer) : null
    } catch {
      return null
    }
  }

  async function send(asked: readonly EstimateDate[], abort: AbortController): Promise<void> {
    let answer = await post(asked, abort)
    if (abort.signal.aborted) return
    let changed = asked.filter((date) => {
      let last = estimates.get(keyOf(date))
      let said = answer?.dates.find((each) => keyOf(each) === keyOf(date)) ?? null
      let next: DateEstimate =
        answer === null ? FAILED : { isSilent: answer.isSilent, said, status: 'known' }
      /* An answer that did not come takes no numbers away. */
      if (answer === null && last?.status === 'known') return false
      estimates.set(keyOf(date), next)
      return JSON.stringify(shownOf(next)) !== JSON.stringify(shownOf(last))
    })
    for (let date of asked) {
      if (isIncomplete(date) && !retryAt.has(keyOf(date))) {
        retryAt.set(keyOf(date), Date.now() + delays.retry)
      }
    }
    if (isRefused) stop()
    else askAgainLater()
    onAnswer(changed)
  }

  function askAgainLater(): void {
    clearTimeout(retryTimer)
    let dueAt = (date: EstimateDate) =>
      isIncomplete(date) ? (retryAt.get(keyOf(date)) ?? Infinity) : Infinity
    let next = Math.min(...dates.map(dueAt))
    if (next === Infinity) return
    retryTimer = setTimeout(
      () => {
        let due = dates.filter((date) => dueAt(date) <= next)
        for (let date of due) retryAt.set(keyOf(date), Infinity)
        void send(due, retrying)
        askAgainLater()
      },
      Math.max(0, next - Date.now()),
    )
  }

  return {
    /**
     * What the form holds now.
     *
     * @param nextAbout - The length and the people as the body sends them; '' while they are not
     *   known, which leaves nothing to ask.
     * @param nextDates - Complete dates ahead.
     */
    ask(nextAbout: string, nextDates: readonly EstimateDate[]): void {
      if (isRefused) return
      let datesKey = (of: readonly EstimateDate[]) => of.map(keyOf).sort().join()
      if (nextAbout === about && datesKey(nextDates) === datesKey(dates)) return
      if (nextAbout !== about) {
        stop()
        about = nextAbout
        estimates.clear()
        retryAt.clear()
        retrying = new AbortController()
      }
      dates = nextDates
      stopAsking()
      askAgainLater()
      if (about === '') return
      let asked = dates.filter(
        (date) =>
          !estimates.has(keyOf(date)) ||
          (isIncomplete(date) && retryAt.get(keyOf(date)) === Infinity),
      )
      if (asked.length === 0) return
      restTimer = setTimeout(() => {
        asking = new AbortController()
        void send(asked, asking)
      }, delays.rest)
    },

    of(date: EstimateDate): DateEstimate {
      return isRefused ? FAILED : (estimates.get(keyOf(date)) ?? WAITING)
    },
  }
}
