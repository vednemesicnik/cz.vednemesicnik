import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'

import { EDITOR, draft } from '../../data/test-data.server.ts'
import { today } from '../../domain/dates.ts'
import { routes } from '../../routes.ts'
import { type SignedInApp, startSignedInApp } from '../../signed-in-app.server.ts'

let app: SignedInApp

before(async () => {
  app = await startSignedInApp()
})

after(async () => {
  await app.close()
})

describe('issuing with the PDF', () => {
  it('hands the file over on the page it leads to, once', async () => {
    let created = await app.repository.createDraft(
      draft({ dueDate: today().add({ days: 14 }), issueDate: today() }),
      EDITOR,
    )
    let answered = await app.post(routes.invoices.issue.href({ id: created.id }), {
      landing: 'pdf',
    })
    assert.equal(answered.status, 303)
    let landing = new URL(answered.headers.get('Location') ?? '', 'http://localhost')
    let handover = `content="1; url=${routes.invoices.document.href({ id: created.id })}"`

    let first = await (await app.browser.get(landing.pathname)).text()
    assert.ok(first.includes(handover), 'the page does not lead to the file')
    let reloaded = await (await app.browser.get(landing.pathname)).text()
    assert.ok(!reloaded.includes(handover), 'a reload downloads the file again')
  })
})
