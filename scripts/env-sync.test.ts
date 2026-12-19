import { describe, expect, it } from 'vitest'

import { EXTRA_NOTE, parseEnv, repeatedNames, syncEnv } from './env-sync.ts'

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
        kind: 'variable',
        name: 'KEY',
        raw: 'KEY="-----BEGIN KEY-----\nabc\n-----END KEY-----"',
      },
      { kind: 'variable', name: 'NEXT', raw: 'NEXT=1' },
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
      { kind: 'text', raw: '# OLD=1' },
      { kind: 'variable', name: 'NEW', raw: 'export NEW=2' },
    ])
  })
})

describe('repeatedNames', () => {
  it('names each repeated variable once', () => {
    expect(repeatedNames(parseEnv('A=1\nB=2\nA=3\nA=4\n'))).toEqual(['A'])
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
      extra: [],
      text: EXAMPLE,
    })
  })

  it('changes nothing on a second run', () => {
    const first = syncEnv(EXAMPLE, 'OLD=1\nAPP_ORIGIN=x\n').text
    expect(syncEnv(EXAMPLE, first).text).toBe(first)
  })
})
