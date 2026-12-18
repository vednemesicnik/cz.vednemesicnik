import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { SourceAnswerStore } from '../data/source-answers.server.ts'
import type { SourceEndpoint } from '../environment.server.ts'
import { readAnswer, type SourceCard, writeCards } from './answer.ts'
import type { AskSource, SourceOutcome } from './ask-source.server.ts'
import type { Source } from './catalogue.ts'

/*
 * What the dashboard shows of the sources for one address (`architecture.md` § Sources, product
 * decision 14). The last answer of each source for each address is both the cache and the card
 * shown while the source does not answer; the page never waits for a slow source.
 */

/** How long a page waits for a source in the process before it is drawn without the answer. */
export const PAGE_WAIT_MS = 500

/** How long nobody asks a source that did not answer, so a dead one does not slow every page. */
export const SOURCE_PAUSE = Temporal.Duration.from({ minutes: 1 })

/* Past this many notes in one map of failures or empty answers, those older than an hour go. */
const PRUNE_AT = 1000
const FORGET_NOTE_AFTER = Temporal.Duration.from({ hours: 1 })

/* How long closing waits for the questions still out, inside the host's limit for every app. */
const SETTLE_MS = 3000

/** A source that is turned on, with its client. */
export type AskedSource = { ask: AskSource; endpoint: SourceEndpoint }

/** One card as the dashboard draws it. */
export type ShownCard = {
  card: SourceCard
  /** The source's last attempt failed: the card stands where its last answer put it. */
  isUnavailable: boolean
  source: Source
  /** When the answer shown was taken, said on the card; `null` for one that is current. */
  takenAt: Temporal.Instant | null
}

/**
 * The cards of every source for the signed-in person's address, in the catalogue's order, and
 * `settle()`, which starts no question any more and waits a few seconds at most for those still
 * out, so that none is cut off mid-write when the database closes.
 */
export type WaitingFor = {
  (email: string): Promise<ShownCard[]>
  settle(): Promise<void>
}

/** The sources' cards for nobody: no source is turned on. */
export const nothingWaiting: WaitingFor = Object.assign(async () => [], {
  settle: async () => {},
})

const LATE = Symbol('late')

function waitFor(milliseconds: number): Promise<typeof LATE> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds, LATE))
}

/**
 * The dashboard's sources, each asked as `architecture.md` § Sources says:
 *
 * - an answer younger than the source's `freshFor` is shown without asking;
 * - otherwise the source is asked, once for any number of pages at the same time, and a page waits
 *   `pageWaitMs` at most for a source in the process and not at all for a slow one; an answer that
 *   comes later is kept for the next page, which meanwhile shows the last answer with its age;
 * - when the last attempt for the address failed, its last cards show as unavailable, and with no
 *   last answer nothing shows;
 * - an empty answer deletes the kept one (product decision 17) and is remembered in the process
 *   for as long as an answer is fresh, so a person nothing waits for does not ask on every view;
 * - a source that did not answer or refused the call is not asked for `SOURCE_PAUSE`, while an
 *   answer outside the contract fails that one address alone.
 */
export function createWaitingFor({
  now,
  pageWaitMs = PAGE_WAIT_MS,
  reportError = ignoreErrors,
  sources,
  store,
}: {
  now: () => Temporal.Instant
  pageWaitMs?: number
  reportError?: ReportError
  sources: readonly AskedSource[]
  store: SourceAnswerStore
}): WaitingFor {
  let asking = new Map<string, Promise<SourceOutcome>>()
  let failures = new Map<string, Temporal.Instant>()
  let emptied = new Map<string, Temporal.Instant>()
  let pausedUntil = new Map<string, Temporal.Instant>()
  let isClosing = false

  /* Notes `key` in `times`, first forgetting the notes older than an hour once there are many. */
  function note(times: Map<string, Temporal.Instant>, key: string, at: Temporal.Instant): void {
    if (times.size >= PRUNE_AT) {
      for (let [other, when] of times) {
        if (Temporal.Instant.compare(when.add(FORGET_NOTE_AFTER), at) <= 0) times.delete(other)
      }
    }
    times.set(key, at)
  }

  function start({ ask, endpoint: { source } }: AskedSource, email: string, key: string) {
    let attempt = ask(email)
      .then(async (outcome) => {
        let at = now()
        if (outcome.kind === 'failed') {
          note(failures, key, at)
          if (outcome.isTransport) pausedUntil.set(source.name, at.add(SOURCE_PAUSE))
          return outcome
        }
        failures.delete(key)
        if (outcome.cards.length === 0) {
          note(emptied, key, at)
          await store.forget(email, source.name)
        } else {
          emptied.delete(key)
          await store.keep(email, source.name, writeCards(outcome.cards), at)
        }
        return outcome
      })
      .catch((error: unknown): SourceOutcome => {
        console.error(error)
        reportError(error, 'sources')
        return { isTransport: false, kind: 'failed' }
      })
      .finally(() => asking.delete(key))
    asking.set(key, attempt)
    return attempt
  }

  async function lastAnswer(entry: AskedSource, email: string) {
    try {
      let { origin, source } = entry.endpoint
      let stored = await store.read(email, source.name)
      if (stored === null) return null
      let answer = readAnswer(stored.cards, source, origin)
      return answer.ok ? { cards: answer.cards, receivedAt: stored.receivedAt } : null
    } catch (error) {
      console.error(error)
      reportError(error, 'sources')
      return null
    }
  }

  async function shownFor(entry: AskedSource, email: string): Promise<ShownCard[]> {
    let { source } = entry.endpoint
    let key = `${source.name}\n${email}`
    let at = now()
    let kept = await lastAnswer(entry, email)

    function show(
      cards: readonly SourceCard[],
      isUnavailable: boolean,
      takenAt: Temporal.Instant | null,
    ): ShownCard[] {
      return cards.map((card) => ({ card, isUnavailable, source, takenAt }))
    }
    let shownKept = (isUnavailable: boolean) =>
      kept === null ? [] : show(kept.cards, isUnavailable, kept.receivedAt)

    if (kept !== null && Temporal.Instant.compare(at, kept.receivedAt.add(source.freshFor)) < 0) {
      return show(kept.cards, false, source.isSlow ? kept.receivedAt : null)
    }
    let emptyAt = emptied.get(key)
    let isFreshlyEmpty =
      kept === null &&
      emptyAt !== undefined &&
      Temporal.Instant.compare(at, emptyAt.add(source.freshFor)) < 0
    if (isFreshlyEmpty) return []
    let pause = pausedUntil.get(source.name)
    if (pause !== undefined && Temporal.Instant.compare(at, pause) < 0) return shownKept(true)
    if (isClosing) return shownKept(false)

    let attempt = asking.get(key) ?? start(entry, email, key)
    let outcome = source.isSlow ? LATE : await Promise.race([attempt, waitFor(pageWaitMs)])
    if (outcome === LATE) return shownKept(failures.has(key))
    if (outcome.kind === 'failed') return shownKept(true)
    return show(outcome.cards, false, null)
  }

  return Object.assign(
    async (email: string) =>
      (await Promise.all(sources.map((entry) => shownFor(entry, email)))).flat(),
    {
      async settle() {
        isClosing = true
        let limit = new Promise((resolve) => setTimeout(resolve, SETTLE_MS).unref())
        await Promise.race([Promise.allSettled(asking.values()), limit])
      },
    },
  )
}
