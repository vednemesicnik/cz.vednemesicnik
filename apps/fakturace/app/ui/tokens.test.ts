import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'remix/test'
import { fileURLToPath } from 'node:url'

import { APP_TOKENS_CSS, DOC_TOKENS_CSS } from './tokens.ts'

/**
 * The theme only reaches what reads a token, so a colour written into a component is a
 * component that stays light when the theme flips. That was true of about a hundred
 * values before this test existed, and re-running a `grep` by hand is not a guarantee.
 *
 * Counted rather than parsed, in the same spirit as `csrf-field.test.tsx`: understanding
 * which literal is a background and which is a brand mark would mean reading the CSS, and
 * the cheap version catches the case that actually happens — a colour typed straight into
 * a `css({})` block — while never failing on one that was argued for.
 *
 * Comments are stripped before scanning. Several of them quote the literal they replaced,
 * which is the most useful thing a comment here can do, and none of them reaches a screen.
 */

const APP_DIRECTORY = fileURLToPath(new URL('..', import.meta.url))

const MAIL = 'actions/invoices/invoice-email-body.server.tsx'

/**
 * The mail's literals, and the token each of them copies out by hand.
 *
 * The mail is the document set's second reader and the one that cannot read it: clients
 * support neither stylesheets nor custom properties, so `--doc-*` arrives there as text.
 * Being excused from the rule above says only *that* a literal may stand there; this map is
 * what says **which**, and it is the only place the two ever meet.
 *
 * It has to be complete, because half of it is the check that nothing else is in the file.
 * Guessing a value's family from its hex does not work: four of these five also exist in the
 * app's charcoal ramp, and the sets part without warning — `--doc-line` stayed at `#e2ebf3`
 * on 13 Aug 2026 while `charcoal-200` moved to `#e4eaf4`, two bits away. `02 Zkouška tvar a doklad - doklad` 05.
 */
const MAIL_LITERALS = new Map([
  ['--doc-ink', '#1a1d24'],
  ['--doc-ink-body', '#4b5563'],
  ['--doc-ink-soft', '#6b7280'],
  ['--doc-line', '#e2ebf3'],
  ['--doc-panel', '#f8fafb'],
  ['--doc-font-family', 'Arial, Helvetica, sans-serif'],
])

/**
 * Files allowed to hold colours, each for a reason that is not "not got to it yet".
 * Anything added here needs the same: a reason the theme cannot reach it.
 */
const ALLOWED = new Map([
  ['ui/tokens.ts', 'the token sheet itself — this is where the values live'],
  [
    MAIL,
    'an HTML mail. Mail clients strip stylesheets and do not support custom properties at all, so every style is inline and literal — the excuse is for the syntax, and the values are held to the document set by the map below',
  ],
  [
    'actions/auth/sign-in-page.tsx',
    "the Google mark's four brand hexes, fixed by Google's brand guidelines and the same in either theme",
  ],
  [
    'ui/shared-look/component.tsx',
    "the shared design system's values for the names both token sheets hold, given back to its parts",
  ],
])

/**
 * Files allowed to write a size as a number. Its own list, **not `ALLOWED`** — that one
 * excuses `sign-in-page.tsx` for Google's brand hexes, which says nothing about its
 * sizes, and the sheet below holds sizes without holding a single colour. Two rules, two
 * reasons, two lists.
 */
const SIZED = new Map([
  [
    'ui/shared-look/component.tsx',
    "the shared design system's values for the names both token sheets hold, given back to its parts",
  ],
  ['ui/tokens.ts', 'the token sheet itself — this is where the ladder is defined'],
  [
    'actions/invoices/invoice-sheet.tsx',
    "the printed sheet, set in points from --doc-*. Its scale is the paper's and must never move with the browser, which is the whole reason there are two of them",
  ],
  [
    MAIL,
    "an HTML mail. Mail clients do not resolve custom properties, so a size there has to be a written number or it is no size at all — and the numbers are the mail's own four (19 / 14 / 13.5 / 11 px, with their leadings, gaps and block width), set by `30 Odeslání faktury` 8a rather than by the paper's points or the app's ladder. That is a citation and not a check: no test can read a drawing, so a size the mail grows is a decision taken there first",
  ],
])

const COLOUR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(/

/**
 * A size written as a number, in any of the four shapes this app writes one.
 *
 * `font:` needs the digit test rather than a bare match, because `font: 'inherit'` is
 * legitimate and there are eleven of them. `lineHeight` is the one to be careful with: it
 * is an unquoted number, so a pattern looking for a unit inside quotes matches none of
 * them at all.
 */
const LITERAL_SIZE =
  /fontSize: '[0-9]|font: '[^']*[0-9]+(?:\.[0-9]+)?px|lineHeight: [0-9]|letterSpacing: '-?[0-9]/

/** `--font-size-<rung>` and `--line-height-<rung>`, to be checked against each other. */
const STEP = /var\(--font-size-([a-z0-9-]+)\)/g
const LEADING = /var\(--line-height-([a-z0-9-]+)\)/g

/**
 * A primitive is the same colour in both schemes, and has to be — it is a paint rather
 * than a role. So a screen that cites one has nothing to switch, and the theme stops at
 * its edge. The ramps are `tokens.ts`'s own vocabulary for building the semantic layer;
 * nothing above that layer may read them.
 */
const RAMP = /var\(--(?:charcoal|violet|rose|emerald|amber|azure)-\d+\)/

/** One custom property on one line: `--font-size-md: 1rem;` → name, then value. */
const DECLARATION = /^\s*--([a-z0-9-]+)\s*:\s*(.+?);?\s*$/

function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    let path = join(directory, entry.name)

    if (entry.isDirectory()) return sources(path)
    if (!entry.isFile()) return []
    return /\.tsx?$/.test(path) && !path.endsWith('tokens.test.ts') ? [path] : []
  })
}

/** Every `{ … }` in the file, as offsets — one per style object, nested ones included. */
function styleObjects(source: string): [number, number][] {
  let stack: number[] = []
  let spans: [number, number][] = []

  for (let [index, character] of [...source].entries()) {
    if (character === '{') stack.push(index)
    else if (character === '}' && stack.length > 0) spans.push([stack.pop()! + 1, index])
  }

  return spans
}

/**
 * An object's own text, with everything belonging to a nested object cut out.
 *
 * Without this, a parent holding `'& th': { fontSize: … }` would be credited with the
 * child's leading and pass while its own is missing.
 */
function ownLevel(body: string): string {
  let kept = ''
  let depth = 0

  for (let character of body) {
    if (character === '{') depth += 1
    else if (character === '}') depth -= 1
    else if (depth === 0) kept += character
  }

  return kept
}

/* The lookbehind keeps `https://…` from being read as a line comment, which would swallow
   the rest of a line and let a colour after a URL through unseen. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?<!:)\/\/[^\n]*/g, '')
}

describe('colour in the app', () => {
  it('is read from a token, in every file that is not excused', () => {
    let offenders: string[] = []

    for (let path of sources(APP_DIRECTORY)) {
      let relative = path.slice(APP_DIRECTORY.length)

      if (ALLOWED.has(relative)) continue

      let lines = withoutComments(readFileSync(path, 'utf8')).split('\n')

      for (let [index, line] of lines.entries()) {
        if (COLOUR.test(line)) offenders.push(`${relative}:${index + 1}  ${line.trim()}`)
      }
    }

    assert.deepEqual(offenders, [], `colour written into a component:\n${offenders.join('\n')}`)
  })

  it('is read from a role, never from a ramp, outside the token sheet', () => {
    let offenders: string[] = []

    for (let path of sources(APP_DIRECTORY)) {
      let relative = path.slice(APP_DIRECTORY.length)

      if (relative === 'ui/tokens.ts') continue

      let lines = withoutComments(readFileSync(path, 'utf8')).split('\n')

      for (let [index, line] of lines.entries()) {
        if (RAMP.test(line)) offenders.push(`${relative}:${index + 1}  ${line.trim()}`)
      }
    }

    assert.deepEqual(offenders, [], `primitive cited outside the sheet:\n${offenders.join('\n')}`)
  })

  it('names a reason for every file excused from that', () => {
    for (let [path, reason] of [...ALLOWED, ...SIZED]) {
      assert.ok(reason.length > 20, `${path} is excused without saying why`)
    }
  })

  /*
   * The mail, whose excuse is about syntax and not about values. Two halves, and both are
   * needed: the first catches a token that moved and left the copy behind, the second a
   * literal that appeared in the template without anybody deciding where it came from.
   */
  it('copies the document set into the mail, value for value', () => {
    let declared = new Map<string, string>()

    for (let line of withoutComments(DOC_TOKENS_CSS).split('\n')) {
      let match = DECLARATION.exec(line)
      if (match !== null) declared.set(`--${match[1]}`, match[2]!)
    }

    for (let [token, literal] of MAIL_LITERALS) {
      assert.equal(
        declared.get(token),
        literal,
        `the mail copies ${literal} from ${token}, which is now ${declared.get(token)}`,
      )
    }
  })

  it('lets no colour into the mail that the map does not account for', () => {
    let copied = new Set(MAIL_LITERALS.values())
    let strangers: string[] = []

    let lines = withoutComments(readFileSync(join(APP_DIRECTORY, MAIL), 'utf8')).split('\n')

    for (let [index, line] of lines.entries()) {
      for (let colour of line.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) ?? []) {
        if (!copied.has(colour)) strangers.push(`${MAIL}:${index + 1}  ${colour}`)
      }
    }

    assert.deepEqual(
      strangers,
      [],
      `a colour in the mail that copies no --doc-* token:\n${strangers.join('\n')}`,
    )
  })
})

/**
 * Sizes, the same way and for the same reason as colour above: a number typed into a
 * `css({})` is a decision made where nobody can compare it to the eleven others like it.
 *
 * The second rule is the one design asked for by name. `font-size` without `line-height`
 * is half a decision: the half nobody writes is filled in by whatever `body` passes down,
 * so a step taken on its own lands on a leading chosen for something else. Nothing about
 * that is visible in the file it happens in, which is why a test has to say it.
 */
describe('size in the app', () => {
  it('is read from a step, in every file that is not excused', () => {
    let offenders: string[] = []

    for (let path of sources(APP_DIRECTORY)) {
      let relative = path.slice(APP_DIRECTORY.length)

      if (SIZED.has(relative)) continue

      let lines = withoutComments(readFileSync(path, 'utf8')).split('\n')

      for (let [index, line] of lines.entries()) {
        if (LITERAL_SIZE.test(line)) offenders.push(`${relative}:${index + 1}  ${line.trim()}`)
      }
    }

    assert.deepEqual(offenders, [], `size written into a component:\n${offenders.join('\n')}`)
  })

  it('never takes a step without the leading that belongs to it', () => {
    let offenders: string[] = []

    for (let path of sources(APP_DIRECTORY)) {
      let relative = path.slice(APP_DIRECTORY.length)

      if (SIZED.has(relative)) continue

      /*
       * Counted per style object rather than per file, because one file holds a dozen of
       * them and a leading in the wrong one is no leading at all. Objects are found by
       * brace matching for the same reason: a nested selector is its own object, and the
       * page title lives in one.
       */
      let source = withoutComments(readFileSync(path, 'utf8'))

      for (let [start, end] of styleObjects(source)) {
        let body = ownLevel(source.slice(start, end))
        let steps = [...body.matchAll(STEP)].map(([, rung]) => rung)
        if (steps.length === 0) continue

        let leadings = new Set([...body.matchAll(LEADING)].map(([, rung]) => rung))
        for (let rung of steps) {
          if (!leadings.has(rung)) {
            let line = source.slice(0, start).split('\n').length
            offenders.push(`${relative}:${line}  --font-size-${rung} with no --line-height-${rung}`)
          }
        }
      }
    }

    assert.deepEqual(offenders, [], `half a decision:\n${offenders.join('\n')}`)
  })
})

/**
 * The colour boundary has two tests above and a structural guarantee besides — the sheet
 * is handed `DOC_TOKENS_CSS` and nothing else, so an app colour written into it resolves
 * to nothing. The unit boundary has neither, and it is the one the design calls the only
 * one that cannot be crossed by accident.
 *
 * It needs help precisely because a crossed unit *works*. `DOC_TOKENS` is interpolated
 * into the app sheet as well, so `--doc-font-size-body: 11px` would look right on screen
 * and be wrong only on paper — found, if at all, by someone holding a printout. And a `pt`
 * value on an app step would stop the reader's browser setting from reaching it, silently.
 *
 * Read from the exported strings rather than from the source, unlike the scans above:
 * what the boundary is about is the stylesheet that ships, which is the same reasoning
 * `invoice-document.test.ts` gives for asserting against rendered HTML. Comments are
 * stripped first — several of them name the unit they exist to forbid.
 */
describe('the two type scales', () => {
  it('keeps the document in points, with nothing in it that can move', () => {
    /* `\drem` rather than `\brem`, because there is no word boundary inside `1rem` and
       the unit never appears without a number in front of it. */
    let moving = withoutComments(DOC_TOKENS_CSS).match(/\d\s*rem\b|\bpow\(|\bcalc\(/g)

    assert.equal(moving, null, `the sheet must not be able to resize itself: ${moving}`)
  })

  it('lets nothing but --doc-* into the set the sheet receives', () => {
    let strangers: string[] = []

    for (let line of withoutComments(DOC_TOKENS_CSS).split('\n')) {
      let match = DECLARATION.exec(line)
      if (match !== null && !match[1]!.startsWith('doc-')) strangers.push(match[1]!)
    }

    assert.deepEqual(strangers, [], `not the document's own: ${strangers.join(', ')}`)
  })

  /*
   * The one the sheet is allowed, and why it must already be on the machine: the converter
   * fetches nothing, so a face named here that had to arrive over the network would be
   * swapped for whatever the renderer happened to hold — the same invoice, a different
   * document, and nothing failing.
   *
   * `02 Zkouška tvar a doklad - doklad` 05: *„v sadě dokumentu stojí právě jedna rodina"*. A monospaced face lived
   * here briefly for the NÁHLED marker; it went because a family in this set for one word
   * on a draft is a family the printed invoice never uses.
   *
   * Found by what a value *is*, not by what its name ends in. Every other token here is a
   * colour, a length in points or a bare ratio, so whatever is none of those is a typeface —
   * and a second one called `--doc-font-stamp` is caught by the same line that catches
   * `--doc-font-mono`. Matching names would have let it through, which is the whole reason
   * this test exists rather than a comment saying "one family, please".
   */
  it('gives the paper one family, and one already on the machine', () => {
    let families = withoutComments(DOC_TOKENS_CSS)
      .split('\n')
      .flatMap((line) => {
        let match = DECLARATION.exec(line)
        if (match === null) return []

        let value = match[2]!
        let measured = value.startsWith('#') || /^-?[\d.]+(?:pt)?$/.test(value)

        return measured ? [] : [[match[1]!, value] as const]
      })

    assert.equal(
      families.length,
      1,
      `the sheet is set in one face: ${families.map(([name]) => `--${name}`).join(', ')}`,
    )

    for (let [name, value] of families) {
      assert.ok(
        /\b(?:sans-serif|serif|monospace)\s*$/.test(value),
        `--${name} ends on no generic family, so a machine without the first name has nothing`,
      )
      assert.doesNotMatch(value, /url\(|Inter/, `--${name} names a face the converter cannot get`)
    }
  })

  it('keeps the app ladder off the paper — no step measured in points', () => {
    let offenders: string[] = []

    for (let line of withoutComments(APP_TOKENS_CSS).split('\n')) {
      let match = DECLARATION.exec(line)
      if (match === null) continue

      /* `--doc-` fails this prefix test, so the interpolated document set is skipped
         without naming it — the two sets are told apart by the same thing that makes
         them two sets. */
      if (!/^(?:font-size|line-height|tracking)\b/.test(match[1]!)) continue
      if (/\d\s*pt\b/.test(match[2]!)) offenders.push(`--${match[1]} : ${match[2]}`)
    }

    assert.deepEqual(offenders, [], `an app step in points:\n${offenders.join('\n')}`)
  })
})
