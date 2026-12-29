import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { parseCsv } from './csv.ts'

describe('a CSV file', () => {
  it('is read as Google Sheets writes it', () => {
    assert.deepEqual(
      parseCsv(
        '\uFEFFJméno,Role\r\nEva Adamová,"Redaktorka/redaktor, Korektorka/korektor"\r\n,\r\n',
      ),
      [
        ['Jméno', 'Role'],
        ['Eva Adamová', 'Redaktorka/redaktor, Korektorka/korektor'],
        ['', ''],
      ],
    )
  })

  it('keeps a quote and a line break of a cell, and a row without an end of line', () => {
    assert.deepEqual(parseCsv('a,"b ""c""\nd"\ne,'), [
      ['a', 'b "c"\nd'],
      ['e', ''],
    ])
  })

  it('keeps an empty line as a row, so the rows keep their numbers', () => {
    assert.deepEqual(parseCsv('a\n\nb'), [['a'], [''], ['b']])
  })

  it('has no rows when it is empty', () => {
    assert.deepEqual(parseCsv(''), [])
  })

  it('is refused with a stray quote', () => {
    for (let text of ['a,"b', 'a,b"c', '"a"b,c']) assert.equal(parseCsv(text), null, text)
  })
})
