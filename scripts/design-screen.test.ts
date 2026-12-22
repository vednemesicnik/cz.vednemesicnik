import { describe, expect, test } from 'vitest'

import { findScreen, notesOf, screensIn, textOf } from './design-screen.ts'

// The canvases' markup, cut to what the script reads: a section that is no
// screen, two screens whose drawings nest sections of their own, a decision
// block, notes on every element that carries them, and what follows a screen.
const PAGE = `
<x-dc>
<section><p>Legenda.</p></section>
<section id="22a" class="sec" style="gap: 12px">
  <div class="hd"><span class="id">22a</span><span class="ht">Seznam článků</span></div>
  <p class="sd">Úvod ke kresbě.</p>
  <div class="drawing"><section><p>Nový článek</p></section></div>
  <span class="anno">Jedna akce na řádku.</span>
  <div class="dec"><div><p><b>Rozhodnuto</b>&nbsp;27. 9. 2026.</p></div><p>Dál <span class="anno">s poznámkou</span>.</p></div>
</section>
<section id="22b" class="sec">
  <div><span class="ht">Buňka <em>Stav</em></span></div>
  <div class="anno"><div>Co role nesmí,</div> &lt;select&gt; &amp; „⋯“.</div>
  <p class="anno">Druhá poznámka.</p>
</section>
<p class="anno">Mimo obrazovku.</p>
</x-dc>
`

describe('design-screen', () => {
  test('finds every anchored screen in order, each by its label', () => {
    expect(screensIn(PAGE).map((screen) => [screen.id, screen.label])).toEqual([
      ['22a', 'Seznam článků'],
      ['22b', 'Buňka Stav'],
    ])
  })

  // The drawing in 22a nests a <section>: ending the screen there would lose its
  // notes, and running past its own end would take what follows it.
  test('ends a screen at its own closing tag, past nested sections', () => {
    const [list, cell] = screensIn(PAGE)

    expect(list.html).toContain('Rozhodnuto')
    expect(list.html).not.toContain('22b')
    expect(cell.html).not.toContain('Mimo obrazovku')
  })

  test('ends a screen that is never closed at the next one', () => {
    const [open, next] = screensIn(
      '<section id="1a" class="sec"><p>a</p><section id="1b" class="sec">b</section>',
    )

    expect(textOf(open.html)).toBe('a')
    expect(textOf(next.html)).toBe('b')
  })

  test('reads decisions and notes in the order they are drawn, each once', () => {
    const [list, cell] = screensIn(PAGE)

    expect(notesOf(list)).toEqual([
      'Jedna akce na řádku.',
      'Rozhodnuto 27. 9. 2026.',
      'Dál s poznámkou.',
    ])
    expect(notesOf(cell)).toEqual([
      'Co role nesmí,\n<select> & „⋯“.',
      'Druhá poznámka.',
    ])
  })

  test('reads the list items of a decision block with its paragraphs', () => {
    const [screen] = screensIn(
      '<section id="15e" class="sec"><div class="dec"><p>Znění chyb:</p><ul><li>Prázdné jméno</li><li><p>Špatný e-mail</p></li></ul><p>Dál.</p></div></section>',
    )

    expect(notesOf(screen)).toEqual([
      'Znění chyb:',
      'Prázdné jméno',
      'Špatný e-mail',
      'Dál.',
    ])
  })

  test('reads a note that stands in a decision block beside its paragraphs', () => {
    const [screen] = screensIn(
      '<section id="22g" class="sec"><div class="dec"><p>Panel dole.</p><div><span class="anno">pod tlačítkem</span></div></div></section>',
    )

    expect(notesOf(screen)).toEqual(['Panel dole.', 'pod tlačítkem'])
  })

  test('labels a screen without a heading by its kicker line', () => {
    const [screen] = screensIn(
      '<section id="7e" class="sec"><span class="kick">Vzory</span></section>',
    )

    expect(screen.label).toBe('Vzory')
  })

  test('finds a screen by its anchor or its label, whatever the case', () => {
    const screens = screensIn(PAGE)

    expect(findScreen(screens, '22b')?.label).toBe('Buňka Stav')
    expect(findScreen(screens, 'seznam článků')?.id).toBe('22a')
    expect(findScreen(screens, '22z')).toBeUndefined()
  })

  test('turns markup into reading text, one block to a line', () => {
    expect(
      textOf('<p>a&nbsp;b</p><div>c &#8211; d</div><style>x{}</style>'),
    ).toBe('a b\nc – d')
  })
})
