import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import {
  emailButton,
  emailButtonPair,
  emailCard,
  emailParagraph,
  emailText,
  typedParagraphs,
} from './body.server.ts'

const HREF = 'https://zadosti.vednemesicnik.test/'

describe('the paragraph of an e-mail', () => {
  it('has three sizes, and takes HTML as it is', () => {
    assert.equal(
      emailParagraph('Číslo <strong>5</strong>'),
      '<p style="margin:0 0 16px;font-size:15px;line-height:1.6">Číslo <strong>5</strong></p>',
    )
    assert.match(emailParagraph('Platí hodinu.', 'small'), /margin:0 0 16px;font-size:13px/)
    assert.match(emailParagraph('Důvod:', 'label'), /margin:0 0 8px;font-size:15px/)
  })

  it('ties and escapes the app’s own words', () => {
    assert.match(emailText('Sejdeme se v <redakci>.'), />Sejdeme se v\u00a0&lt;redakci&gt;\.</)
  })
})

describe('what a person typed', () => {
  it('keeps its paragraphs and breaks as HTML, and its words as typed', () => {
    assert.deepEqual(typedParagraphs('Přišlo to v <úterý>.\r\nPozdě.\r\n \r\n\n Příště dřív. \n'), [
      'Přišlo to v &lt;úterý&gt;.<br>Pozdě.',
      'Příště dřív.',
    ])
    assert.deepEqual(typedParagraphs(' \n '), [])
  })
})

describe('the card of an e-mail', () => {
  it('sets its ground, its text colour and its padding on one cell', () => {
    let html = emailCard(['Text.'])

    assert.match(
      html,
      /<td style="padding:16px;border:1px solid #6b7280;border-radius:8px;background-color:#f0f4f8;color:#121418;/,
    )
    assert.equal(html.match(/color:/g)?.length, 2)
  })

  it('writes the heading of a contract inside, and indents a record of it', () => {
    let html = emailCard(['Úvod:', { record: '1. soubor' }, 'Závěr.'], { heading: 'Souhlas s <v>' })

    assert.match(html, /<p style="margin:0 0 12px;font-weight:700">Souhlas s\u00a0&lt;v&gt;<\/p>/)
    assert.match(html, /<p style="margin:0 0 12px 12px">1\. soubor<\/p>/)
    assert.match(html, /<p style="margin:0 0 0">Závěr\.<\/p><\/td>/)
  })

  it('leaves the space under it to the ending that follows', () => {
    assert.match(emailCard(['Text.']), /<td style="padding:0 0 16px">/)
    assert.match(emailCard(['Text.'], { isLast: true }), /<td style="padding:0 0 0">/)
  })
})

describe('the button of an e-mail', () => {
  it('escapes its address and names, and sets its ground together with its text colour', () => {
    let html = emailButton(`${HREF}?a=1&b="2"`, 'Otevřít <žádost>', {
      ariaLabel: 'Otevřít <žádost> „Účet“',
    })

    assert.match(html, /href="https:\/\/zadosti\.vednemesicnik\.test\/\?a=1&amp;b=&quot;2&quot;"/)
    assert.match(html, /aria-label="Otevřít &lt;žádost&gt; „Účet“"/)
    assert.match(html, />Otevřít &lt;žádost&gt;<\/a>/)
    assert.match(html, /<a [^>]*background-color:#7c3aed;color:#ffffff/)
    assert.match(html, /<td style="[^"]*background-color:#7c3aed;color:#ffffff/)
  })

  it('outlines the other answer without a ground or a text colour of its own', () => {
    let html = emailButton(HREF, 'Odcházím', { variant: 'outline' })

    assert.match(html, /border:1px solid #cad5e2/)
    assert.match(html, /color:inherit/)
    assert.doesNotMatch(html, /background|aria-label/)
  })

  it('leaves the space under it to what follows when it is the last', () => {
    assert.match(emailButton(HREF, 'Otevřít'), /<td style="padding:0 0 24px">/)
    assert.match(emailButton(HREF, 'Otevřít', { isLast: true }), /<td style="padding:0 0 0">/)
  })

  it('puts two beside each other with no white space between, the first alone filled', () => {
    let html = emailButtonPair(
      { href: HREF, label: 'Otevřít' },
      { href: `${HREF}files`, label: 'Nahrát' },
    )

    assert.equal(html.match(/display:inline-block;vertical-align:top/g)?.length, 2)
    assert.doesNotMatch(html, />\s+</)
    assert.ok(html.indexOf('#7c3aed') < html.indexOf('Otevřít'))
    assert.ok(html.lastIndexOf('#7c3aed') < html.indexOf('Nahrát'))
  })
})
