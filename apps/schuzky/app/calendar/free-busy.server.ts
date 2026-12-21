import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { pragueInstant, pragueMonth, startOfPragueDay } from '../domain/time.ts'
import {
  type BusyResult,
  type Calendar,
  type CalendarBusy,
  MAX_BUSY_ADDRESSES,
} from './calendar.server.ts'

/*
 * Who is free at which time, from what the members' calendars say (`architecture.md` § Free/busy).
 * What Google answers stays in this module's memory and nowhere else: it is never written to the
 * database, and nobody but the caller learns more than one word for each person and time.
 */

/** What somebody's calendar says of one time. `unknown` covers every reason for not knowing. */
export type Availability = 'busy' | 'free' | 'unknown'

/** A time to ask about; it ends the moment `end` begins, so two that touch do not overlap. */
export type Period = { end: Temporal.Instant; start: Temporal.Instant }

export type FreeBusyAnswer = {
  /** For every address, what its calendar says of each period, in the periods' order. */
  availability: ReadonlyMap<string, readonly Availability[]>
  /**
   * Whose calendar did not answer (in time) for some of the periods, so asking again later may say
   * more. A calendar that is not shared is an answer.
   */
  silent: ReadonlySet<string>
}

export type FreeBusy = {
  /** What the calendars of `addresses` say of `periods`; it takes at most `limits.answer`. */
  at(addresses: readonly string[], periods: readonly Period[]): Promise<FreeBusyAnswer>
  /** Drops everything remembered, so the next question asks Google. */
  forget(): void
}

/** In milliseconds. */
export type FreeBusyLimits = {
  /** How long a page waits for a calendar before it goes on without it. */
  answer: number
  /** When a call nobody waits for any more is given up. */
  call: number
  /** How long people are not asked about again after one of their calendars did not answer. */
  failure: number
  /** How long an answer is kept (`security.md` § Calendar data). */
  kept: number
}

const LIMITS: FreeBusyLimits = { answer: 2_000, call: 15_000, failure: 60_000, kept: 600_000 }

/** A line of a stack that names a place in the code; the lines above it repeat the message. */
const FRAME = /^ +at .*:\d+:\d+\)?$/

/** The most months one question may reach into; a time further on is unknown. */
const MAX_MONTHS = 12

/** One call to Google: some people over one month. */
type Batch = {
  /** When it stops holding; `null` until it has a result. */
  expiresAt: Temporal.Instant | null
  /** Settles with the first result, the passing of `limits.answer` included. */
  ready: Promise<void>
  /** A late answer replaces the failure that stands for it. */
  result: BusyResult
}

function isBefore(moment: Temporal.Instant, limit: Temporal.Instant): boolean {
  return Temporal.Instant.compare(moment, limit) < 0
}

/** The Prague months `period` reaches into, as a rule one. */
function monthsOf(period: Period): Temporal.PlainYearMonth[] {
  let last = pragueMonth(period.end.subtract({ nanoseconds: 1 }))
  let months = [pragueMonth(period.start)]
  while (Temporal.PlainYearMonth.compare(months.at(-1)!, last) < 0) {
    months.push(months.at(-1)!.add({ months: 1 }))
  }
  return months
}

function startOfMonth(month: Temporal.PlainYearMonth): Temporal.Instant {
  return pragueInstant(month.toPlainDate({ day: 1 }).toPlainDateTime())
}

function keyOf(address: string, month: string): string {
  return `${month} ${address}`
}

/** What the calendar of `address` said in `batch`; `silent` when the whole call did not answer. */
function saidOf({ result }: Batch, address: string): CalendarBusy {
  if (result.status !== 'ok') return 'silent'
  return result.calendars.get(address) ?? 'unknown'
}

/** `busy` as soon as any month says so; `free` only when every one of them is known. */
function availabilityIn(period: Period, months: readonly CalendarBusy[]): Availability {
  let isBusy = months.some(
    (times) =>
      typeof times !== 'string' &&
      times.some((time) => isBefore(time.start, period.end) && isBefore(period.start, time.end)),
  )
  if (isBusy) return 'busy'
  return months.some((times) => typeof times === 'string') ? 'unknown' : 'free'
}

/**
 * What may be logged of an error a free/busy call broke with: its kind and where it was thrown. Its
 * message may quote the answer or the request, and with them an address or a busy time.
 */
function withoutMessage(error: unknown): Error {
  let { name, stack = '' } = error instanceof Error ? error : { name: typeof error }
  let report = new Error(`A free/busy call broke: ${name}`)
  let frames = stack.split('\n').filter((line) => FRAME.test(line))
  report.stack = [`Error: ${report.message}`, ...frames].join('\n')
  return report
}

/**
 * Reads free/busy by whole Prague months, one person and month at a time, so another date or
 * length in the same month asks Google nothing. Answers are kept for `limits.kept`, two questions
 * at once share a call, and one call takes at most 50 people, so a call that fails leaves only its
 * own people unknown.
 *
 * A calendar that does not answer costs a caller `limits.answer` once: the failure is remembered
 * for `limits.failure`, unless the answer still comes.
 */
export function createFreeBusy({
  calendar,
  limits = LIMITS,
  now,
  reportError,
}: {
  calendar: Pick<Calendar, 'busy'>
  limits?: FreeBusyLimits
  now: () => Temporal.Instant
  reportError: ReportError
}): FreeBusy {
  let batches = new Map<string, Batch>()

  function drop(isOver: (batch: Batch) => boolean): void {
    for (let [key, batch] of batches) if (isOver(batch)) batches.delete(key)
  }

  /* Beside the timer, which stands still while the machine sleeps. */
  function hasExpired(batch: Batch): boolean {
    return batch.expiresAt !== null && !isBefore(now(), batch.expiresAt)
  }

  function ask(addresses: readonly string[], month: Temporal.PlainYearMonth): Batch {
    let first = Promise.withResolvers<void>()
    let batch: Batch = {
      expiresAt: null,
      ready: first.promise,
      result: { status: 'unavailable' },
    }

    function settle(result: BusyResult): void {
      /* The first failure stands for the whole call: giving up on it later is not another one. */
      if (batch.expiresAt !== null && result.status === 'unavailable') return
      let isWhole = result.status === 'ok' && ![...result.calendars.values()].includes('silent')
      let lifetime = isWhole ? limits.kept : limits.failure
      batch.result = result
      batch.expiresAt = now().add({ milliseconds: lifetime })
      setTimeout(() => drop((each) => each === batch && batch.result === result), lifetime).unref()
      first.resolve()
    }

    let giveUp = new AbortController()
    let callLimit = setTimeout(() => giveUp.abort(), limits.call).unref()
    let answerLimit = setTimeout(() => settle({ status: 'unavailable' }), limits.answer)
    function finish(result: BusyResult): void {
      clearTimeout(callLimit)
      clearTimeout(answerLimit)
      if (!giveUp.signal.aborted) settle(result)
    }

    let today = startOfPragueDay(now())
    let start = startOfMonth(month)
    calendar
      .busy({
        addresses,
        from: isBefore(start, today) ? today : start,
        signal: giveUp.signal,
        to: startOfMonth(month.add({ months: 1 })),
      })
      /* Nobody awaits this call itself, so a rejection, which is a bug in it, would take the
         process down. */
      .then(finish, (error: unknown) => {
        if (!giveUp.signal.aborted) {
          let report = withoutMessage(error)
          console.error(report)
          reportError(report, 'calendar')
        }
        finish({ status: 'unavailable' })
      })
    return batch
  }

  /** The batches that answer for `addresses` in `month`, asking Google for whoever has none. */
  function batchesFor(addresses: readonly string[], month: Temporal.PlainYearMonth): Batch[] {
    let missing = addresses.filter((address) => !batches.has(keyOf(address, month.toString())))
    for (let index = 0; index < missing.length; index += MAX_BUSY_ADDRESSES) {
      let people = missing.slice(index, index + MAX_BUSY_ADDRESSES)
      let batch = ask(people, month)
      for (let address of people) batches.set(keyOf(address, month.toString()), batch)
    }
    return addresses.map((address) => batches.get(keyOf(address, month.toString()))!)
  }

  return {
    async at(addresses, periods) {
      drop(hasExpired)
      let people = [...new Set(addresses)]
      let today = startOfPragueDay(now())
      let reached = periods.map((period) =>
        isBefore(period.start, today) ? null : monthsOf(period).map((month) => month.toString()),
      )
      let months = [...new Set(reached.flatMap((each) => each ?? []))].sort().slice(0, MAX_MONTHS)

      /* Held here from the start, so an answer dropped while another is awaited still counts. */
      let asked = new Map<string, Batch[]>(
        months.map((month) => [month, batchesFor(people, Temporal.PlainYearMonth.from(month))]),
      )
      let used = [...new Set([...asked.values()].flat())]
      await Promise.all(used.map((batch) => batch.ready))

      let availability = new Map(
        people.map((address, person) => [
          address,
          periods.map((period, index): Availability => {
            let times = reached[index]?.map((month) => {
              let batch = asked.get(month)?.[person]
              return batch === undefined ? 'unknown' : saidOf(batch, address)
            })
            return times === undefined ? 'unknown' : availabilityIn(period, times)
          }),
        ]),
      )
      let silent = people.filter((address, person) =>
        [...asked.values()].some((month) => saidOf(month[person]!, address) === 'silent'),
      )
      return { availability, silent: new Set(silent) }
    },

    forget() {
      batches.clear()
    },
  }
}
