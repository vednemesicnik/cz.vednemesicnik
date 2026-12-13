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

export type DateEstimates = ReturnType<typeof createDateEstimates>

/**
 * Asks the app who is free at the form's dates and keeps what it said for as long as it holds: a
 * date's numbers until the length or the people change, when all of them go. Only dates nothing is
 * known of are asked about, once the form has rested, and a newer question gives up the older one.
 *
 * A date some calendar or the app did not answer for is asked about once more by itself: a calendar
 * that was only slow has answered the app by then. After that it waits for the next question.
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
  let retried = new Set<string>()
  let isRefused = false
  let pending = ''
  let restTimer: ReturnType<typeof setTimeout> | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let asking: AbortController | null = null
  let retrying: AbortController | null = null
  signal.addEventListener('abort', stop)

  function stop(): void {
    stopAsking()
    clearTimeout(retryTimer)
    retryTimer = undefined
    retrying?.abort()
  }

  function stopAsking(): void {
    clearTimeout(restTimer)
    asking?.abort()
    pending = ''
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
      return JSON.stringify(next) !== JSON.stringify(last)
    })
    if (isRefused) stop()
    else askAgainLater()
    onAnswer(changed)
  }

  function askAgainLater(): void {
    let due = () => dates.filter((date) => isIncomplete(date) && !retried.has(keyOf(date)))
    if (retryTimer !== undefined || due().length === 0) return
    retryTimer = setTimeout(() => {
      retryTimer = undefined
      let again = due()
      if (again.length === 0) return
      for (let date of again) retried.add(keyOf(date))
      retrying = new AbortController()
      void send(again, retrying)
    }, delays.retry)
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
      if (nextAbout !== about) {
        stop()
        about = nextAbout
        estimates.clear()
        retried.clear()
      }
      dates = nextDates
      let isNew = (date: EstimateDate) => !estimates.has(keyOf(date))
      if (about === '' || !dates.some(isNew)) return stopAsking()
      let asked = dates.filter(
        (date) => isNew(date) || (isIncomplete(date) && retried.has(keyOf(date))),
      )
      let question = asked.map(keyOf).join()
      if (question === pending) return
      stopAsking()
      pending = question
      restTimer = setTimeout(() => {
        asking = new AbortController()
        void send(asked, asking).then(() => {
          if (pending === question) pending = ''
        })
      }, delays.rest)
    },

    of(date: EstimateDate): DateEstimate {
      return isRefused ? FAILED : (estimates.get(keyOf(date)) ?? WAITING)
    },
  }
}
