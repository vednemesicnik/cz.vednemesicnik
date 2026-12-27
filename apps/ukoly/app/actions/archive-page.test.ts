import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { after, before, describe, it } from 'remix/test'

import { calendarDate, now } from '../domain/time.ts'
import { type SeededTask, seedTasks, workOf } from '../seed-tasks.server.ts'
import { routes } from '../routes.ts'
import {
  addBoard,
  EVA,
  JANA,
  MARIE,
  startTestApp,
  type TestApp,
  textOf,
  TOMAS,
} from '../test-app.server.ts'
import { archiveHref, type ArchiveView } from './archive-address.ts'

let testApp: TestApp
let jana: TestBrowser
let marie: TestBrowser

function cancelledTask(title: string, daysAgo: number, reason: string | null): SeededTask {
  return {
    addedBy: 'marie',
    addedDaysAgo: 70,
    isReady: true,
    steps: [{ by: 'marie', daysAgo, move: { move: 'cancel', reason } }],
    title,
  }
}

function doneTask(title: string, daysAgo: number): SeededTask {
  return {
    addedBy: 'marie',
    addedDaysAgo: 70,
    steps: workOf('jana', { done: daysAgo, started: 65, taken: 66 }),
    title,
  }
}

function deletedTask(daysAgo: number, reason: string): SeededTask {
  return {
    addedBy: 'marie',
    addedDaysAgo: 70,
    deleted: { by: 'marie', daysAgo, reason },
    title: 'Vymazaný název',
  }
}

const LONG_RESULT =
  '500 výtisků za 21 400 Kč, tiskárna je dovezla o dva dny dřív.\nNabídky ostatních tří tiskáren jsou v tabulce v odkazech.'

const TASKS: readonly SeededTask[] = [
  doneTask('Založit sdílený disk', 60),
  {
    addedBy: 'marie',
    addedDaysAgo: 70,
    steps: [
      { by: 'tomas', daysAgo: 66, move: 'take' },
      { by: 'eliska', daysAgo: 65, move: 'take' },
      { by: 'tomas', daysAgo: 60, move: 'start' },
      { by: 'tomas', daysAgo: 40, move: { move: 'finish', result: LONG_RESULT } },
    ],
    title: 'Objednat tisk',
  },
  {
    addedBy: 'marie',
    addedDaysAgo: 20,
    isReady: true,
    steps: [
      { by: 'tomas', daysAgo: 9, move: 'take' },
      { by: 'marie', daysAgo: 1, move: { move: 'cancel', reason: 'Výlet se nekoná.' } },
    ],
    title: 'Zajistit autobus',
  },
  cancelledTask('Zajistit fotografa', 50, null),
  doneTask('Zaplatit hosting', 3),
]

async function pageOf(browser: TestBrowser, key: string, view: Partial<ArchiveView> = {}) {
  return (await textOf(browser.get(archiveHref(key, view)))).replaceAll(NBSP, ' ')
}

/** What the page says, its markup left out, one bar for any run of it. */
async function archiveText(...asked: Parameters<typeof pageOf>): Promise<string> {
  let main = /<main[\s\S]*<\/main>/.exec(await pageOf(...asked))?.[0] ?? ''
  return main.replaceAll(/<style[\s\S]*?<\/style>|<[^>]+>/g, '|').replaceAll(/\s*\|[|\s]*/g, '|')
}

function dayBefore(days: number): string {
  return calendarDate(now().subtract({ minutes: days * 24 * 60 + 1 })).replaceAll(NBSP, ' ')
}

describe('the archive of a board (17a)', () => {
  before(async () => {
    testApp = await startTestApp('archive')
    marie = testApp.browser()
    await marie.signIn(MARIE)
    let close = async (key: string) =>
      marie.post(routes.settings.boards.close.href({ key }), {
        _csrf: await marie.csrfToken(routes.settings.index.href()),
      })
    type Seeded = [group: string, key: string, name: string, tasks: readonly SeededTask[]]
    /* A closed board leaves its group to the next one. */
    let closed: Seeded[] = [
      ['redakce', 'ples', 'Ples', [doneTask('Uklidit sál', 5)]],
      ['redakce', 'vylet', 'Výlet', []],
      ['vsichni', 'stary-spolek', 'Starý spolek', TASKS],
    ]
    let open: Seeded[] = [
      ['vsichni', 'spolek', 'Spolek', TASKS],
      ['redakce', 'redakce', 'Redakce', []],
      [
        'web',
        'web',
        'Web',
        [
          cancelledTask('Změnit hosting', 5, null),
          deletedTask(8, 'V popisu byla čísla dárců.\n\nPtejte se Jany.'),
        ],
      ],
      [
        'sefredaktorstvo',
        'sefredakce',
        'Šéfredakce',
        Array.from({ length: 21 }, (_, index) =>
          cancelledTask(`Číslo ${index + 1}`, 60 - index, null),
        ),
      ],
    ]
    for (let [group, key, name, tasks] of closed) {
      await addBoard(marie, { group, key, name })
      await seedTasks(testApp.database, key, tasks)
      await close(key)
    }
    for (let [group, key, name, tasks] of open) {
      await addBoard(marie, { group, key, name })
      await seedTasks(testApp.database, key, tasks)
    }
    jana = testApp.browser()
    await jana.signIn(JANA)
  })

  after(() => testApp.close())

  it('says of each task who had it, how it turned out and when, the newest first', async () => {
    let page = await archiveText(jana, 'spolek')
    let rows = [
      `Zajistit autobus|dosavadní řešitel: Tomáš Dvořák · #3|Výlet se nekoná.|Zrušeno|${dayBefore(1)}`,
      `Objednat tisk|řešitelé: Eliška Procházková, Tomáš Dvořák · #2|500 výtisků za 21 400 Kč, tiskárna je dovezla o dva dny dřív. Nabídky ostatních tří tiskáren jsou…|Hotovo|${dayBefore(40)}`,
      `Zajistit fotografa|bez řešitele · #4|Zrušeno|${dayBefore(50)}`,
      `Založit sdílený disk|řešitel: Jana Nováková · #1|Hotovo|${dayBefore(60)}`,
    ]
    assert.equal(page.includes(`|${rows.join('|')}|`), true, page)
    assert.doesNotMatch(page, /Zaplatit hosting/)
  })

  it('leads from each row to the task, under the name of the board', async () => {
    let page = await pageOf(jana, 'spolek')
    assert.match(page, /<title>Archiv nástěnky Spolek · Úkoly<\/title>/)
    assert.match(page, /<ul[^>]*aria-label="Archiv nástěnky Spolek"/)
    assert.match(page, /<h1[^>]*>Spolek<\/h1>/)
    assert.match(page, /href="\/boards\/spolek\/tasks\/3"/)
    assert.match(page, /Přidat úkol/)
    /* The tabs over the board and its archive. */
    assert.match(
      page,
      /<nav aria-label="Nástěnka Spolek"[^>]*><a href="\/boards\/spolek"[^>]*>Nástěnka<\/a><a aria-current="page" href="\/boards\/spolek\/archive"[^>]*>Archiv<\/a>/,
    )
    /* The panel's item of the board. */
    assert.match(page, /<a(?=[^>]*aria-current="page")(?=[^>]*href="\/boards\/spolek")/)
  })

  it('is searched by title, without diacritics too, and stays in the address', async () => {
    let page = await pageOf(jana, 'spolek', { query: 'zajistit AUTO' })
    assert.match(page, /Zajistit autobus/)
    assert.doesNotMatch(page, /Objednat tisk|Zajistit fotografa/)
    assert.match(page, /<input(?=[^>]*name="q")(?=[^>]*value="zajistit AUTO")/)
    assert.match(await archiveText(jana, 'spolek', { query: 'fotografa' }), /bez řešitele · #4/)
  })

  it('says where else a task may be when the search finds none (17b)', async () => {
    let page = await archiveText(jana, 'spolek', { query: 'tiskárna' })
    assert.match(
      page,
      /\|Pro „tiskárna“ se nic nenašlo\|Prvních 30 dní po dokončení najdete úkoly na nástěnce ve sloupci Hotovo\.\|Zobrazit celý archiv\|/,
    )
    /* Nothing stands in _Hotovo_ of this board. */
    assert.match(
      await archiveText(marie, 'sefredakce', { query: 'tiskárna' }),
      /\|Pro „tiskárna“ se nic nenašlo\|Zobrazit celý archiv\|/,
    )
  })

  it('explains a deleted task by a row that leads nowhere, and a search leaves it out', async () => {
    let page = await pageOf(marie, 'web')
    assert.doesNotMatch(page, /Vymazaný název|tasks\/2"/)
    assert.match(page, /<div data-record-row="" data-unlinked=""/)
    assert.match(page, />V popisu byla čísla dárců\.\n\nPtejte se Jany\.</)
    assert.equal(
      (await archiveText(marie, 'web')).includes(
        `|Úkol #2|správce: ${MARIE.name}|V popisu byla čísla dárců.\n\nPtejte se Jany.|Smazáno|${dayBefore(8)}|`,
      ),
      true,
    )
    assert.match(
      await archiveText(marie, 'web', { query: 'název' }),
      /\|Pro „název“ se nic nenašlo\|Smazané úkoly podle názvu najít nejde\.\|Zobrazit celý archiv\|/,
    )
  })

  it('comes in pages that keep the search', async () => {
    let first = await pageOf(marie, 'sefredakce', { query: 'číslo' })
    assert.match(
      first,
      /href="\/boards\/sefredakce\/archive\?q=%C4%8D%C3%ADslo&(amp;|#38;)?page=2"/,
    )
    assert.match(first, />Číslo 21</)
    assert.doesNotMatch(first, />Číslo 1</)
    /* A page past the last is the last, and what is no page is the first. */
    assert.match(await pageOf(marie, 'sefredakce', { page: 9 }), />Číslo 1</)
    assert.match(await textOf(marie.get('/boards/sefredakce/archive?page=x')), />Číslo 21</)
  })

  it('says when it is empty and what comes to it, with nothing to search (17d)', async () => {
    let open = await archiveText(jana, 'redakce', { query: 'cokoli' })
    assert.match(
      open,
      /\|Archiv je prázdný\|Zrušené úkoly sem přijdou hned, hotové 30 dní po dokončení\. Úkoly se smažou tři roky po zrušení nebo dokončení\.\|/,
    )
    assert.doesNotMatch(open, /Hledat|Zobrazit celý archiv|cokoli/)

    let closed = await archiveText(jana, 'ples')
    assert.match(closed, /\|Archiv je prázdný\|Hotové úkoly sem přijdou 30 dní po dokončení\.\|/)
    assert.doesNotMatch(await archiveText(jana, 'vylet'), /Archiv je prázdný\|[^|]+úkoly/)
  })

  it('of a closed board is read and searched, and adds nothing', async () => {
    let page = await archiveText(jana, 'stary-spolek', { query: 'autobus' })
    assert.match(page, /Nástěnka je zavřená od \d+\. \d+\. \d{4}\. Úkoly na ní jde jen číst\./)
    assert.match(page, /Zajistit autobus/)
    assert.doesNotMatch(page, /Přidat úkol/)
  })

  it('is read by the board’s group and by an administrator, and is nowhere for others', async () => {
    let path = archiveHref('sefredakce')
    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    assert.equal((await tomas.get(path)).status, 200)
    assert.match(await archiveText(marie, 'sefredakce'), /Nejste ve skupině sefredaktorstvo@/)
    assert.equal((await jana.get(path)).status, 404)
    assert.equal((await jana.get(archiveHref('neni'))).status, 404)
    let eva = testApp.browser()
    await eva.signIn(EVA)
    assert.equal((await eva.get(archiveHref('spolek'))).status, 404)
    let signedOut = await testApp.browser().get(path)
    assert.equal(signedOut.status, 303)
    assert.match(signedOut.headers.get('location') ?? '', /^\/sign-in/)
  })
})
