import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { beforeEach, describe, it } from 'remix/test'

import { createArtworkFiles } from './artwork-files.server.ts'
import { archiveConversation, type ConsentConversation } from './conversation-archive.server.ts'
import { createFakeDrive, type FakeDrive, type FakeFile } from './fake-drive.server.ts'

const FOLDER = 'licences-1'

let drive: FakeDrive

function archive(changes: Partial<ConsentConversation> = {}) {
  let files = createArtworkFiles({ accessToken: 'test-access-token', fetch: drive.fetch })
  return archiveConversation(files, {
    consentId: 'batch-1',
    fileName: 'Klára Šimková - obrazová díla',
    folderId: FOLDER,
    html: '<p>Souhlasím</p>',
    replyMessageId: 'm-1',
    ...changes,
  })
}

function kept(mimeType: string): FakeFile[] {
  return drive.files().filter((file) => !file.isTrashed && file.mimeType === mimeType)
}

const pdfs = () => kept('application/pdf')
const docs = () => kept('application/vnd.google-apps.document')

describe('filing a consent’s conversation', () => {
  beforeEach(() => {
    drive = createFakeDrive()
    drive.seedFolder(FOLDER, 'Licence', 'article-1')
  })

  it('stores one PDF named after its hash, and leaves no Doc behind', async () => {
    let result = await archive()
    let [pdf, ...others] = pdfs()
    assert.deepEqual(result, { fileId: pdf?.id })
    assert.equal(others.length, 0)
    assert.equal(pdf?.parentId, FOLDER)
    assert.match(pdf?.name ?? '', /^Klára Šimková - obrazová díla [0-9a-f]{64}\.pdf$/)
    assert.deepEqual(docs(), [])
  })

  it('takes the PDF it already made of the same reply, and makes one of another', async () => {
    let first = await archive()
    assert.deepEqual(await archive(), first)
    assert.equal(pdfs().length, 1)
    assert.notDeepEqual(await archive({ replyMessageId: 'm-2' }), first)
    assert.equal(pdfs().length, 2)
  })

  it('makes another once somebody put its PDF in the bin', async () => {
    let first = await archive()
    assert.ok('fileId' in first)
    drive.trash(first.fileId)
    let second = await archive()
    assert.ok('fileId' in second && second.fileId !== first.fileId)
  })

  it('ends with one PDF and no Doc after any step whose reply was lost', async () => {
    for (let step of ['import', 'export', 'store', 'trash'] as const) {
      let consentId = `batch-${step}`
      drive.loseReplyOnStep(step)
      await archive({ consentId })
      drive.heal()
      assert.ok('fileId' in (await archive({ consentId })), step)
      let own = pdfs().filter(
        (file) => file.appProperties['publikaceAttempt'] === `conversation:${consentId}:m-1`,
      )
      assert.equal(own.length, 1, step)
      assert.deepEqual(docs(), [], step)
    }
  })

  it('says what failed, and stores nothing', async () => {
    let cases = [
      ['import', 'Drive did not make a Doc of the conversation.'],
      ['export', 'Drive did not export the conversation to PDF.'],
      ['store', 'Drive did not store the PDF.'],
    ] as const
    for (let [step, error] of cases) {
      drive.failStep(step)
      assert.deepEqual(await archive(), { error })
      drive.heal()
      assert.deepEqual([...pdfs(), ...docs()], [], step)
    }
  })

  it('makes nothing when Licence is missing, in the bin or not to be asked about', async () => {
    assert.deepEqual(await archive({ folderId: null }), { error: 'The Licence folder is missing.' })
    drive.goDown()
    assert.deepEqual(await archive(), { error: 'Drive did not say where Licence is.' })
    drive.heal()
    drive.trash(FOLDER)
    assert.deepEqual(await archive(), { error: 'The Licence folder is in the bin or deleted.' })
    assert.deepEqual(pdfs(), [])
  })

  it('does not take a listing Drive did not finish for an empty Licence', async () => {
    await archive()
    let fetch = drive.fetch
    drive.fetch = async (input, init) => {
      let response = await fetch(input, init)
      if (!String(input).includes('appProperties')) return response
      return Response.json({ files: [], incompleteSearch: true })
    }
    assert.deepEqual(await archive(), { error: 'Drive did not list Licence.' })
    assert.equal(pdfs().length, 1)
  })
})
