import { createGroupStore } from './data/artwork-groups.server.ts'
import { now } from './domain/time.ts'
import type { Link } from './domain/link.ts'
import { ARTWORKS_FOLDER_NAME, LICENCES_FOLDER_NAME } from './domain/article-folders.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { seedArticle, seedBatch, started, type TestApp } from './test-app.server.ts'

/** A committed group of the issue with its folders and its link for uploads. */
export async function seedGroup(
  app: TestApp,
  issueId: string,
  name: string,
): Promise<{ articleId: null; groupId: string; link: Link }> {
  let groups = createGroupStore(app.database)
  let begun = started(
    await groups.startAttempt({
      at: now(),
      formKey: `seeded-group-${newKey()}`,
      issueId,
      name,
      nameKey: name.toLowerCase(),
      note: '',
      startedBy: { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' },
    }),
  )
  if (begun === 'name-taken') throw new Error('The issue has such a group.')
  let id = begun.attempt.id
  let folderId = `f-group-${id}`
  app.drive.seedFolder(folderId, name, '')
  await groups.setDriveId(id, 'folder', folderId)
  for (let [kind, folderName] of [
    ['artworks-folder', ARTWORKS_FOLDER_NAME],
    ['licences-folder', LICENCES_FOLDER_NAME],
  ] as const) {
    let subfolderId = `f-group-${kind}-${id}`
    app.drive.seedFolder(subfolderId, folderName, folderId)
    await groups.setDriveId(id, kind, subfolderId)
  }
  await groups.setDriveId(id, 'meta', `m-group-${id}`)
  await groups.commit(id, now())
  let group = (await groups.listByIssue(issueId)).find((each) => each.id === id)
  if (group?.link == null) throw new Error('The group was not seeded.')
  return { articleId: null, groupId: group.id, link: group.link }
}

const TITLES = [
  'Ranní vlak do města',
  'Co zbylo z letního kina',
  'Trh na nábřeží',
  'Poslední zvonění',
  'Dílna v suterénu',
  'Most, který nikam nevede',
  'Hlasy z kolejí',
  'Zahrada za tratí',
  'Knihovna otevřená do noci',
  'Sníh v dubnu',
  'Cesta kolem rybníka',
  'Papírové město',
]

/**
 * What the proposals of `16l` and `16m` are drawn from, from addresses not on the seeded roster:
 * one article, a namesake of somebody outside the newsroom, two people of one address, twelve
 * articles of one author, and artworks sent to a group.
 */
export async function seedSuggestions(app: TestApp, issueId: string): Promise<void> {
  let ago = (days: number) => now().subtract({ hours: 24 * days })
  let anna = { email: 'anna.vesela@external.test', name: 'Anna Veselá' }
  let barbora = { email: 'simkova.b@external.test', name: 'Barbora Šimková' }
  let petr = { email: 'petr.dlouhy@external.test', name: 'Petr Dlouhý' }
  let studio = 'atelier.benes@external.test'

  await seedArticle(app, issueId, 'Město, které nespí', { at: ago(1), authors: [anna] })
  let barboras = await seedArticle(app, issueId, 'Den, kdy škola ztichla', {
    at: ago(3),
    authors: [barbora],
  })
  await seedBatch(app, barboras, issueId, {
    at: ago(3),
    count: 4,
    provider: barbora,
    signatures: Array(4).fill(barbora.name) as string[],
  })
  await seedArticle(app, issueId, 'Tisk z linolea', {
    at: ago(5),
    authors: [{ email: studio, name: 'Klára Benešová' }],
  })
  await seedArticle(app, issueId, 'Barvy z kuchyně', {
    at: ago(6),
    authors: [{ email: studio, name: 'Filip Beneš' }],
  })
  for (let [index, title] of TITLES.entries()) {
    await seedArticle(app, issueId, title, { at: ago(7 + index), authors: [petr] })
  }
  await seedBatch(app, await seedGroup(app, issueId, 'Mapa obce'), issueId, {
    at: ago(8),
    count: 5,
    provider: { email: 'ema.kratka@external.test', name: 'Ema Krátká' },
    signatures: ['Ema Krátká', 'Jan Kolář', 'Zuzana Bílá', 'Ota Černý', 'Ema Krátká'],
  })
}
