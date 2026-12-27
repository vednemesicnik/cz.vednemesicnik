import {
  DONATIONS_TITLE,
  ENROLMENTS_TITLE,
  FREE_TASKS_FOOT,
  FREE_TASKS_TITLE,
  ISSUE_PROGRESS_LABEL,
  ISSUE_PROGRESS_TITLE,
  ISSUE_PROGRESS_UNIT,
  MEETINGS_TITLE,
  MEMBERSHIPS_TITLE,
  MY_TASKS_FOOT,
  MY_TASKS_TITLE,
  PROOFREADING_TITLE,
  PUBLIKACE_LABEL,
  REQUESTS_TITLE,
  REVIEW_TITLE,
  SCHUZKY_LABEL,
  type DueWords,
  UKOLY_LABEL,
  ZADOSTI_LABEL,
  VOTING_DUE,
} from './source-words.ts'

/*
 * The sources Portál knows (`architecture.md` § Sources). Configuration turns one on with its
 * address and secret; what its cards are called, their group, its place in the dashboard's fixed
 * order and whether it is slow are here, since the words go through the copywriter and the
 * contract accepts only a kind the source is known to give. A source joins in the issue that
 * makes it answer.
 */

/** What waits for the person (count, since when, by when) or how something stands. */
export type CardGroup = 'progress' | 'waiting'

export type SourceKind = {
  group: CardGroup
  /** What the card counts, a fixed noun phrase that never agrees with the number. */
  title: string
  /** The word after a progress card's figure. */
  unit?: string
  /** Its own foot for a due day, where the general _termín …_ would read wrong. */
  due?: DueWords
  /** What its foot says while the answer gives it no day and no time to say. */
  foot?: string
  /** Its own first line, where the source's would not be true of what this card counts. */
  label?: string
}

export type Source = {
  /** The card's first line, unless its kind names its own (`SourceKind.label`). */
  label: string
  /** Lower case letters and digits, so `SOURCE_URL_<NAME>` is a portable variable name. */
  name: string
  /**
   * An Apps Script source, which takes seconds: the page never waits for it, and its card always
   * says when its answer was taken.
   */
  isSlow: boolean
  /** How long an answer is shown without asking again. */
  freshFor: Temporal.Duration
  kinds: Readonly<Record<string, SourceKind>>
}

/** In the order the dashboard draws them, whatever their counts (`11a`). */
export type Catalogue = readonly Source[]

export const SOURCE_NAME = /^[a-z][a-z0-9]*$/

export const CATALOGUE: Catalogue = [
  {
    freshFor: Temporal.Duration.from({ seconds: 30 }),
    isSlow: false,
    kinds: {
      'issue-progress': {
        group: 'progress',
        label: ISSUE_PROGRESS_LABEL,
        title: ISSUE_PROGRESS_TITLE,
        unit: ISSUE_PROGRESS_UNIT,
      },
      proofreading: { group: 'waiting', title: PROOFREADING_TITLE },
      review: { group: 'waiting', title: REVIEW_TITLE },
    },
    label: PUBLIKACE_LABEL,
    name: 'publikace',
  },
  {
    freshFor: Temporal.Duration.from({ seconds: 30 }),
    isSlow: false,
    kinds: {
      donations: { group: 'waiting', title: DONATIONS_TITLE },
      enrolments: { group: 'waiting', title: ENROLMENTS_TITLE },
      memberships: { group: 'waiting', title: MEMBERSHIPS_TITLE },
      requests: { group: 'waiting', title: REQUESTS_TITLE },
    },
    label: ZADOSTI_LABEL,
    name: 'zadosti',
  },
  {
    freshFor: Temporal.Duration.from({ seconds: 30 }),
    isSlow: false,
    kinds: { meetings: { group: 'waiting', due: VOTING_DUE, title: MEETINGS_TITLE } },
    label: SCHUZKY_LABEL,
    name: 'schuzky',
  },
  {
    freshFor: Temporal.Duration.from({ seconds: 30 }),
    isSlow: false,
    kinds: {
      'free-tasks': { foot: FREE_TASKS_FOOT, group: 'progress', title: FREE_TASKS_TITLE },
      'my-tasks': { foot: MY_TASKS_FOOT, group: 'waiting', title: MY_TASKS_TITLE },
    },
    label: UKOLY_LABEL,
    name: 'ukoly',
  },
]
