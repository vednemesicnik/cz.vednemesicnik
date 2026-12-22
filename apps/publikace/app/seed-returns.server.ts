import { createRosterStore } from './data/roster.server.ts'
import { rosterEmails, rosterPeople } from './data/schema.generated.ts'
import { now } from './domain/time.ts'
import { seedArticle, seedBatch, SEEDED_AT, type TestApp } from './test-app.server.ts'

const BY = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }
/** The address two people outside the newsroom have. */
export const SHARED_EMAIL = 'benesovi@external.test'

/** Somebody outside the newsroom, since `leftOn` where it is known; their ID. */
export async function seedFormer(
  app: TestApp,
  {
    emails,
    leftOn,
    name,
    roleName,
  }: { emails: string[]; leftOn: string | null; name: string; roleName: string | null },
): Promise<string> {
  let roster = createRosterStore(app.database)
  let roleIds = (await roster.listRoles())
    .filter((role) => role.name === roleName)
    .map((role) => role.id)
  let person = { emails, joinedOn: null, name, roleIds }
  let outcome = await roster.add({ at: SEEDED_AT, by: BY, person })
  if (outcome.kind !== 'added') throw new Error(`${name} was not added.`)
  let { id } = outcome
  await app.database.update(rosterPeople, id, { is_in_newsroom: false, left_on: leftOn })
  return id
}

/**
 * What the returns of `16t` and `16u` are drawn from, over the seeded roster: somebody who left with
 * a role, somebody without a day and a role, somebody whose article carries another name, and two
 * people of one address, one of whom the article names. Once, and not over an emptied roster.
 */
export async function seedReturns(app: TestApp, issueId: string): Promise<void> {
  let ago = (days: number) => now().subtract({ hours: 24 * days })
  let jan = { email: 'jan.riha@external.test', name: 'Jan Říha' }
  let people = await createRosterStore(app.database).listPeople()
  let row = people.find(({ name }) => name === jan.name)
  if (row === undefined || row.emails.length > 0) return
  await app.database.create(rosterEmails, { email: jan.email, person_id: row.id, position: 1 })
  await seedFormer(app, {
    emails: [SHARED_EMAIL, 'lucie.benesova@external.test'],
    leftOn: '2026-06-30',
    name: 'Lucie Benešová',
    roleName: 'Redaktorka/redaktor',
  })
  await seedFormer(app, {
    emails: [SHARED_EMAIL],
    leftOn: '2025-06-30',
    name: 'Filip Beneš',
    roleName: 'Fotografka/fotograf',
  })

  await seedArticle(app, issueId, 'Co mi redakce dala na cestu', {
    at: ago(0),
    authors: [{ email: 'alzbeta.cerna@external.test', name: 'Alžběta Černá' }],
  })
  await seedArticle(app, issueId, 'Proč se vracím k poezii', {
    at: ago(2),
    authors: [{ email: 'barbora.simkova@external.test', name: 'Bára Dvořáková' }],
  })
  let winter = await seedArticle(app, issueId, 'Zima bez topení', {
    at: ago(4),
    authors: [{ email: 'eva.adamova@vednemesicnik.test', name: 'Eva Adamová' }],
  })
  await seedBatch(app, winter, issueId, {
    at: ago(4),
    count: 3,
    provider: jan,
    signatures: Array(3).fill(jan.name) as string[],
  })
  await seedArticle(app, issueId, 'Jak přežít první ročník', {
    at: ago(5),
    authors: [{ email: SHARED_EMAIL, name: 'Lucie Benešová' }],
  })
}
