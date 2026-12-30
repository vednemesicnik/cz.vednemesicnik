import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readSectionHeadings } from '@vednemesicnik/server-kit/fixtures/section-headings.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { createPeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { openDatabase } from '../../../data/database.server.ts'
import { now } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import { JANA, MARIE, startTestApp, type TestApp, textOf, TOMAS } from '../../../test-app.server.ts'

/* _Změny Nastavení_ (`20e`) and its section in Settings (`20a`), through the whole app. */

const SETTINGS = routes.settings.index.href()
const CHANGES = routes.settings.changes.href()
const SPOLEK = { group: 'vsichni@vednemesicnik.test', keepsContent: 'on', name: 'Spolek' }
const REDAKCE = { group: 'sefredaktorstvo@vednemesicnik.test', name: 'Redakce' }
const VYBOR = { group: 'vybor@vednemesicnik.test', name: 'Výbor' }

let testApp: TestApp
let marie: TestBrowser

async function send(path: string, fields: Record<string, string> = {}): Promise<void> {
  let sent = await marie.post(path, { _csrf: await marie.csrfToken(SETTINGS), ...fields })
  assert.equal(sent.status, 303, path)
}

function addSection(fields: Record<string, string>): Promise<void> {
  return send(routes.settings.sections.create.href(), fields)
}

/** The IDs of the sections, in their order. */
async function sectionIds(): Promise<string[]> {
  let page = await textOf(marie.get(SETTINGS))
  return [...page.matchAll(/\/settings\/sections\/([0-9a-z]{24})\/edit/g)].map(([, id]) => id!)
}

async function move(id: string, to: Record<string, string>): Promise<void> {
  let seen = (await sectionIds()).join(',')
  await send(routes.settings.sections.move.href({ id }), { seen, ...to })
}

/** The page of changes as text, with ordinary spaces. */
async function changesText(): Promise<string> {
  let page = await textOf(marie.get(CHANGES))
  return page
    .slice(page.indexOf('<main'))
    .replace(/<style.*?<\/style>|<[^>]*>/gs, '')
    .replaceAll(NBSP, ' ')
    .replaceAll('\u2060', '')
}

/** Checks that the page has these changes of Marie's, in this order. */
async function assertChanges(sentences: readonly string[]): Promise<void> {
  let page = await changesText()
  let places = sentences.map((sentence) => page.indexOf(`${sentence} · Marie Horáková`))
  assert.ok(!places.includes(-1), page)
  assert.deepEqual(
    places.toSorted((one, other) => one - other),
    places,
  )
}

describe('the changes of Settings of Portál', () => {
  beforeEach(async () => {
    await testApp?.close()
    testApp = await startTestApp('changes')
    marie = testApp.browser()
    await marie.signIn(MARIE)
  })

  after(async () => {
    await testApp.close()
  })

  it('are behind the section that ends Settings, once there are any', async () => {
    let before = readSectionHeadings(await textOf(marie.get(SETTINGS)))
    assert.deepEqual(before, ['Sekce', 'Správci'])
    assert.match(await changesText(), /Zatím tu nejsou žádné záznamy\./)

    await addSection(SPOLEK)

    let settings = await textOf(marie.get(SETTINGS))
    assert.deepEqual(readSectionHeadings(settings), ['Sekce', 'Správci', 'Změny Nastavení'])
    assert.ok(settings.includes(`href="${CHANGES}"`))
    assert.match(settings, /Poslední změna [\d. ]+, \d+:\d\d · Marie Horáková/)
  })

  it('say what was done with a section, who did it and when', async () => {
    await addSection(SPOLEK)
    await addSection(REDAKCE)
    let [, id = ''] = await sectionIds()
    await send(routes.settings.sections.update.href({ id }), { ...VYBOR, name: 'Redakce a web' })
    await send(routes.settings.sections.remove.href({ id }))

    await assertChanges([
      'Odebrána sekce Redakce a web',
      'Změněn název sekce: Redakce → Redakce a web',
      'Změněna skupina sekce Redakce a web: sefredaktorstvo@vednemesicnik.test → vybor@vednemesicnik.test',
      'Přidána sekce Redakce',
      'Nastavena skupina sekce Redakce: sefredaktorstvo@vednemesicnik.test',
      'Přidána sekce Spolek',
      'Nastavena skupina sekce Spolek: vsichni@vednemesicnik.test',
      'Vybrána sekce, podle jejíž skupiny Portál pozná členy spolku: Spolek',
    ])
    let page = await changesText()
    assert.match(page, /\d{4}, \d+:\d\dOdebrána sekce/)
    assert.doesNotMatch(page, /Správci/)
  })

  it('say which section the members of the association are known by, and from which it went', async () => {
    await addSection(SPOLEK)
    await addSection(REDAKCE)
    let [, id = ''] = await sectionIds()
    await send(routes.settings.sections.update.href({ id }), { ...REDAKCE, keepsContent: 'on' })

    await assertChanges([
      'Vybrána jiná sekce, podle jejíž skupiny Portál pozná členy spolku: Spolek → Redakce',
      'Přidána sekce Redakce',
    ])
  })

  it('say what moved in the order, and both of two neighbours', async () => {
    await addSection(SPOLEK)
    await addSection({ ...REDAKCE, name: 'Besedy, výstavy' })
    await addSection(VYBOR)
    let [spolek = '', , vybor = ''] = await sectionIds()
    await move(vybor, { to: '0' })
    await move(vybor, { direction: 'down' })
    await move(spolek, { to: '2' })

    await assertChanges([
      'Změněno pořadí sekce Spolek: 1. místo → 3. místo',
      'Změněno pořadí sekcí: „Výbor“, „Spolek“ → „Spolek“, „Výbor“',
      'Změněno pořadí sekce Výbor: 3. místo → 1. místo',
    ])

    await move(spolek, { direction: 'up' })
    await assertChanges([
      'Změněno pořadí sekcí: „Besedy, výstavy“, „Spolek“ → „Spolek“, „Besedy, výstavy“',
      'Změněno pořadí sekce Spolek: 1. místo → 3. místo',
    ])
  })

  it('name the group’s section as it was called then, also one older than the record', async () => {
    await addSection(REDAKCE)
    let opened = openDatabase(testApp.databaseFile)
    try {
      await opened.database.exec('DELETE FROM settings_changes')
    } finally {
      await opened.close()
    }
    let [id = ''] = await sectionIds()
    let update = routes.settings.sections.update.href({ id })
    await send(update, { ...VYBOR, name: 'Redakce' })
    await send(update, { ...VYBOR, name: 'Web' })
    await send(routes.settings.sections.remove.href({ id }))

    await assertChanges([
      'Odebrána sekce Web',
      'Změněn název sekce: Redakce → Web',
      'Změněna skupina sekce Redakce: sefredaktorstvo@vednemesicnik.test → vybor@vednemesicnik.test',
    ])
  })

  it('say who became an administrator and who no longer is', async () => {
    await send(routes.settings.admins.add.href(), { email: TOMAS.email })
    let [, remove = ''] =
      /href="(\/settings\/admins\/[^"]+\/remove)"/.exec(await textOf(marie.get(SETTINGS))) ?? []
    await send(remove)

    await assertChanges([`Odebrán správce ${TOMAS.email}`, `Přidán správce ${TOMAS.email}`])
  })

  it('tell two people of one name apart by their addresses', async () => {
    await addSection(SPOLEK)
    let opened = openDatabase(testApp.databaseFile)
    try {
      let people = createPeopleStore(opened.database)
      await people.recordSignIn('horakova.marie@vednemesicnik.test', MARIE.name, now())
    } finally {
      await opened.close()
    }

    let who = `Marie Horáková, ${MARIE.email}`
    assert.ok((await changesText()).includes(`Přidána sekce Spolek · ${who}`))
  })

  it('are not there for somebody who does not administer', async () => {
    let jana = testApp.browser()
    await jana.signIn(JANA)
    assert.equal((await jana.get(CHANGES)).status, 404)
  })
})
