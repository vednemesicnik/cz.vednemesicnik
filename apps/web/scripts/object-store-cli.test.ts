// @vitest-environment node
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

/*
 * The CLI as the machine runs it, in a process of its own, against a bucket of one object on this
 * computer.
 */

const CLI = fileURLToPath(new URL('./object-store-cli.ts', import.meta.url))
const KEY = 'db/backup-2026-12-21-100000.db.gz'

let bucket: Server
let directory: string

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'object-store-cli-'))
  bucket = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost')
    if (request.method === 'GET' && pathname === `/bucket/${KEY}`) {
      response.end('the copy')
      return
    }
    response.writeHead(404, { 'Content-Type': 'application/xml' })
    response.end('<Error><Code>NoSuchKey</Code></Error>')
  })
  await new Promise<void>((resolve) => {
    bucket.listen(0, '127.0.0.1', resolve)
  })
})

afterEach(async () => {
  await new Promise((resolve) => bucket.close(resolve))
  await rm(directory, { force: true, recursive: true })
})

const run = async (...commandArguments: string[]) => {
  const { port } = bucket.address() as AddressInfo
  const command = spawn(process.execPath, [CLI, ...commandArguments], {
    env: {
      ...process.env,
      AWS_ACCESS_KEY_ID: 'fake-key',
      AWS_ENDPOINT_URL_S3: `http://127.0.0.1:${port}`,
      AWS_REGION: 'auto',
      AWS_SECRET_ACCESS_KEY: 'fake-secret',
      BUCKET_NAME: 'bucket',
    },
  })
  let output = ''
  command.stdout.on('data', (chunk) => {
    output += chunk
  })
  command.stderr.on('data', (chunk) => {
    output += chunk
  })
  const status = await new Promise((resolve) => command.on('close', resolve))
  return { output, status }
}

describe('object-store get', () => {
  it('downloads an object to a file only its owner can read', async () => {
    const file = join(directory, 'copy.db.gz')

    const { output, status } = await run('get', KEY, file)

    expect(status, output).toBe(0)
    expect(await readFile(file, 'utf8')).toBe('the copy')
    expect((await stat(file)).mode & 0o777).toBe(0o600)
  })

  it('leaves a file that is there alone', async () => {
    const file = join(directory, 'live.sqlite')
    await writeFile(file, 'live')

    const { output, status } = await run('get', KEY, file)

    expect(status).toBe(1)
    expect(output).toContain('EEXIST')
    expect(await readFile(file, 'utf8')).toBe('live')
  })

  it('writes no file for a key the bucket does not hold', async () => {
    const file = join(directory, 'copy.db.gz')

    const { output, status } = await run('get', 'db/other.db.gz', file)

    expect(status).toBe(1)
    expect(output).toContain('not found: db/other.db.gz')
    await expect(stat(file)).rejects.toThrow('ENOENT')
  })
})
