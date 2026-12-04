import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { classesIn, compareHandWrittenClasses, handWrittenClasses } from './hand-written-classes.ts'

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

  it('reads neither a custom property, a data attribute nor a path', () => {
    let source = [
      "gap: 'var(--vdm-space-2)', 'data-vdm-x': ''",
      "import { VdmLogo } from '@vednemesicnik/ui/vdm-logo/component.tsx'",
    ].join('\n')

    assert.equal(classesIn(source).size, 0)
  })

  it('counts a selector on a class', () => {
    assert.deepEqual(classesIn("'& .vdm-callout__title': {"), new Map([['vdm-callout__title', 1]]))
  })

  it('skips comments', () => {
    let source = [
      '/* The design system’s `.vdm-waitline` */',
      '/*',
      ' * `.vdm-table` takes its rows',
      '   and `.vdm-dialog` without an asterisk',
      ' */',
      '{/* a `vdm-toast-stack` */}',
      '// vdm-history',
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

  it('reads a `/*` inside a string as code', () => {
    let source = ["export const ACCEPT = 'image/*'", "let a = 'vdm-upload'"].join('\n')

    assert.deepEqual(classesIn(source), new Map([['vdm-upload', 1]]))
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

describe('compareHandWrittenClasses', () => {
  it('names a class written beyond the list and one listed beyond the code', async () => {
    let directory = await mkdtemp(join(tmpdir(), 'ui-classes-'))
    try {
      await writeFile(join(directory, 'page.tsx'), "'vdm-btn vdm-btn vdm-field'")

      assert.deepEqual(
        await compareHandWrittenClasses(directory, {
          'page.tsx': { 'vdm-btn': 1, 'vdm-field': 1, 'vdm-table': 1 },
        }),
        {
          added: ['page.tsx: vdm-btn (written 2, listed 1)'],
          gone: ['page.tsx: vdm-table (written 0, listed 1)'],
        },
      )
    } finally {
      await rm(directory, { recursive: true })
    }
  })
})
