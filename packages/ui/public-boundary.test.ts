import { readdir, readFile } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

/*
 * The asset server hands a browser `public/**` of the package and nothing else of its code, so an
 * island can draw a component only from there. Everything that can run in a browser sits under
 * `public/`; the top holds what cannot: what reads the request, renders the document or reads the
 * disk.
 */

const PACKAGE = dirname(fileURLToPath(import.meta.url))
const PUBLIC = join(PACKAGE, 'public')

/** Modules a browser cannot run: the request's context, the server renderer, the disk. */
const SERVER_ONLY = /^(node:|remix\/middleware\/|remix\/component\/server$|remix\/assets$)/

/** Folders at the top that hold no code of the package's own. */
const NOT_CODE = new Set(['ds', 'favicon', 'node_modules', 'public'])

/** `import … from '…'`, `export … from '…'` and `import '…'`, skipping `import type`. */
const IMPORT = /^\s*(?:import|export)\s+(?!type\s)(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/gm

async function sourcesUnder(directory: string): Promise<string[]> {
  let paths: string[] = []
  for (let entry of await readdir(directory, { withFileTypes: true })) {
    let path = join(directory, entry.name)
    if (entry.isDirectory()) {
      if (!NOT_CODE.has(entry.name)) paths.push(...(await sourcesUnder(path)))
    } else if (/\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      paths.push(path)
    }
  }
  return paths
}

/** The modules a source loads at runtime: a resolved path for a relative one, else as written. */
async function importsOf(path: string): Promise<string[]> {
  let source = await readFile(path, 'utf8')
  return [...source.matchAll(IMPORT)].map(([, specifier]) =>
    specifier!.startsWith('.') ? resolve(dirname(path), specifier!) : specifier!,
  )
}

function isInPublic(path: string): boolean {
  return path.startsWith(PUBLIC + sep)
}

function name(path: string): string {
  return relative(PACKAGE, path).split(sep).join('/')
}

describe('the package’s public boundary', () => {
  it('keeps everything under public/ loadable by a browser', async () => {
    let reaching: string[] = []
    for (let path of await sourcesUnder(PUBLIC)) {
      for (let target of await importsOf(path)) {
        let isRelative = target.startsWith(PACKAGE)
        if ((isRelative && !isInPublic(target)) || (!isRelative && SERVER_ONLY.test(target))) {
          reaching.push(`${name(path)} imports ${isRelative ? name(target) : target}`)
        }
      }
    }
    assert.deepEqual(
      reaching,
      [],
      `A module under public/ is served to the browser; keep the server-only import out of it: ${reaching.join('; ')}`,
    )
  })

  it('keeps at the top only what a browser cannot load', async () => {
    let loadable: string[] = []
    for (let path of await sourcesUnder(PACKAGE)) {
      let isServerOnly = (await importsOf(path)).some((target) =>
        target.startsWith(PACKAGE) ? !isInPublic(target) : SERVER_ONLY.test(target),
      )
      if (!isServerOnly) loadable.push(name(path))
    }
    assert.deepEqual(
      loadable,
      [],
      `An island could draw these, so they go under public/: ${loadable.join('; ')}`,
    )
  })
})
