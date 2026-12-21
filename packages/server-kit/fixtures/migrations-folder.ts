import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Hands `run` a folder of migrations written from their SQL and deletes it afterwards.
 *
 * @param migrations By directory name, `20260101120000_links`, in the order of the names.
 */
export async function withMigrations<Result>(
  migrations: Record<string, { down?: string; up: string }>,
  run: (directory: string) => Promise<Result>,
): Promise<Result> {
  let directory = await mkdtemp(join(tmpdir(), 'server-kit-migrations-'))
  try {
    for (let [name, { down, up }] of Object.entries(migrations)) {
      await mkdir(join(directory, name))
      await writeFile(join(directory, name, 'up.sql'), up)
      if (down !== undefined) await writeFile(join(directory, name, 'down.sql'), down)
    }
    return await run(directory)
  } finally {
    await rm(directory, { force: true, recursive: true })
  }
}
