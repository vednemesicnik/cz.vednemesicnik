import { describe, it } from 'remix/test'
import * as assert from '@vednemesicnik/server-kit/assert.ts'

import { bodyProblem } from './body-problem.ts'
import { depthOf, MAX_DEPTH, parseMarkdown } from './parse.ts'

describe('bodyProblem', () => {
  it('passes the subset, raw HTML included', () => {
    let body = '## Nadpis\n\n- [odkaz](https://external.test) <b>x</b>\n\n| a |\n| - |\n| b |'
    assert.equal(bodyProblem(body), null)
    assert.equal(bodyProblem('[napište](mailto:redakce@vednemesicnik.test)'), null)
  })

  it('refuses an image, inline or by reference', () => {
    assert.deepEqual(bodyProblem('![logo](https://external.test/logo.png)'), { kind: 'image' })
    assert.deepEqual(bodyProblem('![logo][l]\n\n[l]: https://external.test/l.png'), {
      kind: 'image',
    })
  })

  it('refuses a link anywhere but https: or mailto:, named by its text', () => {
    for (let address of [
      'javascript:alert(1)',
      'java&#115;cript:alert(1)',
      'data:text/html,x',
      'http://external.test',
      '/guides/x',
      '//external.test',
      '#nahoru',
    ]) {
      assert.deepEqual(bodyProblem(`Viz [ceník](${address}).`), { kind: 'link', text: 'ceník' })
    }
  })

  it('refuses a reference link and an unused definition to a refused address', () => {
    assert.deepEqual(bodyProblem('[ceník][c]\n\n[c]: javascript:x'), {
      kind: 'link',
      text: 'ceník',
    })
    assert.deepEqual(bodyProblem('Text\n\n[Ceník]: javascript:x'), { kind: 'link', text: 'Ceník' })
  })

  it('refuses an autolink to a refused address', () => {
    assert.deepEqual(bodyProblem('<javascript:alert(1)>'), {
      kind: 'link',
      text: 'javascript:alert(1)',
    })
  })

  it('refuses a tree nested past the limit', () => {
    assert.deepEqual(bodyProblem('>'.repeat(40_000)), { kind: 'too-deep' })
  })
})

describe('depthOf', () => {
  it('counts the levels below the root', () => {
    assert.equal(depthOf(parseMarkdown('text')), 2)
    assert.equal(depthOf(parseMarkdown('> > text')), 4)
  })

  it('measures a deep body without recursing', () => {
    assert.ok(depthOf(parseMarkdown('>'.repeat(40_000))) > MAX_DEPTH)
  })
})
