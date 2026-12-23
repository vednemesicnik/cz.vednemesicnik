import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createIssueStore } from '../../data/issues.server.ts'
import { artworkBatches } from '../../data/schema.generated.ts'
import { PRINT_HANDOFF_JOB } from '../../domain/print-handoff.ts'
import { textOf } from '../../plain-text.ts'
import {
  connectDriveAccount,
  createTestApp,
  seedAdmin,
  seedArticle,
  seedBatch,
  seedIssue,
  type TestApp,
  type TestBrowser,
} from '../../test-app.server.ts'

const MARIE = 'marie@vednemesicnik.test'
const ISSUE = 'VDM_2026_7'
const DETAIL = `/issues/${ISSUE}`

/** The section _Podklady pro tisk_ as text, or `null` when the page has none. */
function section(html: string): string | null {
  let found = /<section aria-labelledby="print-title"[^>]*>(.*?)<\/section>/s.exec(html)
  return found === null ? null : textOf(found[1] ?? '').trim()
}

async function issueApp(): Promise<{ app: TestApp; editor: TestBrowser; issueId: string }> {
  let app = await createTestApp()
  await seedAdmin(app, MARIE)
  await connectDriveAccount(app)
  let issueId = await seedIssue(app, ISSUE)
  app.drive.seedFolder(`f-${ISSUE}-print`, '_Podklady_pro_tisk', `f-${ISSUE}`)
  let editor = app.browser()
  await editor.signInAs(MARIE, 'Marie Horáková')
  return { app, editor, issueId }
}

describe('Podklady pro tisk in the issue detail (12t)', () => {
  it('says no update went through yet, with the folder’s button', async () => {
    let { app, editor } = await issueApp()
    try {
      let html = await (await editor.get(DETAIL)).text()
      assert.equal(
        section(html),
        'Podklady pro tisk První úplná aktualizace zatím neproběhla. Otevřít podklady pro tisk (otevře se v nové záložce)',
      )
      assert.ok(html.includes('href="https://drive.google.com/drive/folders/f-VDM_2026_7-print"'))
    } finally {
      await app.close()
    }
  })

  it('counts what the last full run copied and says when the next one starts', async () => {
    let { app, editor, issueId } = await issueApp()
    try {
      let article = await seedArticle(app, issueId)
      let batch = await seedBatch(app, article, issueId, { count: 3 })
      await app.database.update(artworkBatches, batch.id, {
        approved_at: '2026-11-22T10:00:00.000Z',
        consent_file_id: 'c-1',
      })
      await app.jobRunner.runScheduled(PRINT_HANDOFF_JOB)

      let line = section(await (await editor.get(DETAIL)).text()) ?? ''
      assert.match(
        line,
        /^Podklady pro tisk 3 díla · poslední úplná aktualizace dnes ve? \d+:\d\d · další aktualizace (zítra )?ve? \d+:30 /,
      )
    } finally {
      await app.close()
    }
  })

  it('links to the job’s history after a failed run', async () => {
    let { app, editor } = await issueApp()
    try {
      app.drive.failStep('sheets')
      await app.jobRunner.runScheduled(PRINT_HANDOFF_JOB)
      let html = await (await editor.get(DETAIL)).text()
      assert.match(
        section(html) ?? '',
        /První úplná aktualizace zatím neproběhla · při aktualizaci nastala chyba/,
      )
      assert.match(
        html,
        /<a href="\/settings\/jobs\/print-handoff" class="rmxc-[^"]+">při\u00a0aktualizaci/,
      )
    } finally {
      await app.close()
    }
  })

  it('is not on a closed issue nor on an unfinished one', async () => {
    let { app, editor, issueId } = await issueApp()
    try {
      await createIssueStore(app.database).close(issueId, Temporal.Now.instant())
      assert.equal(section(await (await editor.get(DETAIL)).text()), null)

      await seedIssue(app, 'VDM_2026_8', { isComplete: false })
      assert.equal(section(await (await editor.get('/issues/VDM_2026_8')).text()), null)
    } finally {
      await app.close()
    }
  })

  it('lists the job in Úlohy na pozadí', async () => {
    let { app, editor } = await issueApp()
    try {
      let text = textOf(await (await editor.get('/settings/jobs')).text())
      assert.ok(text.includes('Podklady pro tisk'))
      assert.ok(text.includes('schválené texty a díla do složky pro grafika'))
    } finally {
      await app.close()
    }
  })
})
