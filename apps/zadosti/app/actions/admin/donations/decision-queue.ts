/** Runs `decide` once every earlier decision on the request has settled. */
export type DecisionQueue = <T>(requestId: string, decide: () => Promise<T>) => Promise<T>

/**
 * One decision at a time on each donation request.
 *
 * Ending a request mails the donor before it deletes, so for as long as the mail service takes, a
 * colleague's decision would find the request still waiting: the donor could get a confirmation and
 * the e-mail that there is none. Here the second decision starts after the first and finds the
 * request gone, or still waiting when the e-mail failed. The app runs in one process, so memory is
 * enough. Other requests, and the database's other writers, do not wait.
 */
export function createDecisionQueue(): DecisionQueue {
  let queues = new Map<string, Promise<unknown>>()
  return (requestId, decide) => {
    let current = (queues.get(requestId) ?? Promise.resolve()).then(decide)
    let settled = current
      .catch(() => undefined)
      .then(() => {
        if (queues.get(requestId) === settled) queues.delete(requestId)
      })
    queues.set(requestId, settled)
    return current
  }
}
