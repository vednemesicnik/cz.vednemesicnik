import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { classesIn, handWrittenClasses } from './hand-written-classes.ts'

describe('classesIn', () => {
  it('counts a block and an element, never a modifier', () => {
    let source = [
      '<button class="vdm-btn vdm-btn--primary vdm-btn--sm">',
      '<p class="vdm-callout__title">',
      '<button class="vdm-btn">',
    ].join('\n')

    assert.deepEqual(
      classesIn(source),
      new Map([
        ['vdm-btn', 2],
        ['vdm-callout__title', 1],
      ]),
    )
  })

  it('leaves a modifier built from a value to its block', () => {
    assert.deepEqual(
      classesIn('class={`vdm-status vdm-status--${state}`}'),
      new Map([['vdm-status', 1]]),
    )
  })

  it('allows the design system’s one utility', () => {
    assert.equal(classesIn('<span class="vdm-sr-only">').size, 0)
  })

  it('reads neither a custom property nor a data attribute', () => {
    assert.equal(classesIn("gap: 'var(--vdm-space-2)', 'data-vdm-x': ''").size, 0)
  })

  it('skips comments', () => {
    let source = [
      '/* The design system’s `.vdm-waitline` */',
      ' * `.vdm-table` takes its rows',
      '{/* a `vdm-toast-stack` */}',
      '// vdm-dialog',
      "let a = 'vdm-menu' // not vdm-badge",
      "let href = 'https://publikace.vednemesicnik.test/x'; let b = 'vdm-seg'",
    ].join('\n')

    assert.deepEqual(
      classesIn(source),
      new Map([
        ['vdm-menu', 1],
        ['vdm-seg', 1],
      ]),
    )
  })
})

describe('handWrittenClasses', () => {
  it('lists the sources that write a class, by path, without tests', async () => {
    let directory = await mkdtemp(join(tmpdir(), 'ui-classes-'))
    try {
      await mkdir(join(directory, 'actions'))
      await writeFile(join(directory, 'actions', 'page.tsx'), '<p class="vdm-field__hint">')
      await writeFile(join(directory, 'actions', 'page.test.tsx'), '<p class="vdm-btn">')
      await writeFile(join(directory, 'plain.ts'), 'export let a = 1')
      await writeFile(join(directory, 'layout.ts'), "'vdm-table vdm-history'")

      assert.deepEqual(await handWrittenClasses(directory), {
        'actions/page.tsx': { 'vdm-field__hint': 1 },
        'layout.ts': { 'vdm-history': 1, 'vdm-table': 1 },
      })
    } finally {
      await rm(directory, { recursive: true })
    }
  })
})
