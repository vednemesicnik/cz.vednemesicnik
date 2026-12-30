import { createProofreadersStore } from './data/proofreaders.server.ts'
import { now } from './domain/time.ts'
import type { TestApp } from './test-app.server.ts'

type SeededPerson = { email: string; name: string }

/**
 * Past changes of Settings for the fake app, by two administrators of one name, that leave the
 * lists as they were: the namesake's account came and went.
 */
export async function seedSettingsChanges(
  app: TestApp,
  {
    administrator,
    formerProofreaders,
    namesake,
  }: { administrator: SeededPerson; formerProofreaders: string; namesake: SeededPerson },
): Promise<void> {
  let { directory } = app
  let daysAgo = (days: number) => now().subtract({ hours: 24 * days })

  await app.people.recordSignIn(namesake.email, namesake.name, daysAgo(40))
  await directory.addAccount(administrator.email, namesake.email, daysAgo(40))
  let account = await directory.findAccount(namesake.email)
  if (account === null) throw new Error('The namesake’s account was not seeded.')
  await directory.setAdmin(administrator.email, account.id, true, daysAgo(39))
  await createProofreadersStore(app.database).save(formerProofreaders, namesake.email, daysAgo(21))
  await directory.removeAccount(administrator.email, account.id, daysAgo(8))
}
