import { mkdtemp, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createScanFiles, ScansFullError } from './scan-files.server.ts'

const BYTES = new Uint8Array([1, 2, 3, 4])

describe('the files of signed declarations', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'scan-files-'))
  })

  afterEach(() => rm(directory, { force: true, recursive: true }))

  function files(cap?: number) {
    return createScanFiles(join(directory, 'zadosti.sqlite'), cap)
  }

  let folder = () => join(directory, 'zadosti-scans')

  it('keeps a file beside the database for the process alone, and removes it', async () => {
    let id = newRowId()
    await files().write(id, BYTES)

    assert.deepEqual(await files().read(id), BYTES)
    assert.equal((await stat(join(folder(), id))).mode & 0o777, 0o600)
    assert.equal((await stat(folder())).mode & 0o777, 0o700)

    await files().remove(id)
    assert.equal(await files().read(id), null)
    await files().remove(id)
  })

  it('refuses a name that is no row’s id', async () => {
    await assert.rejects(files().read('../zadosti.sqlite'))
    await assert.rejects(files().write('../zadosti.sqlite', BYTES))
    await assert.rejects(files().remove('../zadosti.sqlite'))
  })

  it('writes nothing over the cap', async () => {
    let capped = files(6)
    await capped.write(newRowId(), BYTES)
    let error = await capped.write(newRowId(), BYTES).catch((thrown: unknown) => thrown)

    assert.ok(error instanceof ScansFullError)
    assert.equal((await readdir(folder())).length, 1)

    let empty = files(6)
    await files().remove((await readdir(folder()))[0]!)
    let both = await Promise.allSettled([
      empty.write(newRowId(), BYTES),
      empty.write(newRowId(), BYTES),
    ])
    assert.deepEqual(both.map(({ status }) => status).sort(), ['fulfilled', 'rejected'])
  })

  it('sweeps the files no row knows once they are an hour old', async () => {
    let known = newRowId()
    let orphan = newRowId()
    let fresh = newRowId()
    for (let id of [known, orphan, fresh]) await files().write(id, BYTES)
    let unfinished = `${newRowId()}.part`
    await writeFile(join(folder(), unfinished), BYTES)
    let at = Temporal.Now.instant()
    let old = new Date(at.subtract({ hours: 2 }).epochMilliseconds)
    for (let name of [known, orphan, unfinished]) await utimes(join(folder(), name), old, old)

    assert.equal(await files().sweep(new Set([known]), at), 2)
    assert.deepEqual((await readdir(folder())).sort(), [known, fresh].sort())
  })
})
