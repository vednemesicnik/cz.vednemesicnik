import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { createSourceAnswerStore } from '../data/source-answers.server.ts'
import type { SourceCard } from './answer.ts'
import type { SourceOutcome } from './ask-source.server.ts'
import type { Source } from './catalogue.ts'
import { createWaitingFor, SOURCE_PAUSE } from './waiting.server.ts'

const EVA = 'eva.mala@vednemesicnik.test'
const JANA = 'jana.novakova@vednemesicnik.test'
const ORIGIN = 'https://zdroj.vednemesicnik.test'
const START = Temporal.Instant.from('2026-12-17T09:00:00Z')

function sourceOf(name: string, isSlow: boolean): Source {
  return {
    freshFor: Temporal.Duration.from({ seconds: 30 }),
    isSlow,
    kinds: { requests: { group: 'waiting', title: 'Žádosti' } },
    label: name,
    name,
  }
}

function card(count: number): SourceCard {
  return { count, dueOn: null, href: `${ORIGIN}/a`, kind: 'requests', oldestAt: null, total: null }
}

const answer = (count: number): SourceOutcome => ({ cards: [card(count)], kind: 'answer' })
const transport: SourceOutcome = { isTransport: true, kind: 'failed' }
const breach: SourceOutcome = { isTransport: false, kind: 'failed' }

let opened: OpenDatabase[] = []

/**
 * The dashboard's sources over one fake source, which answers each question with the next of
 * `answers` once `release()` lets it, or at once when `isHeld` is false.
 */
async function setUp({ isHeld = false, isSlow = false } = {}) {
  let database = openDatabase(':memory:')
  opened.push(database)
  await migrateDatabase(database.database)
  let at = START
  let asked: string[] = []
  let answers: SourceOutcome[] = []
  let waiting: (() => void)[] = []
  let source = sourceOf('zdroj', isSlow)
  let waitingFor = createWaitingFor({
    now: () => at,
    pageWaitMs: 20,
    sources: [
      {
        ask: async (email) => {
          asked.push(email)
          let outcome = answers.shift() ?? answer(0)
          if (isHeld) await new Promise<void>((resolve) => waiting.push(resolve))
          return outcome
        },
        endpoint: { origin: ORIGIN, secret: 'x'.repeat(32), source, url: ORIGIN },
      },
    ],
    store: createSourceAnswerStore(database.database),
  })
  return {
    answers,
    asked,
    settle: () => waitingFor.settle(),
    /** Lets every held question answer, and the waiting store write. */
    async release() {
      for (let resolve of waiting.splice(0)) resolve()
      await new Promise((resolve) => setTimeout(resolve, 10))
    },
    later(duration: Temporal.DurationLike) {
      at = at.add(duration)
    },
    async shown(email = EVA) {
      return (await waitingFor(email)).map((shown) => ({
        count: shown.card.count,
        isUnavailable: shown.isUnavailable,
        takenAt: shown.takenAt,
      }))
    },
  }
}

describe('what waits for an address in the sources', () => {
  after(async () => {
    for (let database of opened) await database.close()
  })

  it('shows a source’s answer, and the kept one without asking while it is fresh', async () => {
    let sources = await setUp()
    sources.answers.push(answer(2), answer(5))
    assert.deepEqual(await sources.shown(), [{ count: 2, isUnavailable: false, takenAt: null }])
    sources.later({ seconds: 29 })
    assert.deepEqual(await sources.shown(), [{ count: 2, isUnavailable: false, takenAt: null }])
    assert.equal(sources.asked.length, 1)
    sources.later({ seconds: 1 })
    assert.deepEqual(await sources.shown(), [{ count: 5, isUnavailable: false, takenAt: null }])
  })

  it('shows nothing for an empty answer, forgets the kept one and asks again once it is stale', async () => {
    let sources = await setUp()
    sources.answers.push(answer(2), { cards: [], kind: 'answer' }, answer(3))
    await sources.shown()
    sources.later({ minutes: 1 })
    assert.deepEqual(await sources.shown(), [])
    sources.later({ seconds: 29 })
    assert.deepEqual(await sources.shown(), [])
    assert.equal(sources.asked.length, 2, 'a fresh empty answer is not asked again')
    sources.later({ seconds: 1 })
    assert.deepEqual(await sources.shown(), [{ count: 3, isUnavailable: false, takenAt: null }])
  })

  it('does not wait for a late answer: shows the kept one with its age and keeps the new one', async () => {
    let sources = await setUp({ isHeld: true })
    sources.answers.push(answer(2), answer(7))
    assert.deepEqual(await sources.shown(), [])
    await sources.release()
    sources.later({ minutes: 2 })
    assert.deepEqual(await sources.shown(), [{ count: 2, isUnavailable: false, takenAt: START }])
    let [first, second] = [sources.shown(), sources.shown()]
    await Promise.all([first, second])
    assert.equal(sources.asked.length, 2, 'two pages at once ask once')
    await sources.release()
    assert.deepEqual(await sources.shown(), [{ count: 7, isUnavailable: false, takenAt: null }])
  })

  it('never waits for a slow source and says when its answer was taken', async () => {
    let sources = await setUp({ isSlow: true })
    sources.answers.push(answer(3))
    assert.deepEqual(await sources.shown(), [])
    await sources.release()
    assert.deepEqual(await sources.shown(), [{ count: 3, isUnavailable: false, takenAt: START }])
  })

  it('shows the kept cards as unavailable when the source fails, and nothing without them', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let sources = await setUp()
    sources.answers.push(answer(2), breach, breach)
    await sources.shown()
    sources.later({ minutes: 1 })
    assert.deepEqual(await sources.shown(), [{ count: 2, isUnavailable: true, takenAt: START }])
    assert.deepEqual(await sources.shown(JANA), [])
  })

  it('pauses the whole source after a transport failure, and one address alone after a breach', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let sources = await setUp()
    sources.answers.push(breach, answer(1), transport)
    await sources.shown(EVA)
    assert.deepEqual(await sources.shown(JANA), [{ count: 1, isUnavailable: false, takenAt: null }])
    sources.later({ minutes: 1 })
    await sources.shown(JANA)
    assert.deepEqual(await sources.shown(EVA), [])
    assert.deepEqual(await sources.shown(JANA), [{ count: 1, isUnavailable: true, takenAt: START }])
    assert.equal(sources.asked.length, 3)
    sources.later(SOURCE_PAUSE)
    sources.answers.push(answer(4))
    assert.deepEqual(await sources.shown(JANA), [{ count: 4, isUnavailable: false, takenAt: null }])
  })

  it('waits for a question still out when closing, and asks nothing new after', async () => {
    let sources = await setUp({ isHeld: true })
    sources.answers.push(answer(2))
    await sources.shown()
    let isSettled = false
    let settled = sources.settle().then(() => {
      isSettled = true
    })
    await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(isSettled, false)
    await sources.release()
    await settled
    sources.later({ minutes: 1 })
    assert.deepEqual(await sources.shown(), [{ count: 2, isUnavailable: false, takenAt: START }])
    assert.equal(sources.asked.length, 1)
  })
})
