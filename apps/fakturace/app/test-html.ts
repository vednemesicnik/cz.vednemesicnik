import * as assert from '@vednemesicnik/server-kit/assert.ts'

/** The page beside the panel, whose own links and _Odhlásit se_ are on every page twice. */
export function mainOf(html: string): string {
  let main = /<main[\s\S]*<\/main>/.exec(html)?.[0]
  assert.ok(main !== undefined, 'the page has no <main>')
  return main
}
