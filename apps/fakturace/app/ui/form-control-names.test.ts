import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'remix/test'
import { fileURLToPath } from 'node:url'

/**
 * One rule about every form in the app, enforced on its source.
 *
 * A control's `name` becomes a property of the `<form>` it sits in, and `HTMLFormElement`
 * puts those named properties **over** its own — so a field called `method` makes
 * `form.method` the field instead of the string `"post"`. Nothing about the markup looks
 * wrong, and nothing at the screen says anything: the client runtime reads `form.method` to
 * decide how to submit an intercepted navigation, throws inside its own submit listener, and
 * the browser quietly performs a document POST instead. The act still happens, and every
 * benefit of frame navigation is gone from that one form.
 *
 * The list is what is genuinely read off a `<form>` here, and each name is on it for a
 * reason rather than for being a property that exists:
 *
 *   - `method`, `enctype` — `@remix-run/component` reads both to build the submission.
 *   - `action` — the islands that submit by hand read it (`preference-island`,
 *     `internal-note-island`).
 *   - `elements`, `requestSubmit`, `submit`, `reset`, `addEventListener`,
 *     `removeEventListener` — the plumbing the runtime and those islands call on a form.
 *
 * `name` is deliberately absent: `form.name` is shadowed too, and nothing here reads it —
 * the customer's `<input name="name">` is correct markup and works.
 *
 * A field that needs one of these words says it another way. `paymentMethod` in
 * `confirm-dialog.tsx` is the one this rule already cost.
 *
 * Worth being clear about the reach: this reads `name="…"` out of the source, so a name
 * arriving as `name={expression}` is invisible to it, and so is an element that is not a form
 * control at all — a `<meta name>` would be judged by the same list. The first is the one that
 * matters, and it is the price of a rule that needs no browser to run.
 */

const APP_DIRECTORY = fileURLToPath(new URL('..', import.meta.url))

const RESERVED = [
  'action',
  'addEventListener',
  'elements',
  'enctype',
  'method',
  'removeEventListener',
  'requestSubmit',
  'reset',
  'submit',
]

const CONTROL_NAME = /\bname="([^"]+)"/g

function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    let path = join(directory, entry.name)

    if (entry.isDirectory()) return sources(path)
    /* A test is left out because its markup is never a form the app renders: one may write a
       reserved name on purpose, to show what this rule refuses. Nothing is imported here, so
       unlike the island walk in `island-modules.server.ts` it could read a test harmlessly. */
    return entry.isFile() && path.endsWith('.tsx') && !path.endsWith('.test.tsx') ? [path] : []
  })
}

describe('a form control', () => {
  it('is never named after something read off the form itself', () => {
    let offenders: string[] = []

    for (let path of sources(APP_DIRECTORY)) {
      let source = readFileSync(path, 'utf8')

      for (let match of source.matchAll(CONTROL_NAME)) {
        if (RESERVED.includes(match[1]!)) {
          offenders.push(`${path.slice(APP_DIRECTORY.length)}: name="${match[1]}"`)
        }
      }
    }

    assert.deepEqual(offenders, [])
  })
})
