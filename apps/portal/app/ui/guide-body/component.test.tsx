import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'
import * as assert from '@vednemesicnik/server-kit/assert.ts'

import { GuideBody } from './component.tsx'

async function rendered(body: string): Promise<string> {
  let html = await renderToString(<GuideBody body={body} />)
  /* The page's own stylesheet, which `css()` writes into the head, is not the guide's. */
  return html.replace(/<head>.*?<\/head>/s, '')
}

/**
 * Every tag in the output, the place where anything would run or lead somewhere; a hostile body
 * shown as escaped text is not one.
 */
function assertInert(html: string) {
  let tags = (html.match(/<[a-z][^>]*>/gi) ?? []).join('\n')
  assert.doesNotMatch(tags, /<(?:script|img|iframe|form|input|style|object|embed)\b/i)
  assert.doesNotMatch(tags, /\son[a-z]+=/i)
  assert.doesNotMatch(tags, /href="(?!https:|mailto:)/i)
  assert.doesNotMatch(tags, /\s(?:id|style|src)=/i)
}

describe('GuideBody', () => {
  it('draws the subset: headings clamped into h2–h4, lists, emphasis, links and tables', async () => {
    let html = await rendered(
      [
        '# Časté chyby',
        '',
        'Text s **tučným**, *kurzívou* a [odkazem](https://external.test/a).',
        '',
        '- jedna',
        '- dvě',
        '',
        '| Špatně | Správně |',
        '| :-- | --: |',
        '| Brno - střed | Brno-střed |',
      ].join('\n'),
    )
    assert.match(html, /<h2>Časté chyby<\/h2>/)
    assert.match(html, /<strong>tučným<\/strong>/)
    assert.match(html, /<em>kurzívou<\/em>/)
    assert.match(
      html,
      /<a href="https:\/\/external\.test\/a" rel="noopener noreferrer">odkazem<\/a>/,
    )
    assert.match(html, /<ul>\s*<li>jedna<\/li>/)
    assert.match(
      html,
      /<div aria-label="Tabulka" data-prose-table="" role="region" tabindex="0" class="[^"]+"><table>/,
    )
    assert.match(html, /<th align="left">Špatně<\/th>/)
    assert.match(html, /<td align="right">Brno-střed<\/td>/)
  })

  it('clamps every heading into h2 to h4, as the syntax help writes them', async () => {
    let html = await rendered('# Velký\n\n## Nadpis\n\n### Menší nadpis\n\n###### Malý')
    assert.match(html, /<h2>Velký<\/h2>/)
    assert.match(html, /<h2>Nadpis<\/h2>/)
    assert.match(html, /<h3>Menší nadpis<\/h3>/)
    assert.match(html, /<h4>Malý<\/h4>/)
  })

  it('shows a script, raw HTML and its attributes as the text a member typed', async () => {
    let html = await rendered(
      [
        '<script>alert(1)</script>',
        '',
        'Text <b onclick="alert(1)">tučně</b> <img src=x onerror=alert(1)>',
        '',
        '<a href="javascript:alert(1)">klik</a>',
        '',
        '<div style="color:red" class="x">blok</div>',
      ].join('\n'),
    )
    assertInert(html)
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
    assert.match(html, /&lt;b onclick="alert\(1\)"&gt;tučně/)
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/)
    assert.match(html, /&lt;a href="javascript:alert\(1\)"&gt;klik/)
  })

  it('unwraps a link anywhere but https: or mailto: into its text', async () => {
    for (let address of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'java&#115;cript:alert(1)',
      ' javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'http://external.test',
      '/guides/prevzeti-redakce',
      '//external.test',
      '#nahoru',
      'vbscript:msgbox(1)',
    ]) {
      let html = await rendered(`[klik](${address}) a <${address}>`)
      assertInert(html)
      assert.doesNotMatch(html, /<a\b/, address)
      assert.match(html, /klik/, address)
    }
  })

  it('unwraps a reference link to a refused address as well', async () => {
    let html = await rendered('[klik][x]\n\n[x]: javascript:alert(1)')
    assertInert(html)
    assert.doesNotMatch(html, /<a\b/)
  })

  it('keeps a mailto: link, whatever its case', async () => {
    let html = await rendered('[napište](MAILTO:redakce@vednemesicnik.test)')
    assert.match(html, /<a href="mailto:redakce@vednemesicnik\.test" rel="noopener noreferrer">/)
  })

  it('turns an image into its alt text', async () => {
    let html = await rendered('![Logo](https://external.test/logo.png)')
    assertInert(html)
    assert.match(html, /<p>Logo<\/p>/)
  })

  it('gives a heading no id, whatever its text asks for', async () => {
    let html = await rendered('## Nadpis {#utok}\n\n<h2 id="utok">ruční</h2>')
    assertInert(html)
    assert.match(html, /<h2>Nadpis \{#utok\}<\/h2>/)
  })

  it('escapes markup in a table cell', async () => {
    let html = await rendered('| A |\n| - |\n| <script>x</script> **tučně** |')
    assertInert(html)
    assert.match(html, /<td>&lt;script&gt;x&lt;\/script&gt; <strong>tučně<\/strong><\/td>/)
  })

  it('shows a body nested past the limit as its text, without recursing through it', async () => {
    let body = '>'.repeat(40_000)
    let html = await rendered(body)
    assertInert(html)
    assert.match(html, /<pre>&gt;&gt;&gt;/)
  })

  it('keeps a body of nested lists within the limit as lists', async () => {
    let body = Array.from({ length: 5 }, (_, level) => `${'  '.repeat(level)}- úroveň ${level}`)
    let html = await rendered(body.join('\n'))
    assert.match(html, /úroveň 4/)
    assert.doesNotMatch(html, /<pre>/)
  })
})
