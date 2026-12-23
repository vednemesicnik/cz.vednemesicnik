import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { cleanMailHtml as cleanMailHtmlIn } from './clean-mail-html.server.ts'

let cleanMailHtml = (html: string) => cleanMailHtmlIn(html, 1_000_000)

describe('somebody’s mail made safe for a document', () => {
  it('keeps the text, its structure and its links', () => {
    let html =
      '<p>Ano, <b>souhlasím</b>.<br>Viz <a href="https://external.test/a?b=1&amp;c=2">web</a> a <a href="mailto:klara@external.test">e-mail</a>.</p>' +
      '<ol start="3"><li>první</li></ol><table><tbody><tr><td colspan="2">A</td></tr></tbody></table>' +
      '<blockquote>Prosíme o souhlas</blockquote><hr>'
    assert.equal(cleanMailHtml(html), html)
  })

  it('lets through nothing that runs or loads from elsewhere', () => {
    let cases: [string, string][] = [
      ['<script>alert(1)</script>ahoj', 'ahoj'],
      ['<style>p{background:url(//external.test/x)}</style>ahoj', 'ahoj'],
      [
        '<p onclick="x()" style="background:url(//external.test/x)" class="a">ahoj</p>',
        '<p>ahoj</p>',
      ],
      ['<img src="https://external.test/pixel.gif" onerror="x()">', ''],
      ['<img alt="<b>logo</b>" src="cid:1">', '&lt;b&gt;logo&lt;/b&gt;'],
      ['<iframe src="https://external.test"></iframe><object data="x"></object>', ''],
      ['<svg onload="x()"><style>a{}</style><text>x</text></svg>', 'x'],
      ['<object data="https://external.test/a.pdf">příloha</object>', 'příloha'],
      [
        '<form action="https://external.test"><input value="a"><button>Odeslat</button></form>',
        '<div>Odeslat</div>',
      ],
      ['<link rel="stylesheet" href="//external.test/a.css"><base href="//external.test">a', 'a'],
      ['<!-- komentář --><!--[if mso]><p>x</p><![endif]-->a', 'a'],
      ['</div></body></html><p>dál</p>', '<p>dál</p>'],
      ['<p constructor="x" __proto__="y" tostring="z">ahoj</p>', '<p>ahoj</p>'],
      ['<constructor>ahoj</constructor>', 'ahoj'],
    ]
    for (let [given, expected] of cases) assert.equal(cleanMailHtml(given), expected, given)
  })

  it('drops an address a link may not lead to, and keeps its text', () => {
    let addresses = [
      'javascript:alert(1)',
      ' java\nscript:alert(1)',
      'data:text/html,x',
      '//external.test',
      '/settings',
      'file:///etc/passwd',
    ]
    for (let address of addresses) {
      assert.equal(cleanMailHtml(`<a href="${address}">sem</a>`), '<a>sem</a>', address)
    }
  })

  it('writes what looks like a tag in a text or in an address as a text', () => {
    assert.equal(cleanMailHtml('&lt;script&gt;x&lt;/script&gt;'), '&lt;script&gt;x&lt;/script&gt;')
    let link = cleanMailHtml("<a href='https://external.test/\"><script>x</script>'>sem</a>")
    assert.ok(link?.includes('<script>') === false)
    assert.equal(link.match(/</g)?.length, 2)
  })

  it('shows a text a style hid', () => {
    assert.equal(
      cleanMailHtml('<span style="display:none">s podmínkou</span>'),
      '<span>s podmínkou</span>',
    )
  })

  it('takes a mail nested deeper than any stack', () => {
    let depth = 40_000
    let cleaned = cleanMailHtml(`${'<div>'.repeat(depth)}dno${'</div>'.repeat(depth)}`)
    assert.ok(cleaned?.includes('dno'))
    assert.ok((cleaned?.length ?? 0) < 2000)
  })

  it('keeps the texts of two blocks apart', () => {
    assert.equal(
      cleanMailHtml('<section>Souhlasím</section><section>ale jen na webu</section>'),
      '<div>Souhlasím</div><div>ale jen na webu</div>',
    )
  })

  it('gives up on a mail made to use up the memory', () => {
    let open = Array.from({ length: 2000 }, (_, index) => `<b a=${index}>`).join('')
    assert.equal(cleanMailHtml(`<p>${open}${'<p>x'.repeat(2000)}`), null)
    assert.equal(cleanMailHtml('x'.repeat(2_000_001)), null)
  })

  it('gives up on a mail that would be written many times longer than it came', () => {
    let address = `https://external.test/${'x'.repeat(1900)}`
    assert.equal(cleanMailHtml(`<p><a href="${address}">${'<p>x'.repeat(20_000)}`), null)
    assert.equal(cleanMailHtml(`<a href="${address}${'x'.repeat(200)}">sem</a>`), '<a>sem</a>')
    assert.equal(cleanMailHtmlIn('<p>ahoj</p>', 5), null)
  })
})
