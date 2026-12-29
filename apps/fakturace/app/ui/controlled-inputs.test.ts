import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readFileSync } from 'node:fs'
import { describe, it } from 'remix/test'
import { fileURLToPath } from 'node:url'

import { islands as islandModules } from './island-modules.server.ts'

/**
 * One rule about the islands, enforced on their source.
 *
 * `@remix-run/component` treats any element rendered with a `value` or `checked` prop as a
 * controlled input: each `input` (or, for selects and checkboxes, `change`) event queues
 * a microtask that writes the last **rendered** value back over what was just typed.
 * Only a re-render reaching that element cancels it. An event handler that leaves out
 * `handle.update()` therefore does not skip a render — it deletes the keystroke, which
 * is exactly how Popis and MJ on the invoice form once became unusable.
 *
 * That failure lives in the client runtime, so the round-trip tests in
 * `app/domain/invoice-form.test.ts` cannot see it: the form serialises and validates
 * correctly, it just never receives what the person typed. `pnpm test:e2e` could type into
 * a field, but only on the screens it drives, one check per field; a rule over the source
 * reaches every island, the next one included.
 *
 * So this checks the shape of the source instead, and is worth being clear about what
 * that is: it proves that no island *forgets* the call, not that typing works. Nothing
 * here would catch the handler writing into the row object after `update()` instead of
 * before, which is the other half of the rule and is only visible as a caret jumping to
 * the end mid-word.
 *
 * The `<select>` in the recurrence island is intentionally exempt: it carries no `value`
 * prop and keeps its state in `selected` on the options, so the runtime never tracks it
 * and there is nothing to restore. A file input is exempt for a stronger reason — its
 * value cannot be set from script at all, so it can never be a controlled input and a
 * missing `update()` has nothing to write back over.
 *
 * The islands come from `island-modules.server.ts`, by their `$entry` stamp rather than by
 * how their source reads, and the source is read second, for the patterns below.
 */

const APP_DIRECTORY = fileURLToPath(new URL('..', import.meta.url))

/**
 * An element's opening tag, attributes and all. The lookbehind is what makes this work
 * on JSX: handlers live *inside* the tag, so the first `>` in `(event) =>` would
 * otherwise end the match halfway through the attribute list.
 */
const OPENING_TAG = /<(input|select|textarea)\b[\s\S]*?(?<!=)>/g

const CONTROLLED_PROP = /\b(?:value|checked)=\{/

const INPUT_HANDLER = /on\('(?:input|change)'/

const UPDATE_CALL = /handle\.update\(\)/

/** Never controlled, whatever it carries: the browser owns a file input's value. */
const FILE_INPUT = /type="file"/

async function islands(): Promise<{ path: string; source: string }[]> {
  return (await islandModules(APP_DIRECTORY)).map(({ path }) => ({
    path: path.slice(APP_DIRECTORY.length),
    source: readFileSync(path, 'utf8'),
  }))
}

describe('every controlled input in an island', () => {
  it('calls handle.update() in its own event handler', async () => {
    let offenders: string[] = []

    for (let { path, source } of await islands()) {
      for (let match of source.matchAll(OPENING_TAG)) {
        let tag = match[0]

        if (!CONTROLLED_PROP.test(tag) || !INPUT_HANDLER.test(tag)) continue
        if (UPDATE_CALL.test(tag)) continue

        let line = source.slice(0, match.index).split('\n').length
        offenders.push(`${path}:${line}`)
      }
    }

    assert.deepEqual(offenders, [])
  })

  /*
   * The check above passes just as well when the pattern stops matching anything at all —
   * a formatter change or a new way of writing the tag would turn it into a test that
   * proves nothing while staying green. So: every island that handles typing has to be
   * seen handling it.
   */
  it('is still being found by this test', async () => {
    let blind: string[] = []

    for (let { path, source } of await islands()) {
      if (!INPUT_HANDLER.test(source)) continue

      let handled = [...source.matchAll(OPENING_TAG)].filter((match) =>
        INPUT_HANDLER.test(match[0]),
      )
      // An island that only listens to a file input has nothing controlled to find.
      if (handled.every((match) => FILE_INPUT.test(match[0]))) continue

      if (handled.filter((match) => CONTROLLED_PROP.test(match[0])).length === 0) blind.push(path)
    }

    assert.deepEqual(blind, [])
    assert.ok(
      (await islands()).length > 0,
      'expected islands under app/**/public/, found none — is clientEntry still stamping $entry?',
    )
  })
})
