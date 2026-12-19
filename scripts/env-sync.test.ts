import { execFileSync, spawnSync } from 'node:child_process'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

import {
  assignedNames,
  changedNames,
  EXTRA_NOTE,
  isInFolder,
  labelOf,
  repeatedNames,
  splitEnv,
  syncEnv,
  unclearNames,
} from './env-sync.ts'

const EXAMPLE = [
  '# The app origin, as the browser sees it.',
  'APP_ORIGIN=http://localhost:44400',
  '',
  '# The OAuth client.',
  'GOOGLE_CLIENT_ID=',
  'GOOGLE_CLIENT_SECRET=',
  '',
].join('\n')

const NAMES = new Set(['A', 'B', 'C', 'KEY'])

describe('splitEnv', () => {
  it('keeps a multiline quoted value in one part', () => {
    const text = [
      'KEY="-----BEGIN KEY-----',
      'abc',
      '-----END KEY-----"',
      'NEXT=1',
      '',
    ].join('\n')
    expect(splitEnv(text)).toEqual([
      {
        hasUnclearEnd: false,
        kind: 'variable',
        line: 1,
        name: 'KEY',
        raw: 'KEY="-----BEGIN KEY-----\nabc\n-----END KEY-----"',
      },
      {
        hasUnclearEnd: false,
        kind: 'variable',
        line: 4,
        name: 'NEXT',
        raw: 'NEXT=1',
      },
    ])
  })

  it('does not close a double-quoted value on an escaped quote', () => {
    const text = 'A="one \\" two\nthree"\nB=2\n'
    expect(splitEnv(text).map((part) => part.raw)).toEqual([
      'A="one \\" two\nthree"',
      'B=2',
    ])
  })

  it('takes a commented-out assignment and an export for what they are', () => {
    expect(splitEnv('# OLD=1\nexport NEW=2\n')).toEqual([
      { kind: 'commented', line: 1, name: 'OLD', raw: '# OLD=1' },
      {
        hasUnclearEnd: false,
        kind: 'variable',
        line: 2,
        name: 'NEW',
        raw: 'export NEW=2',
      },
    ])
  })

  it('reads a name as Node does, whatever stands before = without a space or a tab', () => {
    expect(
      splitEnv('MY-KEY=fake\nmy.key=fake\nexport\tA=fake\n').map((part) =>
        part.kind === 'text' ? part.raw : part.name,
      ),
    ).toEqual(['MY-KEY', 'my.key', 'export\tA'])
  })

  it('keeps the # lines a commented-out quoted value goes on over', () => {
    const text = '# K="-----BEGIN-----\n# body\n# -----END-----"\n# remark\n'
    expect(splitEnv(text).map((part) => part.raw)).toEqual([
      '# K="-----BEGIN-----\n# body\n# -----END-----"',
      '# remark',
    ])
  })
})

describe('labelOf', () => {
  it('prints a name the example has and the line of any other', () => {
    expect(labelOf('KEY', 3, NAMES)).toBe('KEY')
    expect(labelOf('FAKEBASE32SECRETAB2C', 7, NAMES)).toBe('line 7')
  })
})

describe('unclearNames', () => {
  it('names a value Node ends at an escaped quote and dotenv on a later line', () => {
    expect(
      unclearNames(splitEnv('A="one \\" two\nthree"\nB=2\n'), NAMES),
    ).toEqual(['A'])
  })

  it('names a value of spaces alone, which Node reads as the next line', () => {
    expect(unclearNames(splitEnv('A= \nB=fake-b\nC=\n'), NAMES)).toEqual(['A'])
  })

  it('names a single-quoted value dotenv ends after an escaped quote', () => {
    expect(
      unclearNames(splitEnv("A='one \\' two\nthree'\nB=2\n"), NAMES),
    ).toEqual(['A'])
  })

  it('names a value with two backslashes before a quote, which dotenv may read on', () => {
    expect(unclearNames(splitEnv('B="\\\\"\nz"\n'), NAMES)).toEqual(['B'])
  })

  it('names a value whose quote never closes', () => {
    expect(unclearNames(splitEnv('B="x"\nKEY="abc\n'), NAMES)).toEqual(['KEY'])
  })

  it('leaves a value both close alike, a trailing backslash included', () => {
    const text = 'A="C:\\dir\\"\nB=fake-b\nC="x"\nD="one \\" two"\n'
    expect(unclearNames(splitEnv(text), NAMES)).toEqual([])
  })

  it('names by its line an assignment the example does not have', () => {
    expect(unclearNames(splitEnv('X=1\nFAKE= \n'), NAMES)).toEqual(['line 2'])
  })
})

describe('repeatedNames', () => {
  it('names each repeated variable once, by its line when the example lacks it', () => {
    const text =
      'A=1\nB=2\nA=3\nA=4\nFAKEBASE32SECRETAB2C===\nFAKEBASE32SECRETAB2C===\n'
    expect(repeatedNames(splitEnv(text), NAMES)).toEqual(['A', 'line 6'])
  })
})

describe('isInFolder', () => {
  it('takes every path in the root and only its own in a folder', () => {
    expect(isInFolder('apps/web/.env.example', '')).toBe(true)
    expect(isInFolder('apps/web/.env.example', 'apps')).toBe(true)
    expect(isInFolder('apps/website/.env.example', 'apps/web')).toBe(false)
  })
})

describe('changedNames', () => {
  it('finds nothing when every value reads as before and a new one as the example', () => {
    const env = 'GOOGLE_CLIENT_SECRET="a\nb"\nOLD=1\nAPP_ORIGIN=x\n'
    expect(changedNames(EXAMPLE, env, syncEnv(EXAMPLE, env).text)).toEqual([])
  })

  it('names what the example has and counts the rest', () => {
    expect(
      changedNames('A=\nB=\n', 'B=fake-b\nA= \n', 'A= \nB=fake-b\nZmFrZQ=x\n'),
    ).toEqual(['A', 'B', '1 more'])
  })
})

describe('syncEnv', () => {
  it('takes the comments and order from the example and every value from .env', () => {
    const env = [
      'GOOGLE_CLIENT_SECRET="se=cret # not a comment"',
      'APP_ORIGIN=http://127.0.0.1:44400',
      'GOOGLE_CLIENT_ID=client.apps.example.test',
      '',
    ].join('\n')
    expect(syncEnv(EXAMPLE, env)).toEqual({
      added: [],
      extra: [],
      text: [
        '# The app origin, as the browser sees it.',
        'APP_ORIGIN=http://127.0.0.1:44400',
        '',
        '# The OAuth client.',
        'GOOGLE_CLIENT_ID=client.apps.example.test',
        'GOOGLE_CLIENT_SECRET="se=cret # not a comment"',
        '',
      ].join('\n'),
    })
  })

  it('adds a variable .env lacks with the example value', () => {
    const result = syncEnv(EXAMPLE, 'GOOGLE_CLIENT_ID=client\n')
    expect(result.added).toEqual(['APP_ORIGIN', 'GOOGLE_CLIENT_SECRET'])
    expect(result.text).toContain('APP_ORIGIN=http://localhost:44400\n')
    expect(result.text).toContain('GOOGLE_CLIENT_SECRET=\n')
  })

  it('keeps a variable the example does not name at the end, by its line', () => {
    const result = syncEnv(
      EXAMPLE,
      'OLD_SECRET=keep-me\nGOOGLE_CLIENT_ID=client\n',
    )
    expect(result.extra).toEqual(['line 1'])
    expect(
      result.text.endsWith(`\n\n${EXTRA_NOTE}\nOLD_SECRET=keep-me\n`),
    ).toBe(true)
  })

  it('keeps a multiline value whole', () => {
    const value = 'GOOGLE_CLIENT_SECRET="line one\nline two"'
    expect(syncEnv(EXAMPLE, `${value}\n`).text).toContain(`${value}\n`)
  })

  it('creates the file from the example when .env does not exist', () => {
    expect(syncEnv(EXAMPLE, null)).toEqual({
      added: [],
      extra: [],
      text: EXAMPLE,
    })
  })

  it('keeps a commented-out assignment the example lacks, not one it has', () => {
    const example = '# APP_ORIGIN=http://localhost:44400\nAPP_ORIGIN=\n'
    const env = [
      '# APP_ORIGIN=http://localhost:44400',
      '# APP_ORIGIN=https://staging.vednemesicnik.test',
      'APP_ORIGIN=http://127.0.0.1:44400',
      '',
    ].join('\n')
    const result = syncEnv(example, env)
    expect(result.extra).toEqual(['# APP_ORIGIN'])
    expect(result.text).toBe(
      [
        '# APP_ORIGIN=http://localhost:44400',
        'APP_ORIGIN=http://127.0.0.1:44400',
        '',
        EXTRA_NOTE,
        '# APP_ORIGIN=https://staging.vednemesicnik.test',
        '',
      ].join('\n'),
    )
    expect(syncEnv(example, result.text).text).toBe(result.text)
  })

  it('keeps a comment of its own and a line it cannot read, by their lines', () => {
    const result = syncEnv(
      EXAMPLE,
      'APP_ORIGIN=x\nKEY: fake\n# old B from staging: fake-staging-secret\n',
    )
    expect(result.extra).toEqual(['line 2', 'line 3'])
    expect(
      result.text.endsWith(
        `${EXTRA_NOTE}\nKEY: fake\n# old B from staging: fake-staging-secret\n`,
      ),
    ).toBe(true)
    expect(syncEnv(EXAMPLE, result.text).text).toBe(result.text)
  })

  it('lets a comment the example has or had give way, and never keeps the note twice', () => {
    const env = [
      '# The OAuth client.',
      '# An older wording of the example.',
      'OLD=1',
      '',
      EXTRA_NOTE,
      '',
    ].join('\n')
    const result = syncEnv(
      EXAMPLE,
      env,
      new Set(['# An older wording of the example.']),
    )
    expect(result.extra).toEqual(['line 3'])
    expect(result.text.split(EXTRA_NOTE)).toHaveLength(2)
  })

  it('never prints a key kept on a line of its own, commented or not', () => {
    const key = 'ZmFrZS1rZXktZm9yLXJldmlldy0wMTIzNDU2Nzg5YWI='
    const result = syncEnv('TOKEN_KEY=\n', `TOKEN_KEY=fake\n# ${key}\n${key}\n`)
    expect(result.extra).toEqual(['line 2', 'line 3'])
  })

  it('keeps a commented-out multiline value whole across a blank line', () => {
    const block = '# NOTE="first fake line\n\n# third fake line"'
    const result = syncEnv(EXAMPLE, `${block}\n`)
    expect(result.extra).toEqual(['line 1'])
    expect(result.text.endsWith(`${EXTRA_NOTE}\n${block}\n`)).toBe(true)
  })

  it('reads the values of a file saved with CRLF', () => {
    const result = syncEnv(EXAMPLE, 'APP_ORIGIN=http://127.0.0.1:44400\r\n')
    expect(result.added).toEqual(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'])
    expect(result.text).toContain('APP_ORIGIN=http://127.0.0.1:44400\r\n')
  })

  it('changes nothing on a second run', () => {
    const first = syncEnv(EXAMPLE, 'OLD=1\nAPP_ORIGIN=x\n').text
    expect(syncEnv(EXAMPLE, first).text).toBe(first)
  })

  it('takes the names from the example', () => {
    expect([...assignedNames(splitEnv(EXAMPLE))]).toEqual([
      'APP_ORIGIN',
      'GOOGLE_CLIENT_ID',
      'GOOGLE_CLIENT_SECRET',
    ])
  })
})

describe('the command', () => {
  const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'env-sync.ts')
  const SECRET = 'fake-secret-value'
  // A Git hook runs with GIT_DIR and others set to the repository being pushed; the throwaway
  // repositories must not inherit them.
  const ENVIRONMENT = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
  )
  let roots: string[] = []

  afterEach(() => {
    for (const root of roots) rmSync(root, { force: true, recursive: true })
    roots = []
  })

  function commit(root: string, message: string) {
    execFileSync('git', ['add', '-A'], { cwd: root, env: ENVIRONMENT })
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@vednemesicnik.test',
        'commit',
        '-qm',
        message,
      ],
      { cwd: root, env: ENVIRONMENT },
    )
  }

  // A repository of its own with a copy of the script, since the script works on the one it is in.
  function repository(example: string) {
    const root = mkdtempSync(join(tmpdir(), 'env-sync-'))
    roots.push(root)
    execFileSync('git', ['init', '-q'], { cwd: root, env: ENVIRONMENT })
    mkdirSync(join(root, 'scripts'))
    mkdirSync(join(root, 'app'))
    copyFileSync(SCRIPT, join(root, 'scripts', 'env-sync.ts'))
    writeFileSync(join(root, 'app', '.env.example'), example)
    commit(root, 'example')
    return root
  }

  function run(root: string, ...parameters: string[]) {
    const result = spawnSync(
      process.execPath,
      [join(root, 'scripts', 'env-sync.ts'), ...parameters],
      {
        cwd: tmpdir(),
        encoding: 'utf8',
        env: { ...ENVIRONMENT, INIT_CWD: root },
      },
    )
    return {
      output: `${result.stdout}${result.stderr}`,
      status: result.status,
    }
  }

  function modeOf(path: string) {
    return statSync(path).mode & 0o777
  }

  it('creates a missing .env with mode 0600 from another folder than the repository', () => {
    const root = repository('A=\n')
    expect(run(root)).toEqual({ output: 'app/.env: created\n', status: 0 })
    expect(readFileSync(join(root, 'app', '.env'), 'utf8')).toBe('A=\n')
    expect(modeOf(join(root, 'app', '.env'))).toBe(0o600)
  })

  it('writes nothing with --check and exits with 1', () => {
    const root = repository('A=\nB=\n')
    writeFileSync(join(root, 'app', '.env'), `A=${SECRET}\n`)
    const result = run(root, '--check')
    expect(result.status).toBe(1)
    expect(result.output).toContain('app/.env: would change')
    expect(readdirSync(join(root, 'app')).sort()).toEqual([
      '.env',
      '.env.example',
    ])
  })

  it('keeps the mode, backs the old file up and is up to date on a second run', () => {
    const root = repository('A=\nB=\n')
    const env = join(root, 'app', '.env')
    writeFileSync(env, `A=${SECRET}\n`)
    chmodSync(env, 0o640)
    expect(run(root).status).toBe(0)
    expect(modeOf(env)).toBe(0o640)
    expect(readFileSync(`${env}.backup`, 'utf8')).toBe(`A=${SECRET}\n`)
    expect(modeOf(`${env}.backup`)).toBe(0o640)
    expect(run(root)).toEqual({ output: 'app/.env: up to date\n', status: 0 })
    expect(readdirSync(join(root, 'app')).sort()).toEqual([
      '.env',
      '.env.backup',
      '.env.example',
    ])
  })

  it('writes a read-only .env again, over a read-only backup', () => {
    const root = repository('A=\n')
    const env = join(root, 'app', '.env')
    writeFileSync(env, `OLD=${SECRET}\n`)
    chmodSync(env, 0o400)
    expect(run(root).status).toBe(0)
    writeFileSync(join(root, 'app', '.env.example'), 'A=\nB=\n')
    commit(root, 'B')
    expect(run(root).status).toBe(0)
    expect(readFileSync(env, 'utf8')).toContain('B=\n')
    expect(modeOf(env)).toBe(0o400)
  })

  it('leaves alone a .env that is a symbolic link, or one beside a backup that is', () => {
    const root = repository('A=\nB=\n')
    const elsewhere = join(root, 'elsewhere')
    writeFileSync(elsewhere, `A=${SECRET}\n`)
    symlinkSync(elsewhere, join(root, 'app', '.env'))
    expect(run(root)).toEqual({
      output: 'app/.env: left alone, it is a symbolic link\n',
      status: 1,
    })

    rmSync(join(root, 'app', '.env'))
    writeFileSync(join(root, 'app', '.env'), `A=${SECRET}\n`)
    symlinkSync(elsewhere, join(root, 'app', '.env.backup'))
    expect(run(root)).toEqual({
      output:
        'app/.env: left alone, .env.backup beside it is not a plain file\n',
      status: 1,
    })
    expect(readFileSync(elsewhere, 'utf8')).toBe(`A=${SECRET}\n`)
  })

  it('leaves alone a .env that is not UTF-8 and an example that repeats a name', () => {
    const root = repository('A=\n')
    writeFileSync(
      join(root, 'app', '.env'),
      Buffer.from([0x41, 0x3d, 0xec, 0x9a, 0x0a]),
    )
    expect(run(root).output).toBe('app/.env: left alone, it is not UTF-8\n')

    writeFileSync(join(root, 'app', '.env.example'), 'A=\nA=\n')
    expect(run(root).output).toBe(
      'app/.env: left alone, in its example it assigns A more than once\n',
    )
  })

  it('lets an older wording of the example give way and keeps a comment of its own', () => {
    const root = repository('# Old wording.\nA=\n')
    writeFileSync(join(root, 'app', '.env.example'), '# New wording.\nA=\n')
    commit(root, 'wording')
    const env = join(root, 'app', '.env')
    writeFileSync(env, '# Old wording.\n# my own: fake-note\nA=1\n')
    expect(run(root).status).toBe(0)
    expect(readFileSync(env, 'utf8')).toBe(
      `# New wording.\nA=1\n\n${EXTRA_NOTE}\n# my own: fake-note\n`,
    )
  })

  it('never prints a value', () => {
    const root = repository('A=\n')
    writeFileSync(
      join(root, 'app', '.env'),
      `A=${SECRET}\nFAKEBASE32SECRETAB2C===\n# ZmFrZQ==\n${SECRET}\n`,
    )
    const result = run(root)
    expect(result.status).toBe(0)
    expect(result.output).not.toContain(SECRET)
    expect(result.output).not.toContain('FAKEBASE32')
    expect(result.output).not.toContain('ZmFrZQ')
  })

  it('refuses an unknown option and a folder without an example', () => {
    const root = repository('A=\n')
    expect(run(root, '--chek')).toEqual({
      output: 'Unknown option --chek; only --check is known.\n',
      status: 1,
    })
    expect(run(root, 'nowhere').output).toBe(
      'nowhere: no tracked .env.example there\n',
    )
    expect(existsSync(join(root, 'app', '.env'))).toBe(false)
  })
})
