import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { checksOf, identifier, isSameSql, withoutComments } from './sql-text.ts'

describe('identifier', () => {
  it('quotes only a name SQLite would misread', () => {
    assert.deepEqual(['links', 'key', 'group', 'two words', 'a"b'].map(identifier), [
      'links',
      'key',
      '"group"',
      '"two words"',
      '"a""b"',
    ])
  })
})

describe('isSameSql', () => {
  it('takes no notice of spaces, quotes and comments', () => {
    assert.ok(
      isSameSql(
        'CREATE TABLE "links" (id TEXT, -- the key\n  url TEXT)',
        'CREATE TABLE links (\n  id TEXT, /* a "CUID" */ url TEXT\n)',
      ),
    )
  })

  it('tells one text from another, inside which a space and a dash count', () => {
    assert.ok(!isSameSql("CHECK (kind IN ('a b'))", "CHECK (kind IN ('ab'))"))
    assert.ok(!isSameSql("CHECK (kind = '--a')", "CHECK (kind = '--b')"))
  })
})

describe('checksOf', () => {
  it('reads each check to its own end', () => {
    assert.deepEqual(
      checksOf(`CREATE TABLE notes (
        kind TEXT CHECK (kind IN ('a)', 'b')), -- CHECK (none)
        at TEXT, CHECK((at IS NULL) OR (kind = 'b'))
      )`),
      [`CHECK (kind IN ('a)', 'b'))`, `CHECK((at IS NULL) OR (kind = 'b'))`],
    )
  })
})

describe('withoutComments', () => {
  it('keeps a dash in a text and drops an apostrophe in a comment', () => {
    assert.equal(withoutComments("a '--b' -- it's c\nd"), "a '--b'  \nd")
  })
})
