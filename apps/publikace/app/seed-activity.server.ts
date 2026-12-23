import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { signActivityLink } from './auth/activity-link.server.ts'
import { readContributionsSince } from './data/active-people.server.ts'
import { activityNotices, activityRounds, rosterPeople } from './data/schema.generated.ts'
import { type ActivityAnswer, type ActivityOutcome, droppedOn } from './domain/activity-answer.ts'
import { roundBegunBy } from './domain/activity-round.ts'
import { day } from './domain/suggestion-rule.ts'
import { now, stamp } from './domain/time.ts'
import { routes } from './routes.ts'
import type { TestApp } from './test-app.server.ts'

/**
 * Asks somebody on the roster whether they are still in the newsroom, as the job will, and
 * ends the round when `outcome` is given; the round's ID.
 */
export async function seedRound(
  app: Pick<TestApp, 'database'>,
  {
    askedAt,
    endedAt,
    outcome,
    personName,
  }: {
    askedAt: Temporal.Instant
    /** Defaults to `askedAt`. */
    endedAt?: Temporal.Instant
    outcome?: ActivityOutcome
    personName: string
  },
): Promise<string> {
  let { database } = app
  let person = await database.findOne(rosterPeople, { where: { name: personName } })
  if (person === null) throw new Error(`${personName} is not on the roster.`)
  let id = newRowId()
  let asked = day(askedAt)
  let ended = endedAt ?? askedAt
  let beginsOn = roundBegunBy(asked)
  let since = await readContributionsSince(database, beginsOn)
  await database.create(activityRounds, {
    asked_on: asked.toString(),
    begins_on: beginsOn.toString(),
    contributions_since: since.toString(),
    ended_at: outcome === undefined ? null : stamp(ended),
    id,
    outcome: outcome ?? null,
    person_id: person.id,
  })
  let isDropped = outcome === 'dropped'
  let notices = [
    { at: askedAt, step: 'question' as const },
    ...(isDropped ? [{ at: ended, step: 'drop' as const }] : []),
  ]
  for (let { at, step } of notices) {
    await database.create(activityNotices, {
      email: 'dotaz@external.test',
      id: newRowId(),
      round_id: id,
      sent_at: stamp(at),
      step,
      written_at: stamp(at),
    })
  }
  let isOutside = isDropped || outcome === 'left'
  await database.update(rosterPeople, person.id, {
    is_in_newsroom: !isOutside,
    left_on: isOutside ? (isDropped ? droppedOn(ended) : day(ended)).toString() : null,
  })
  return id
}

/**
 * A round for people of `seedRoster()` in every state its links show, with the links; the rounds
 * there were before go, and whoever is no longer on the roster is left out.
 */
export async function seedActivityLinks(
  app: Pick<TestApp, 'database'>,
  secret: string,
): Promise<{ path: string; shows: string }[]> {
  let { database } = app
  await database.query(activityNotices).delete()
  await database.query(activityRounds).delete()
  let pathOf = (roundId: string, answer: ActivityAnswer) =>
    routes.links.activity.show.href({ key: signActivityLink(secret, { answer, roundId }) })
  let ago = (days: number) => now().subtract({ hours: days * 24 })
  let rounds: (Parameters<typeof seedRound>[1] & { answers: ActivityAnswer[]; shows: string })[] = [
    { answers: ['stay', 'leave'], askedAt: ago(7), personName: 'Eva Adamová', shows: 'asked' },
    {
      answers: ['stay', 'leave'],
      askedAt: ago(7),
      personName: 'Klára Dvořáková',
      shows: 'asked, has no role',
    },
    {
      answers: ['return', 'stay'],
      askedAt: ago(90),
      endedAt: ago(6),
      outcome: 'dropped',
      personName: 'Ondřej Beneš',
      shows: 'dropped',
    },
    {
      answers: ['return'],
      askedAt: ago(130),
      endedAt: ago(46),
      outcome: 'dropped',
      personName: 'Matyáš Kučera',
      shows: 'dropped, too late to come back',
    },
    {
      answers: ['leave'],
      askedAt: ago(7),
      outcome: 'left',
      personName: 'Jakub Novák',
      shows: 'left',
    },
    {
      answers: ['stay', 'leave'],
      askedAt: ago(90),
      outcome: 'confirmed',
      personName: 'Tereza Malá',
      shows: 'confirmed, expired',
    },
  ]
  let links: { path: string; shows: string }[] = []
  for (let { answers, shows, ...round } of rounds) {
    let person = await database.findOne(rosterPeople, { where: { name: round.personName } })
    if (person === null) continue
    let id = await seedRound(app, round)
    links.push(
      ...answers.map((answer) => ({
        path: pathOf(id, answer),
        shows: `${round.personName}, ${shows}: ${answer}`,
      })),
    )
  }
  return links
}
