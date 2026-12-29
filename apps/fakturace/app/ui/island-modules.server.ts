import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * The islands, as the rules about them find them.
 *
 * Found by what the module is, not by how its source reads. `clientEntry` stamps `$entry` on the
 * component it is handed, and that stamp survives a wrapper, a re-export and any way of writing
 * the call — each of which a glob for the call itself would miss *silently*, which is the failure
 * mode a test that asserts an empty list has.
 *
 * The walk is narrowed to the `public/` directories because that is the whole of what
 * `app/assets.ts` makes fetchable inside `app/`: a client entry outside one is a component the
 * browser can never load. `.tsx` narrows it again — an island returns JSX — and that is also what
 * keeps `app/actions/public/entry.ts` out, which calls `run(…)` at module scope and would boot the
 * client runtime into the importing process.
 *
 * Importing ties every rule that uses this to the islands staying importable under Node — a tie
 * `invoice-items-island.test.tsx` already carries, since it server-renders one.
 */

export type Island = {
  /** The export carrying `$entry`. */
  entry: string
  /** Every value export; types are erased before the module is evaluated. */
  names: string[]
  /** Absolute, so a rule can read the file as well as name it. */
  path: string
}

/**
 * Upstream's own `isEntry` is not re-exported through `remix/component`, so the stamp is read
 * directly. A release that renames it fails the floors of the rules using this rather than
 * quietly passing them.
 */
function isEntry(value: unknown): boolean {
  return typeof value === 'function' && (value as { $entry?: unknown }).$entry === true
}

function componentFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    let path = join(directory, entry.name)

    if (entry.isDirectory()) return componentFiles(path)
    /* A test is left out because it cannot be imported harmlessly, not because it could not be
       an island: importing it registers its `describe` and `it` into the run of whichever test
       file did the importing. */
    return entry.isFile() && entry.name.endsWith('.tsx') && !entry.name.includes('.test.')
      ? [path]
      : []
  })
}

/** Everything the browser could be handed as a component, island or not. */
export function browserComponents(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isDirectory()) return []

    let path = join(directory, entry.name)
    return entry.name === 'public' ? componentFiles(path) : browserComponents(path)
  })
}

export async function islands(directory: string): Promise<Island[]> {
  let found: Island[] = []

  for (let path of browserComponents(directory)) {
    let exported: Record<string, unknown> = await import(pathToFileURL(path).href)
    let names = Object.keys(exported)
    let entry = names.find((name) => isEntry(exported[name]))

    if (entry === undefined) continue

    found.push({ entry, names, path })
  }

  return found
}
