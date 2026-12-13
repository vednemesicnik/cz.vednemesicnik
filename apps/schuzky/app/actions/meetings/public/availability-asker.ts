import type {
  AvailabilityAnswer,
  DateAvailability,
} from '../../../domain/public/date-availability.ts'

/** Where the question a form's dates make stands. */
export type AvailabilityState =
  /** Nothing to ask about. */
  | { status: 'none' }
  /** Asked, or about to be. */
  | { status: 'waiting' }
  | { answer: AvailabilityAnswer; status: 'answered' }
  /** The app did not answer. */
  | { status: 'failed' }
  /** The sender may not ask any more: the sign-in ran out, or the meeting no longer votes. */
  | { status: 'refused' }

/** In milliseconds. */
export type AskerDelays = {
  /** How long the form rests before it is asked about. */
  rest: number
  /** When a question some calendar did not answer is asked once more. */
  retry: number
}

const DELAYS: AskerDelays = { rest: 400, retry: 5_000 }

/** Answers after which asking again cannot help. */
const REFUSALS: ReadonlySet<number> = new Set([401, 403, 404, 409])

export type AvailabilityAsker = ReturnType<typeof createAvailabilityAsker>

/**
 * Asks the app who is free whenever the form asks something else, once it has rested; a newer
 * question gives up the older one. When a calendar or the app did not answer, it asks once more by
 * itself: a calendar that was only slow has answered the app by then.
 *
 * @param onChange - Called when the state changes otherwise than by `ask`.
 * @param signal - Ends it for good.
 */
export function createAvailabilityAsker({
  delays = DELAYS,
  href,
  onChange,
  signal,
}: {
  delays?: AskerDelays
  href: string
  onChange: () => void
  signal: AbortSignal
}) {
  let state: AvailabilityState = { status: 'none' }
  let asked = ''
  let answered: { answer: AvailabilityAnswer; question: string } | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let sending: AbortController | null = null
  signal.addEventListener('abort', giveUp)

  function giveUp(): void {
    clearTimeout(timer)
    sending?.abort()
  }

  async function send(question: string, isRetry: boolean): Promise<void> {
    let abort = new AbortController()
    sending = abort
    let next: AvailabilityState = { status: 'failed' }
    try {
      let response = await fetch(href, {
        body: new URLSearchParams(question),
        method: 'POST',
        signal: abort.signal,
      })
      if (REFUSALS.has(response.status)) next = { status: 'refused' }
      else if (response.ok) {
        next = { answer: (await response.json()) as AvailabilityAnswer, status: 'answered' }
      }
    } catch {
      /* No connection: `failed` stands. */
    }
    if (abort.signal.aborted) return
    if (next.status === 'answered') answered = { answer: next.answer, question }
    let isIncomplete =
      next.status === 'failed' || (next.status === 'answered' && next.answer.isSilent)
    if (isIncomplete && !isRetry) timer = setTimeout(() => void send(question, true), delays.retry)
    state = next
    onChange()
  }

  return {
    /** What the form asks now; `null` when it holds no date to ask about. */
    ask(body: URLSearchParams | null): void {
      let question = body?.toString() ?? ''
      if (state.status === 'refused' || question === asked) return
      asked = question
      giveUp()
      if (question === '') state = { status: 'none' }
      else if (question === answered?.question) {
        state = { answer: answered.answer, status: 'answered' }
      } else {
        state = { status: 'waiting' }
        timer = setTimeout(() => void send(question, false), delays.rest)
      }
    },
    get state(): AvailabilityState {
      return state
    },
  }
}

/** What the state says of one date, by its day and time as the form holds them. */
export function saidOf(
  state: AvailabilityState,
  date: { day: string; time: string },
): DateAvailability | undefined {
  if (state.status !== 'answered') return undefined
  return state.answer.dates.find((each) => each.day === date.day && each.time === date.time)
}
