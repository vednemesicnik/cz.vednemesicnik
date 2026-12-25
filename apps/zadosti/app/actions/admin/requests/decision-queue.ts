/** Runs `decide` once every earlier decision on the request has settled. */
export type DecisionQueue = <T>(requestId: string, decide: () => Promise<T>) => Promise<T>

/**
 * One decision at a time on each request that something outside the app has to take before the
 * decision is written.
 *
 * Ending a donation request mails the donor before it deletes, accepting an enrolment writes the
 * roster in Publikace before it is stored, and recording an admission writes the members' sheet, so
 * for as long as any of them takes, a colleague's decision would find the request still waiting: the
 * donor could get a confirmation and the e-mail that there is none, and somebody already on the
 * roster a refusal. Here the second decision
 * starts after the first and finds what it left. The app runs in one process, so memory is enough.
 * Other requests, and the database's other writers, do not wait.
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
