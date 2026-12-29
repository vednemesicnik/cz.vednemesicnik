import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'remix/test'
import { fileURLToPath } from 'node:url'

/**
 * One word the app does not say, checked against its own source.
 *
 * *Plánovač* is not the name of anything a person can open: the feature is **Opakování** — a
 * tab, a screen title and a button — and what somebody creates there is a **pravidlo**. A
 * sentence with an unintroduced agent as its subject sends the reader looking for a thing
 * that has no screen, which is why the design retired the word from the interface on
 * 18. 8. 2026. `9a` (11 Nastavení) carries the decision and names this very check: *„v
 * žádném řetězci UI podřetězec lánovač není."*
 *
 * Where a sentence needs a subject it is `pravidlo`; where it does not, the sentence is
 * impersonal. No third word is invented for the machine.
 *
 * Comments are stripped before looking: prose explaining the decision has to be able to name
 * the thing it is about. What is checked is what can reach a screen.
 */

const APP_DIRECTORY = fileURLToPath(new URL('..', import.meta.url))

/** Case- and case-ending-proof: *Plánovač*, *plánovačem*, *plánovači* all end up here. */
const FORBIDDEN = /lánovač/

/**
 * Files that may hold it, and why — the exemption is the boundary itself: we may talk to
 * ourselves about the machine, we may not talk to a person about it.
 */
const EXCUSED: Record<string, string> = {
  /* Tests, whatever the file is called: the shared contract suite asserts about the key the
     history is stored under, which is the one place the word is still a value. */
  'data/invoice-repository-contract.ts': 'the contract suite, asserting about the stored key',
  'domain/recurrence.ts': 'the key a history entry is stored under, never read as a screen string',
  'scheduler.server.ts': 'the log, which only we read',
}

function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    let path = join(directory, entry.name)

    if (entry.isDirectory()) return sources(path)
    if (!entry.isFile()) return []
    return /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) ? [path] : []
  })
}

/** Line and block comments out, so that a decision can be explained where it is made. */
function withoutComments(source: string): string {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/[^\n]*/g, '')
}

describe('the word the app does not say', () => {
  it('names no machine in anything that reaches a screen', () => {
    let offenders = sources(APP_DIRECTORY)
      .map((path) => ({
        path: path.slice(APP_DIRECTORY.length),
        source: readFileSync(path, 'utf8'),
      }))
      .filter(({ path }) => EXCUSED[path] === undefined)
      .filter(({ source }) => FORBIDDEN.test(withoutComments(source)))
      .map(({ path }) => path)

    assert.deepEqual(
      offenders,
      [],
      'a screen calls the machine by a name no screen carries — say `pravidlo`, or say it impersonally',
    )
  })

  /* An exemption nobody needs is worse than none: it reads as permission. */
  it('keeps no exemption that has stopped being needed', () => {
    for (let [path, reason] of Object.entries(EXCUSED)) {
      let source = readFileSync(join(APP_DIRECTORY, path), 'utf8')

      assert.ok(
        FORBIDDEN.test(withoutComments(source)),
        `${path} no longer needs its exemption (${reason})`,
      )
    }
  })
})
