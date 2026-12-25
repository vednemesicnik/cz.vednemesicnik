import { mkdtempSync, rmSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, join } from 'node:path'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

/**
 * The most the files may take together. They share the volume with every app's database, and a full
 * volume would stop them all.
 */
export const SCANS_CAP = 200 * 1024 * 1024

/** A file no row knows is left alone this long: its application may just be written. */
const ORPHAN_AGE = Temporal.Duration.from({ hours: 1 })

/** The folder is full: nothing was written. */
export class ScansFullError extends Error {
  constructor() {
    super('The folder of signed declarations is full')
    this.name = 'ScansFullError'
  }
}

export type ScanFiles = {
  /** Deletes the folder when the app made it only for itself, beside a database in memory. */
  close(): void
  /** The file's bytes, or `null` when there is none under the id. */
  read(id: string): Promise<Uint8Array<ArrayBuffer> | null>
  remove(id: string): Promise<void>
  /** Deletes the files whose id is not in `known` and that are older than an hour, and says how many. */
  sweep(known: ReadonlySet<string>, at: Temporal.Instant): Promise<number>
  /** Writes a file whole or not at all; throws `ScansFullError` over the cap. */
  write(id: string, bytes: Uint8Array): Promise<void>
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}

/**
 * The signed declarations, one file for each under its row's id (`membership_scans`), in a folder
 * beside the database and not in it: the file is written anew every hour
 * (`eraseDeletedRows`), which with them in it would hold every app up.
 *
 * Nothing names whose a file is. It is read only for a page that checked who asks.
 *
 * @param databaseFile The app's SQLite file; the folder of one in memory is a temporary one.
 */
export function createScanFiles(databaseFile: string, cap: number = SCANS_CAP): ScanFiles {
  let isTemporary = databaseFile === ':memory:'
  let directory = isTemporary
    ? mkdtempSync(join(tmpdir(), 'zadosti-scans-'))
    : join(dirname(databaseFile), `${basename(databaseFile, extname(databaseFile))}-scans`)

  function pathOf(id: string): string {
    if (!isRowId(id)) throw new Error('A signed declaration is named by its row’s id')
    return join(directory, id)
  }

  async function names(): Promise<string[]> {
    try {
      return await readdir(directory)
    } catch (error) {
      if (isMissing(error)) return []
      throw error
    }
  }

  async function sizeOf(name: string): Promise<number> {
    try {
      return (await stat(join(directory, name))).size
    } catch {
      return 0
    }
  }

  return {
    close() {
      if (isTemporary) rmSync(directory, { force: true, recursive: true })
    },

    async read(id) {
      try {
        return new Uint8Array(await readFile(pathOf(id)))
      } catch (error) {
        if (isMissing(error)) return null
        throw error
      }
    },

    async remove(id) {
      await rm(pathOf(id), { force: true })
    },

    async sweep(known, at) {
      let before = at.subtract(ORPHAN_AGE).epochMilliseconds
      let removed = 0
      for (let name of await names()) {
        if (known.has(name)) continue
        let path = join(directory, name)
        if ((await stat(path)).mtimeMs >= before) continue
        await rm(path, { force: true })
        removed += 1
      }
      return removed
    },

    async write(id, bytes) {
      let path = pathOf(id)
      let sizes = await Promise.all((await names()).map(sizeOf))
      let taken = sizes.reduce((sum, size) => sum + size, 0)
      if (taken + bytes.byteLength > cap) throw new ScansFullError()
      /* Under another name until it is whole; one cut short is a file no row knows. */
      let unfinished = `${path}.part`
      await mkdir(directory, { mode: 0o700, recursive: true })
      try {
        await writeFile(unfinished, bytes, { mode: 0o600 })
        await rename(unfinished, path)
      } catch (error) {
        await rm(unfinished, { force: true })
        throw error
      }
    },
  }
}
