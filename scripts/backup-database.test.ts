import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { afterEach, describe, expect, it } from 'vitest'

/*
 * The backup run here instead of on the machine: `flyctl` runs the payload in this shell, the
 * `object-store` CLI copies into a folder, and `date` answers like the image's.
 */

const REPOSITORY = fileURLToPath(new URL('..', import.meta.url))
const ZADOSTI_MIGRATIONS = join(REPOSITORY, 'apps/zadosti/db/migrations')
const AT = '2026-12-21T10:00:00.000Z'

const directories: string[] = []

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { force: true, recursive: true })
  }
})

const executable = (path: string, body: string) => {
  writeFileSync(path, `#!/bin/sh\n${body}\n`)
  chmodSync(path, 0o755)
}

/**
 * Runs the script over `databases` with the keys in `stored` already in the bucket, and returns
 * what it uploaded by the app's name and which keys it removed.
 */
const backUp = (
  directory: string,
  databases: Record<string, string>,
  stored: string[] = [],
) => {
  const commands = join(directory, 'bin')
  const bucket = join(directory, 'bucket')
  const listing = join(directory, 'listing')
  const removals = join(directory, 'removals')
  mkdirSync(commands)
  mkdirSync(bucket)
  writeFileSync(listing, stored.map((key) => `1024 ${key}\n`).join(''))
  writeFileSync(removals, '')
  executable(
    join(commands, 'flyctl'),
    'while [ "$1" != "-C" ]; do shift; done; eval "$2"',
  )
  executable(
    join(commands, 'object-store'),
    `case "$1" in
  put) cp "$2" "${bucket}/$(basename "$3")" ;;
  ls) cat "${listing}" ;;
  rm) echo "$2" >> "${removals}" ;;
esac`,
  )
  executable(
    join(commands, 'date'),
    'case "$1" in -d) echo 20241221 ;; *) echo 2026-12-21-100000 ;; esac',
  )
  const run = spawnSync(
    'sh',
    [join(REPOSITORY, 'scripts/backup-database.sh')],
    {
      encoding: 'utf8',
      env: { ...databases, PATH: `${commands}:${process.env.PATH}` },
    },
  )
  return {
    output: run.stdout + run.stderr,
    removed: readFileSync(removals, 'utf8').split('\n').filter(Boolean),
    status: run.status,
    uploaded: (app: string) => {
      const name = readdirSync(bucket).find((file) => file.startsWith(app))
      return name === undefined
        ? null
        : gunzipSync(readFileSync(join(bucket, name)))
    },
  }
}

const temporaryDirectory = () => {
  const directory = mkdtempSync(join(tmpdir(), 'backup-database-'))
  directories.push(directory)
  return directory
}

/** Žádosti's database after the migrations up to `last`, with one account request waiting. */
const zadostiDatabase = (path: string, last = '9') => {
  const database = new DatabaseSync(path)
  database.exec('PRAGMA journal_mode = WAL')
  for (const name of readdirSync(ZADOSTI_MIGRATIONS).sort()) {
    if (/^\d/.test(name) && name < last) {
      database.exec(
        readFileSync(join(ZADOSTI_MIGRATIONS, name, 'up.sql'), 'utf8'),
      )
    }
  }
  database.exec(`INSERT INTO requests (id, kind, first_name, last_name, contact_email,
      account_role, created_at, verified_at)
    VALUES ('account', 'account', 'Petr', 'Malý', 'petr.maly@external.test', 'member', '${AT}',
      '${AT}')`)
  return database
}

describe('backup-database.sh', () => {
  it('leaves donation requests, enrolments and membership applications out of the backup and in the live file', () => {
    const directory = temporaryDirectory()
    const web = join(directory, 'web.db')
    new DatabaseSync(web).exec('CREATE TABLE articles (id TEXT)')
    const zadosti = join(directory, 'zadosti.sqlite')
    const database = zadostiDatabase(zadosti)
    database.exec(`
      INSERT INTO requests (id, kind, scope, first_name, last_name, contact_email, created_at,
          verified_at)
        VALUES ('donation', 'donation', '2025 1990-05-14', 'Jana', 'Novotná',
          'jana.novotna@external.test', '${AT}', '${AT}');
      INSERT INTO donation_details (id, request_id, year, donor_type, birth_date, street,
          postal_code, city)
        VALUES ('details', 'donation', 2025, 'person', '1990-05-14', 'Květná 12', '37001',
          'České Budějovice');
      INSERT INTO donation_accounts (id, request_id, account)
        VALUES ('bank', 'donation', '1234567899/0800');
      INSERT INTO requests (id, kind, first_name, last_name, contact_email, message, created_at,
          verified_at)
        VALUES ('enrolment', 'enrolment', 'Jan', 'Kovář', 'jan.kovar@external.test',
          'Korektury.', '${AT}', '${AT}');
      INSERT INTO enrolment_details (id, request_id, phone)
        VALUES ('phone', 'enrolment', '604 123 456');
      INSERT INTO requests (id, kind, first_name, last_name, contact_email, created_at,
          verified_at)
        VALUES ('membership', 'membership', 'Adam', 'Řezek', 'adam.rezek@external.test', '${AT}',
          '${AT}');
      INSERT INTO membership_details (id, request_id, birth_date, address, address_verified_at,
          application_code)
        VALUES ('application', 'membership', '2009-03-02', 'Lipová 3', '${AT}', 'VDM-ABCD-EF');
      INSERT INTO membership_scans (id, request_id, type, size)
        VALUES ('scan', 'membership', 'application/pdf', 1000);
      INSERT INTO request_outcomes (token_hash, contact_email, outcome, since, created_at,
          donation_year)
        VALUES ('hash', 'jana.novotna@external.test', 'sent', '${AT}', '${AT}', 2025);
      INSERT INTO limit_events (id, kind, key, at)
        VALUES ('limit', 'code', 'jana.novotna@external.test', '${AT}');
      INSERT INTO requests (id, kind, first_name, last_name, contact_email, account_role,
          created_at, verified_at)
        VALUES ('later', 'account', 'Eva', 'Bílá', 'eva.bila@external.test', 'member', '${AT}',
          '${AT}');
    `)

    const { output, status, uploaded } = backUp(directory, {
      DATABASE_URL: web,
      ZADOSTI_DATABASE_PATH: zadosti,
    })
    expect(status, output).toBe(0)

    const copy = uploaded('zadosti-backup')
    expect(copy).not.toBeNull()
    const restored = join(directory, 'restored.sqlite')
    writeFileSync(restored, copy ?? '')
    const read = new DatabaseSync(restored)
    // The rowids stay, though the rows between them went.
    expect(
      read.prepare('SELECT rowid, id FROM requests ORDER BY rowid').all(),
    ).toEqual([
      { id: 'account', rowid: 1 },
      { id: 'later', rowid: 5 },
    ])
    expect(read.prepare('SELECT id FROM donation_accounts').all()).toEqual([])
    expect(read.prepare('SELECT id FROM enrolment_details').all()).toEqual([])
    expect(read.prepare('SELECT id FROM membership_details').all()).toEqual([])
    expect(read.prepare('SELECT id FROM membership_scans').all()).toEqual([])
    read.close()
    for (const text of [
      'Novotn',
      'jana.novotna',
      '1990-05-14',
      'Květná',
      '1234567899',
      'Kovář',
      'jan.kovar',
      '604 123 456',
      'Řezek',
      'adam.rezek',
      '2009-03-02',
      'Lipová',
      'VDM-ABCD-EF',
    ]) {
      expect(copy?.includes(text), text).toBe(false)
    }

    expect(
      database.prepare('SELECT id FROM requests ORDER BY id').all(),
    ).toEqual([
      { id: 'account' },
      { id: 'donation' },
      { id: 'enrolment' },
      { id: 'later' },
      { id: 'membership' },
    ])
    database.close()
  })

  it('backs up Žádosti before its donations migration too', () => {
    const directory = temporaryDirectory()
    const web = join(directory, 'web.db')
    new DatabaseSync(web).exec('CREATE TABLE articles (id TEXT)')
    const zadosti = join(directory, 'zadosti.sqlite')
    zadostiDatabase(zadosti, '20261223').close()

    const { output, status, uploaded } = backUp(directory, {
      DATABASE_URL: web,
      ZADOSTI_DATABASE_PATH: zadosti,
    })
    expect(status, output).toBe(0)
    expect(uploaded('zadosti-backup')?.includes('petr.maly')).toBe(true)
    expect(uploaded('backup')).not.toBeNull()
  })

  it('backs up Úkoly beside the web', () => {
    const directory = temporaryDirectory()
    const web = join(directory, 'web.db')
    new DatabaseSync(web).exec('CREATE TABLE articles (id TEXT)')
    const ukoly = join(directory, 'ukoly.sqlite')
    const database = new DatabaseSync(ukoly)
    database.exec(`PRAGMA journal_mode = WAL;
      CREATE TABLE tasks (title TEXT);
      INSERT INTO tasks (title) VALUES ('Sehnat tiskárnu');`)

    const { output, status, uploaded } = backUp(directory, {
      DATABASE_URL: web,
      UKOLY_DATABASE_PATH: ukoly,
    })
    database.close()

    expect(status, output).toBe(0)
    expect(uploaded('ukoly-backup')?.includes('Sehnat tiskárnu')).toBe(true)
    expect(uploaded('backup')).not.toBeNull()
  })

  it('backs up the web while Úkoly has never started and has no file', () => {
    const directory = temporaryDirectory()
    const web = join(directory, 'web.db')
    new DatabaseSync(web).exec('CREATE TABLE articles (id TEXT)')

    const { output, status, uploaded } = backUp(directory, {
      DATABASE_URL: web,
      UKOLY_DATABASE_PATH: join(directory, 'ukoly.sqlite'),
    })

    expect(status, output).toBe(0)
    expect(output).toContain('(UKOLY never started); UKOLY skipped.')
    expect(uploaded('ukoly-backup')).toBeNull()
    expect(uploaded('backup')).not.toBeNull()
  })

  it.each([
    'backup',
    'publikace-backup',
    'zadosti-backup',
    'ucty-backup',
    'schuzky-backup',
    'portal-backup',
    'ukoly-backup',
  ])('removes a %s older than two years and keeps a newer one', (name) => {
    const directory = temporaryDirectory()
    const web = join(directory, 'web.db')
    new DatabaseSync(web).exec('CREATE TABLE articles (id TEXT)')
    const old = `db/${name}-2024-12-20-030000.db.gz`
    const recent = `db/${name}-2024-12-22-030000-pre-migration.db.gz`

    const { output, removed, status } = backUp(
      directory,
      { DATABASE_URL: web },
      [old, recent],
    )

    expect(status, output).toBe(0)
    expect(removed).toEqual([old])
  })
})
