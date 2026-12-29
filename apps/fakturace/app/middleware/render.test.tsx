import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { asyncContext } from 'remix/middleware/async-context'
import { createRouter } from 'remix/router'
import type { RemixNode } from 'remix/component'
import { Frame } from 'remix/component'

import { PrintSheetButton } from '../actions/invoices/public/print-sheet-button.tsx'
import { Document } from '../ui/document.tsx'
import { renderPages, testAssets } from '../test-middleware.server.ts'
import { InternalNoteIsland } from '../ui/public/internal-note-island.tsx'

/**
 * What the document hands the browser about the islands standing on it.
 *
 * An island is the root of a module graph — its own file, `remix/component`, and everything it
 * imports from a `public/` directory. The head is where the browser is told about all of it
 * at once, so the assertion is not that a `modulepreload` link exists: it is that a module
 * the entry reaches only through an import is named there too. A list of entries alone
 * leaves the rest of the graph to be found a hop at a time.
 *
 * `button.ts` is the transitive one below: `print-sheet-button.tsx` imports it for
 * `secondaryButton`, and nothing on the page mentions it.
 */

const PRINT_SHEET_ENTRY = '/assets/app/actions/invoices/public/print-sheet-button.tsx'
const INTERNAL_NOTE_ENTRY = '/assets/app/ui/public/internal-note-island.tsx'
const BUTTON_MIXIN = '/assets/app/ui/public/button.ts'
const ENTRY = '/assets/app/actions/public/entry.ts'

/** An address a frame on the page asks for, and what the server answers there. */
type FrameAnswer = { src: string; node: RemixNode; status: number }

async function pageWith(children: RemixNode, answers: FrameAnswer[] = []): Promise<string> {
  let router = createRouter({ middleware: [renderPages(), asyncContext()] })

  /* Registered here rather than handed in as a callback: `context.render` is typed by the
     middleware this router was built with, and a router passed out loses that. */
  for (let answer of answers) {
    router.get(answer.src, (context) => context.render(answer.node, { status: answer.status }))
  }

  router.get('/page', (context) => context.render(<Document title="Doklad">{children}</Document>))

  let response = await router.fetch(new Request('http://localhost/page'))
  assert.equal(response.status, 200)

  return await response.text()
}

/** Every `modulepreload` href in the rendered document, in document order. */
function preloadHrefs(page: string): string[] {
  return [...page.matchAll(/<link[^>]*rel="modulepreload"[^>]*>/g)]
    .map((match) => /href="([^"]*)"/.exec(match[0]!)?.[1] ?? '')
    .filter(Boolean)
}

describe('the rendered document', () => {
  it('names an island entry and the graph behind it', async () => {
    let hrefs = preloadHrefs(await pageWith(<PrintSheetButton />))

    assert.ok(hrefs.includes(PRINT_SHEET_ENTRY), 'the entry itself is not preloaded')
    assert.ok(hrefs.includes(BUTTON_MIXIN), 'a module only the entry imports is not preloaded')
  })

  it('names a module two islands share once', async () => {
    let hrefs = preloadHrefs(
      await pageWith(
        <>
          <PrintSheetButton />
          <InternalNoteIsland frame="internal-note-frame-fa-2026-0001" />
        </>,
      ),
    )

    assert.ok(hrefs.includes(PRINT_SHEET_ENTRY), 'the first entry is not preloaded')
    assert.ok(hrefs.includes(INTERNAL_NOTE_ENTRY), 'the second entry is not preloaded')
    assert.deepEqual(hrefs, [...new Set(hrefs)])
  })
})

type ImportMapJson = {
  imports?: Record<string, string>
  scopes?: Record<string, Record<string, string>>
}

/** Every import map in the rendered document, parsed, in document order. */
function importMaps(page: string): ImportMapJson[] {
  return [...page.matchAll(/<script[^>]*type="importmap"[^>]*>([^<]*)<\/script>/g)].map(
    (match) => JSON.parse(match[1]!) as ImportMapJson,
  )
}

/** Whether `specifier` resolves for a module at `url` — an address, top-level imports, or a scope over it. */
function resolves(map: ImportMapJson, specifier: string, url: string): boolean {
  if (/^\.{0,2}\//.test(specifier)) return true
  if (map.imports?.[specifier] !== undefined) return true
  return Object.entries(map.scopes ?? {}).some(
    ([scope, entries]) => url.startsWith(scope) && entries[specifier] !== undefined,
  )
}

/** What the module served at `url` imports, as the browser reads it. */
async function servedImports(url: string): Promise<string[]> {
  let response = await testAssets.server.fetch(new Request(`http://localhost${url}`))
  assert.equal(response?.status, 200)

  let code = await response.text()
  return [...code.matchAll(/(?:^|;)\s*import\s*(?:[^"]*?from\s*)?"([^"]+)"/gm)].map(
    (match) => match[1]!,
  )
}

/**
 * The map the browser runtime resolves through.
 *
 * The asset server writes most of what the entry's graph imports as addresses and leaves the
 * rest to the map, so a page whose map lacks one of those names boots nothing: no frame
 * navigation, no island. The islands bring maps of their own, which is exactly what would hide
 * a missing one — so the page checked first carries none.
 */
describe('the import map', () => {
  it('resolves everything the runtime imports on a page with no island', async () => {
    let page = await pageWith(<p>Doklad</p>)
    let maps = importMaps(page)
    assert.equal(maps.length, 1)

    let graph = testAssets.scriptEntry.preloads
    assert.ok(graph.includes(ENTRY))

    for (let url of graph) {
      for (let specifier of await servedImports(url)) {
        assert.ok(resolves(maps[0]!, specifier, url), `${specifier} does not resolve from ${url}`)
      }
    }
  })

  it('stays one map when an island brings its own', async () => {
    let maps = importMaps(await pageWith(<PrintSheetButton />))

    assert.equal(maps.length, 1)

    for (let specifier of await servedImports(PRINT_SHEET_ENTRY)) {
      assert.ok(resolves(maps[0]!, specifier, PRINT_SHEET_ENTRY), `${specifier} does not resolve`)
    }
  })
})

/**
 * What a frame does with an answer that refused.
 *
 * A refusal is a page somebody is meant to read: a form re-renders itself at `400` carrying what
 * was typed, `catchProblems` answers `422` with `ProblemPage`, the document panel reports Drive at
 * `502`. The doklad hangs a blocking `<Frame>` under its head, so an answer discarded here is a
 * hole in a screen — which is what `app/actions/public/resolve-frame.ts` has refused to do on the
 * client since `2b0f427`, and what this pins on the server.
 */
describe('a frame answering with a refusal', () => {
  it('renders the page it refused with, whatever the status', async () => {
    let page = await pageWith(<Frame name="refusal" src="/refused" />, [
      { node: <p>Doklad nelze načíst</p>, src: '/refused', status: 400 },
    ])

    assert.match(page, /Doklad nelze načíst/, 'the refusal never reached the document')
    assert.ok(
      !page.includes('Frame error'),
      'the reader was handed a status line instead of a page',
    )
  })

  /*
   * The other half of the policy, and the reason the one above is safe: a status is not
   * consulted, so the content type has to be.
   */
  it('refuses an answer that was never a page', async () => {
    let router = createRouter({ middleware: [renderPages(), asyncContext()] })

    router.get(
      '/sheet.pdf',
      () => new Response('%PDF-1.7', { headers: { 'Content-Type': 'application/pdf' } }),
    )
    router.get('/page', (context) =>
      context.render(
        <Document title="Doklad">
          <Frame name="document" src="/sheet.pdf" />
        </Document>,
      ),
    )

    await assert.rejects(
      () => router.fetch(new Request('http://localhost/page')),
      /Frame response must be HTML/,
      'a PDF was diffed into the document instead of failing',
    )
  })
})
