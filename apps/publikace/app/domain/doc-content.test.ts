import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { comparableContent } from './doc-content.ts'

type Json = Record<string, unknown>

const ITALIC = { italic: true }

function run(content: string, textStyle: Json = {}): Json {
  return { textRun: { content, textStyle } }
}

function paragraph(elements: Json[], rest: Json = {}): Json {
  return { paragraph: { elements, paragraphStyle: { namedStyleType: 'NORMAL_TEXT' }, ...rest } }
}

/** A document of one tab with these blocks, and whatever else the tab holds. */
function document(content: Json[], rest: Json = {}, childTabs: Json[] = []): Json {
  return {
    tabs: [
      {
        childTabs,
        documentTab: { body: { content }, documentStyle: {}, namedStyles: {}, ...rest },
        tabProperties: { title: 'Text' },
      },
    ],
  }
}

function table(content: string): Json {
  return { table: { tableRows: [{ tableCells: [{ content: [paragraph([run(content)])] }] }] } }
}

const TEXT = document([paragraph([run('Kavárna v knihovně\n')])])

describe('comparableContent', () => {
  it('is the same for what only a suggestion leaves behind', () => {
    let cut = paragraph([
      { ...run('Kavárna '), endIndex: 9, startIndex: 1 },
      { ...run('v knihovně\n'), endIndex: 20, startIndex: 9 },
    ])
    let left = document([{ ...cut, endIndex: 20, startIndex: 1 }], {
      footnotes: { 'fn-1': { content: [paragraph([run('poznámka')])] } },
      lists: { 'list-1': { listProperties: {}, suggestedInsertionId: 'suggest.1' } },
    })
    assert.equal(comparableContent(left), comparableContent(TEXT))
  })

  it('does not look at the name Google gives a heading', () => {
    let heading = (headingId: string) =>
      document([paragraph([run('Úvod\n')], { paragraphStyle: { headingId } })])
    assert.equal(comparableContent(heading('h.1')), comparableContent(heading('h.2')))
  })

  it('does not depend on the order Google lists the fields in', () => {
    let one = document([paragraph([run('Text', { bold: true, italic: true })])])
    let other = document([paragraph([run('Text', { italic: true, bold: true })])])
    assert.equal(comparableContent(one), comparableContent(other))
  })

  it('differs once a word or its formatting does, wherever in the Doc it stands', () => {
    let note = (content: string) =>
      document([paragraph([{ footnoteReference: { footnoteId: 'fn-1' } }])], {
        footnotes: { 'fn-1': { content: [paragraph([run(content)])] } },
      })
    let header = (content: string) =>
      document([paragraph([run('Text')])], {
        documentStyle: { defaultHeaderId: 'hd-1' },
        headers: { 'hd-1': { content: [paragraph([run(content)])] } },
      })
    let list = (glyphType: string) =>
      document([paragraph([run('Text')], { bullet: { listId: 'list-1' } })], {
        lists: { 'list-1': { listProperties: { nestingLevels: [{ glyphType }] } } },
      })
    let inTab = (content: string) => document([], {}, document([table(content)])['tabs'] as Json[])
    let pairs: [string, Json, Json][] = [
      ['a word', TEXT, document([paragraph([run('Kavárna u knihovny\n')])])],
      ['italics', TEXT, document([paragraph([run('Kavárna v knihovně\n', ITALIC)])])],
      [
        'italics over a part',
        TEXT,
        document([paragraph([run('Kavárna '), run('v knihovně\n', ITALIC)])]),
      ],
      [
        'a paragraph',
        TEXT,
        document([paragraph([run('Kavárna ')]), paragraph([run('v knihovně\n')])]),
      ],
      ['a table', document([table('1')]), document([table('2')])],
      ['a footnote', note('zdroj'), note('jiný zdroj')],
      ['a header', header('VDM'), header('Vedneměsíčník')],
      ['a list', list('DECIMAL'), list('UPPER_ROMAN')],
      [
        'a field of a text nobody knows yet',
        document([paragraph([{ textRun: { content: 'x', glow: 1 } }])]),
        document([paragraph([{ textRun: { content: 'x', glow: 2 } }])]),
      ],
      [
        'a named style',
        TEXT,
        document([paragraph([run('Kavárna v knihovně\n')])], { namedStyles: { styles: [ITALIC] } }),
      ],
      ['a nested tab', inTab('1'), inTab('2')],
    ]
    for (let [what, before, after] of pairs) {
      assert.notEqual(comparableContent(before), null, what)
      assert.notEqual(comparableContent(before), comparableContent(after), what)
    }
  })

  it('compares no Doc with something Google does not describe whole', () => {
    let held: [string, Json][] = [
      ['a picture', document([paragraph([{ inlineObjectElement: { inlineObjectId: 'o-1' } }])])],
      ['an equation', document([paragraph([{ equation: {} }])])],
      ['a kind nobody knows yet', document([paragraph([{ hologram: {} }])])],
      ['an element without a kind', document([paragraph([{ endIndex: 2, startIndex: 1 }])])],
      ['a block nobody knows yet', document([{ hologram: {} }])],
      [
        'a drawing beside the text',
        document([paragraph([run('x')], { positionedObjectIds: ['o-1'] })]),
      ],
      ['a placeholder', document([paragraph([run('před \uE907 po')])])],
      [
        'a checklist',
        document([paragraph([run('x')], { bullet: { listId: 'l' } })], {
          lists: {
            l: { listProperties: { nestingLevels: [{ glyphType: 'GLYPH_TYPE_UNSPECIFIED' }] } },
          },
        }),
      ],
      [
        'an alignment Google has no word for',
        document([paragraph([run('x')])], {
          documentStyle: { contentAlignment: 'CONTENT_ALIGNMENT_UNSUPPORTED' },
        }),
      ],
      [
        'a note that is not there',
        document([paragraph([{ footnoteReference: { footnoteId: 'x' } }])]),
      ],
      [
        'a picture in a nested tab',
        document([], {}, document([paragraph([{ equation: {} }])])['tabs'] as Json[]),
      ],
    ]
    for (let [what, doc] of held) assert.equal(comparableContent(doc), null, what)
  })

  it('asks only the levels of a list its items stand on', () => {
    let nested = (nestingLevel: number) =>
      document([paragraph([run('x')], { bullet: { listId: 'l', nestingLevel } })], {
        lists: {
          l: {
            listProperties: { nestingLevels: [{ glyphSymbol: '●' }, { glyphType: 'DECIMAL' }, {}] },
          },
        },
      })
    assert.notEqual(comparableContent(nested(0)), null)
    assert.notEqual(comparableContent(nested(1)), null)
    assert.equal(comparableContent(nested(2)), null)
    assert.equal(comparableContent(nested(3)), null, 'a level that is not there')
  })

  it('takes no broken answer for a Doc', () => {
    for (let answer of [
      null,
      {},
      { tabs: [] },
      { tabs: [{}] },
      { tabs: [{ documentTab: {} }] },
      { tabs: [{ documentTab: { body: {} } }] },
      document([paragraph([{ textRun: {} }])]),
    ]) {
      assert.throws(() => comparableContent(answer), TypeError)
    }
  })
})
