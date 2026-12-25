import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createArticleStore } from '../data/articles.server.ts'
import { type ArtworkStore, createArtworkStore } from '../data/artworks.server.ts'
import { artworkBatches, issues } from '../data/schema.generated.ts'
import { batchState } from '../domain/artwork.ts'
import { stamp } from '../domain/time.ts'
import type { FakeFile } from '../drive/fake-drive.server.ts'
import { replyCheckUnavailable } from '../mail/reply-check.server.ts'
import { seedGroup } from '../seed-print.server.ts'
import { askedInRun, runReplies } from '../seed-replies.server.ts'
import {
  createTestApp,
  seedArticle,
  seedBatch,
  seedIssue,
  type TestApp,
} from '../test-app.server.ts'

const AT = Temporal.Instant.from('2026-12-23T09:10:00Z')
const MARIE = { email: 'marie@vednemesicnik.test', displayName: 'Marie Horáková' }
const NOTHING = { error: null, summary: null }

let app: TestApp
let article: Awaited<ReturnType<typeof seedArticle>>
let batchId: string
let issueId: string
let store: ArtworkStore

function pdfs(): FakeFile[] {
  return app.drive.files().filter((file) => !file.isTrashed && file.mimeType === 'application/pdf')
}

/** The page the last PDF was made from, which the fake keeps in its temporary Doc. */
function lastPage(): string {
  return app.drive.files().findLast((file) => file.name.startsWith('_tmp_'))?.content ?? ''
}

async function stateOf(id = batchId): Promise<string | null> {
  let batch = await store.findBatch(id)
  return batch === null ? null : batchState(batch)
}

async function verify(): Promise<void> {
  let messageId = (await store.findBatch(batchId))?.replyMessageId ?? ''
  assert.ok(await store.verifyConsent(batchId, messageId, MARIE, AT))
}

describe('a run of the reply check of artworks', () => {
  beforeEach(async () => {
    app = await createTestApp()
    store = createArtworkStore(app.database)
    issueId = await seedIssue(app, 'VDM_2026_5')
    article = await seedArticle(app, issueId, 'Ilustrace k textům o volbách')
    batchId = (await seedBatch(app, article, issueId)).id
  })

  afterEach(async () => {
    await app.close()
  })

  it('asks about every open batch with what finds its thread', async () => {
    let unsent = await seedBatch(app, article, issueId, { isSent: false })
    let asked = await askedInRun(app)
    assert.deepEqual(
      asked.map(({ key }) => key),
      [batchId, unsent.id],
    )
    assert.deepEqual(asked[0], {
      expectedReply: 'Souhlasím',
      key: batchId,
      sender: 'klara.simkova@external.test',
      subjectContains: ['Ilustrace k textům o volbách'],
      subjectPrefix: 'Žádost o potvrzení souhlasu s užitím obrazových děl',
      subjectTag: (await store.findBatch(batchId))?.tag,
    })
  })

  it('asks nothing when no batch is open, and leaves out a closed issue', async () => {
    await app.database.query(issues).update({ closed_at: stamp(AT) })
    assert.deepEqual(await runReplies(app), NOTHING)
    assert.deepEqual(app.mailbox.asked, [])
  })

  it('puts another reply in Ke kontrole with its own text, and files nothing', async () => {
    app.mailbox.reply(batchId, 'ok, souhlas')
    assert.deepEqual(await runReplies(app), NOTHING)
    assert.equal(await stateOf(), 'review')
    assert.equal((await store.findBatch(batchId))?.replyText, 'ok, souhlas')
    assert.equal(await store.reviewCount(), 1)
    assert.deepEqual(pdfs(), [])
  })

  it('files an exact consent in Licence, approves the batch and forgets the reply’s text', async () => {
    app.mailbox.reply(batchId, 'Souhlasím')
    assert.deepEqual(await runReplies(app), NOTHING)
    let batch = await store.findBatch(batchId)
    let [pdf] = pdfs()
    assert.equal(await stateOf(), 'approved')
    assert.equal(batch?.consentFileId, pdf?.id)
    assert.equal(batch?.replyText, null)
    assert.equal(pdf?.parentId, article.licencesFolderId)
    assert.match(pdf?.name ?? '', /^Klára Šimková - obrazová díla [0-9a-f]{64}\.pdf$/)
    let page = lastPage()
    assert.ok(page.includes('Článek: <b>Ilustrace k textům o volbách</b>'))
    assert.ok(page.includes('Prosíme o souhlas s užitím děl.'), 'the request is in it too')
    assert.ok(!page.includes('ručně posouzena'))
    assert.deepEqual(await askedInRun(app), [])
  })

  it('names an artwork group as one in the consent it files', async () => {
    let group = await seedGroup(app, issueId, { name: 'Mapa obce', note: '' })
    app.drive.seedFolder(`licences-folder-${group.groupId}`, 'Licence', '')
    app.mailbox.reply((await seedBatch(app, group, issueId)).id, 'Souhlasím')
    assert.deepEqual(await runReplies(app), NOTHING)
    let page = lastPage()
    assert.ok(page.includes('Skupina obrazových děl: <b>Mapa obce</b>'))
    assert.ok(!page.includes('Článek:'))
  })

  it('files a consent a person recorded, with the note, and never a discarded one by itself', async () => {
    app.mailbox.reply(batchId, 'ok, souhlas')
    await runReplies(app)
    await verify()
    await runReplies(app)
    assert.equal(await stateOf(), 'approved')
    assert.ok(lastPage().includes('Odpověď poskytovatele byla ručně posouzena jako souhlas.'))

    let discarded = await seedBatch(app, article, issueId)
    await app.database
      .query(artworkBatches)
      .where({ id: discarded.id })
      .update({ discarded_at: stamp(AT) })
    app.mailbox.reply(discarded.id, 'Souhlasím')
    await runReplies(app)
    assert.equal(pdfs().length, 1)
    assert.equal((await store.findBatch(discarded.id))?.approvedAt, null)
  })

  it('changes nothing and asks again after a question that failed, whole or for one batch', async () => {
    let before = await store.findBatch(batchId)
    app.mailbox.reply(batchId, 'Souhlasím')
    app.mailbox.fail('no answer in time')
    assert.deepEqual(await runReplies(app), {
      error: 'Reply check failed: no answer in time',
      summary: null,
    })
    assert.deepEqual(await store.findBatch(batchId), before)

    app.mailbox.fail(null)
    app.mailbox.say(batchId, { state: 'failed' })
    assert.deepEqual(await runReplies(app), {
      error: 'Reply check failed: no batch could be checked',
      summary: null,
    })
    assert.equal(await stateOf(), 'provider')

    let other = await seedBatch(app, article, issueId)
    app.mailbox.reply(other.id, 'Souhlasím')
    assert.deepEqual(await runReplies(app), NOTHING)
    assert.equal(await stateOf(), 'provider')
    assert.equal(await stateOf(other.id), 'approved')
    assert.equal((await askedInRun(app)).length, 1)
  })

  it('names the variables it lacks as the run’s error', async () => {
    app.mailbox.ask = replyCheckUnavailable(['GAS_MAIL_REPLY_CHECK_URL']).ask
    let { error } = await runReplies(app)
    assert.equal(error, 'Reply check failed: GAS_MAIL_REPLY_CHECK_URL not configured')
  })

  it('writes every reply down though it has no access to Drive, and files the consent later', async () => {
    let other = await seedBatch(app, article, issueId)
    app.mailbox.reply(batchId, 'Souhlasím')
    app.mailbox.reply(other.id, 'ok, souhlas')
    let { error } = await runReplies(app, {
      token: async () => ({ ok: false, reason: 'unavailable' }),
    })
    assert.equal(error, 'No access to Drive: unavailable')
    assert.equal(await stateOf(other.id), 'review')
    assert.equal((await store.findBatch(batchId))?.archiveFailedAt, null)
    await runReplies(app)
    assert.equal(await stateOf(), 'approved')
  })

  it('says on the batch that its archive failed, goes on with the others and mends it', async () => {
    let other = await seedBatch(app, article, issueId)
    app.mailbox.reply(batchId, 'Souhlasím')
    app.mailbox.reply(other.id, 'Souhlasím')
    let articles = createArticleStore(app.database)
    await articles.markMissing(article.articleId, ['licences'], AT)
    assert.deepEqual(await runReplies(app), NOTHING)
    assert.equal(await stateOf(), 'error')
    assert.equal(await stateOf(other.id), 'error')
    await articles.clearMissing(article.articleId, ['licences'])
    await runReplies(app)
    assert.equal(await stateOf(), 'approved')
    assert.equal(await stateOf(other.id), 'approved')
    assert.equal(pdfs().length, 2)
  })

  it('goes on past a conversation it cannot file', async () => {
    let other = await seedBatch(app, article, issueId)
    let broken = app.mailbox.reply(batchId, 'Souhlasím')
    /* A mail this code did not think of. */
    Object.defineProperty(broken.messages[1], 'body', {
      enumerable: true,
      get() {
        throw new RangeError('Bydlím v Dlouhé 5')
      },
    })
    app.mailbox.ask = async () => ({
      ok: true,
      results: new Map([
        [batchId, broken],
        [other.id, app.mailbox.reply(other.id, 'Souhlasím')],
      ]),
    })
    assert.deepEqual(await runReplies(app), NOTHING)
    assert.equal(await stateOf(other.id), 'approved')
    let error = (await store.findBatch(batchId))?.archiveError
    assert.equal(error, 'The conversation could not be filed: RangeError.')
  })

  it('takes the PDF of a run that died before writing it down', async () => {
    let before = await app.database.findOne(artworkBatches, { where: { id: batchId } })
    app.mailbox.reply(batchId, 'Souhlasím')
    await runReplies(app)
    let filed = pdfs().map(({ id }) => id)
    /* As the process died just before the database. */
    await app.database
      .query(artworkBatches)
      .where({ id: batchId })
      .update({ approved_at: null, consent_file_id: null, checked_at: before?.checked_at ?? null })
    await runReplies(app)
    assert.equal(await stateOf(), 'approved')
    assert.deepEqual(
      pdfs().map(({ id }) => id),
      filed,
    )
  })

  it('puts the PDF in the bin when the consent was taken back while it was filed', async () => {
    app.mailbox.reply(batchId, 'ok, souhlas')
    await runReplies(app)
    await verify()
    let undone: Promise<boolean> | null = null
    app.drive.onCall((call) => {
      if (call.includes('/export')) undone ??= store.undoVerification(batchId)
    })
    await runReplies(app)
    assert.equal(await undone, true)
    assert.equal(await stateOf(), 'review')
    assert.deepEqual(pdfs(), [])
  })

  it('files nothing for a decision about a reply a newer one replaced', async () => {
    app.mailbox.reply(batchId, 'ok, souhlas')
    await runReplies(app)
    await verify()
    app.mailbox.reply(batchId, 'Vlastně ne, promiňte.')
    await runReplies(app)
    assert.equal(await stateOf(), 'review')
    assert.equal((await store.findBatch(batchId))?.consentVerifiedAt, null)
    assert.deepEqual(pdfs(), [])
  })

  it('begins no archive once its time is up, and files the rest in the next run', async () => {
    let other = await seedBatch(app, article, issueId)
    app.mailbox.reply(batchId, 'Souhlasím')
    app.mailbox.reply(other.id, 'Souhlasím')
    let clock = AT
    app.drive.onCall((call) => {
      if (call.includes('/export')) clock = clock.add({ minutes: 7 })
    })
    assert.deepEqual(await runReplies(app, { at: AT, now: () => clock }), NOTHING)
    assert.equal(pdfs().length, 1)
    assert.equal((await store.findBatch(other.id))?.archiveFailedAt, null, 'no failure of its own')
    await runReplies(app, { at: AT.add({ minutes: 30 }) })
    assert.equal(await stateOf(), 'approved')
    assert.equal(await stateOf(other.id), 'approved')
    assert.equal(pdfs().length, 2)
  })
})
