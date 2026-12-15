/**
 * The organiser's decisions about one meeting's event, one after another: each reads how the last
 * one left the event before it calls the calendar. Every change of the event, the meeting's
 * cancellation and the night jobs that close and delete it share one queue, since a delete and a change sent side by side could end
 * either way.
 */
export type MeetingQueue = <Result>(key: string, decide: () => Promise<Result>) => Promise<Result>

/** A queue for each meeting of this process; one that threw does not hold up the next. */
export function createMeetingQueue(): MeetingQueue {
  /** The last decision of each meeting, while it runs. */
  let running = new Map<string, Promise<unknown>>()

  return async (key, decide) => {
    let earlier = running.get(key) ?? Promise.resolve()
    let current = earlier.then(decide, decide)
    running.set(key, current)
    try {
      return await current
    } finally {
      if (running.get(key) === current) running.delete(key)
    }
  }
}
