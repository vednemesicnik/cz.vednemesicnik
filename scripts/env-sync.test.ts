import { describe, expect, it } from 'vitest'

import {
  changedNames,
  EXTRA_NOTE,
  isInFolder,
  parseEnv,
  printable,
  repeatedNames,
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

describe('parseEnv', () => {
  it('keeps a multiline quoted value in one part', () => {
    const text = [
      'KEY="-----BEGIN KEY-----',
      'abc',
      '-----END KEY-----"',
      'NEXT=1',
      '',
    ].join('\n')
    expect(parseEnv(text)).toEqual([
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
    expect(parseEnv(text).map((part) => part.raw)).toEqual([
      'A="one \\" two\nthree"',
      'B=2',
    ])
  })

  it('takes a commented-out assignment and an export for what they are', () => {
    expect(parseEnv('# OLD=1\nexport NEW=2\n')).toEqual([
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

  it('reads a name Node reads, whatever stands before = without a space', () => {
    expect(
      parseEnv('MY-KEY=fake\nmy.key=fake\n').map((part) => part.kind),
    ).toEqual(['variable', 'variable'])
  })

  it('keeps the # lines a commented-out quoted value goes on over', () => {
    const text = '# K="-----BEGIN-----\n# body\n# -----END-----"\n# remark\n'
    expect(parseEnv(text).map((part) => part.raw)).toEqual([
      '# K="-----BEGIN-----\n# body\n# -----END-----"',
      '# remark',
    ])
  })
})

describe('unclearNames', () => {
  it('names a value Node ends at an escaped quote and dotenv on a later line', () => {
    expect(unclearNames(parseEnv('A="one \\" two\nthree"\nB=2\n'))).toEqual([
      'A',
    ])
  })

  it('names a value of spaces alone, which Node reads as the next line', () => {
    expect(unclearNames(parseEnv('A= \nB=fake-b\nC=\n'))).toEqual(['A'])
  })

  it('names a single-quoted value dotenv ends after an escaped quote', () => {
    expect(unclearNames(parseEnv("A='one \\' two\nthree'\nB=2\n"))).toEqual([
      'A',
    ])
  })

  it('names a value whose quote never closes', () => {
    expect(unclearNames(parseEnv('B="x"\nKEY="abc\n'))).toEqual(['KEY'])
  })

  it('leaves a value both close alike, a trailing backslash included', () => {
    const text = 'A="C:\\dir\\"\nB=fake-b\nC="x"\nD="one \\" two"\n'
    expect(unclearNames(parseEnv(text))).toEqual([])
  })
})

describe('isInFolder', () => {
  it('takes every path in the root and only its own in a folder', () => {
    expect(isInFolder('apps/web/.env.example', '')).toBe(true)
    expect(isInFolder('apps/web/.env.example', 'apps')).toBe(true)
    expect(isInFolder('apps/website/.env.example', 'apps/web')).toBe(false)
  })
})

describe('printable', () => {
  it('prints a name as the repository writes them and the line of anything else', () => {
    expect(printable('SESSION_SECRET', 3)).toBe('SESSION_SECRET')
    expect(printable('ZmFrZS1rZXktZm9yLXJldmlldy0wMTIzNDU2Nzg5YWI', 7)).toBe(
      'line 7',
    )
    expect(printable('my.key', 2)).toBe('line 2')
  })

  it('never prints a base64 key kept on a line of its own, commented or not', () => {
    const key = 'ZmFrZS1rZXktZm9yLXJldmlldy0wMTIzNDU2Nzg5YWI='
    const result = syncEnv('TOKEN_KEY=\n', `TOKEN_KEY=fake\n# ${key}\n${key}\n`)
    expect(result.extra).toEqual(['line 2', 'line 3'])
  })
})

describe('repeatedNames', () => {
  it('names each repeated variable once', () => {
    expect(repeatedNames(parseEnv('A=1\nB=2\nA=3\nA=4\n'))).toEqual(['A'])
  })
})

describe('changedNames', () => {
  it('finds nothing when every value reads as before and a new one as the example', () => {
    const env = 'GOOGLE_CLIENT_SECRET="a\nb"\nOLD=1\nAPP_ORIGIN=x\n'
    expect(changedNames(EXAMPLE, env, syncEnv(EXAMPLE, env).text)).toEqual([])
  })

  it('names a value Node would read differently, and counts a name that may be a value', () => {
    expect(
      changedNames('A=\nB=\n', 'B=fake-b\nA= \n', 'A= \nB=fake-b\nZmFrZQ=x\n'),
    ).toEqual(['A', 'B', '1 more'])
  })
})

describe('syncEnv', () => {
  it('takes the comments and order from the example and every value from .env', () => {
    const env = [
      'GOOGLE_CLIENT_SECRET="se=cret # not a comment"',
      '# an old comment',
      'APP_ORIGIN=http://127.0.0.1:44400',
      'GOOGLE_CLIENT_ID=client.apps.example.test',
      '',
    ].join('\n')
    expect(syncEnv(EXAMPLE, env)).toEqual({
      added: [],
      dropped: [2],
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

  it('keeps a variable the example does not name at the end, under the note', () => {
    const result = syncEnv(
      EXAMPLE,
      'OLD_SECRET=keep-me\nGOOGLE_CLIENT_ID=client\n',
    )
    expect(result.extra).toEqual(['OLD_SECRET'])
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
      dropped: [],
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
      '# a remark of my own',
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

  it('keeps a line it cannot read and names it by its number', () => {
    const result = syncEnv(
      EXAMPLE,
      'APP_ORIGIN=x\nKEY: fake\nfake-token-on-its-own\n# my remark\n',
    )
    expect(result.extra).toEqual(['line 2', 'line 3'])
    expect(
      result.text.endsWith(`${EXTRA_NOTE}\nKEY: fake\nfake-token-on-its-own\n`),
    ).toBe(true)
    expect(syncEnv(EXAMPLE, result.text).text).toBe(result.text)
  })

  it('keeps a commented-out value under any name and any number of #', () => {
    const result = syncEnv(
      EXAMPLE,
      '# MY-KEY=fake\n## OLD=fake\n# my.key=fake\n',
    )
    expect(result.extra).toEqual(['line 1', '# OLD', 'line 3'])
  })

  it('keeps a commented-out multiline value whole across a blank line', () => {
    const block = '# NOTE="first fake line\n\n# third fake line"'
    const result = syncEnv(EXAMPLE, `${block}\n`)
    expect(result.extra).toEqual(['# NOTE'])
    expect(result.text.endsWith(`${EXTRA_NOTE}\n${block}\n`)).toBe(true)
  })

  it('names the lines of the comments it drops, not the example ones or its note', () => {
    const env = [
      '# The OAuth client.',
      '# old B from staging: fake-staging-secret',
      'OLD=1',
      '',
      EXTRA_NOTE,
      '',
    ].join('\n')
    expect(syncEnv(EXAMPLE, env).dropped).toEqual([2])
  })

  it('keeps a commented-out multiline value whole', () => {
    const block = '# K="-----BEGIN-----\n# body\n# -----END-----"'
    const result = syncEnv(EXAMPLE, `${block}\n`)
    expect(result.extra).toEqual(['# K'])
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
})
