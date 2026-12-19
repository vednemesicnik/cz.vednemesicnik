/** How many things wait in a queue, and since when the oldest of them waits. */
export type WaitingSummary = {
  count: number
  /** `null` when nothing waits, or nothing that waits has a time. */
  oldestAt: Temporal.Instant | null
}

/** The summary of the times things arrived at, any of them unknown. */
export function summarize(times: readonly (Temporal.Instant | null)[]): WaitingSummary {
  let oldestAt: Temporal.Instant | null = null
  for (let time of times) {
    if (time !== null && (oldestAt === null || Temporal.Instant.compare(time, oldestAt) < 0)) {
      oldestAt = time
    }
  }
  return { count: times.length, oldestAt }
}

/** Two queues counted as one: the counts added, the older of the two oldest. */
export function combine(first: WaitingSummary, second: WaitingSummary): WaitingSummary {
  let { oldestAt } = summarize([first.oldestAt, second.oldestAt])
  return { count: first.count + second.count, oldestAt }
}
