import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'remix/test'
import { fileURLToPath } from 'node:url'

/**
 * Every citation of a design anchor in `app/`, checked against the design's own index.
 *
 * A screen's full name is its document plus its anchor, and the number alone is not the name.
 * Three numbers are drawn twice, in two live documents each: `1a` is *Přihlášení přes Google*
 * in `10 Přístup` and *Přehled — běžný stav* in `40 Odběratel`, `1b` and `3g` divide the same
 * way. A comment citing the number alone points at both, and whoever opens the wrong one finds
 * a drawing that looks entirely plausible — nothing announces the miss. `10d · Rejstřík kotev
 * a jmen dokumentů` in `92 Rejstřík kotev` decides it: *„Mimo dokument vždy s jeho
 * jménem — jméno dokumentu nemůže ukázat na špatnou obrazovku, číslo samo ano."*
 *
 * So the rule has two halves and they are one test, because a number no document draws fails
 * both: cite a document and it must draw the anchor; cite none and the anchor must belong to
 * exactly one document. The second half is what makes a bare number legal at all — most are,
 * and the design does not ask for a sweep.
 *
 * Every citation shape counts, because the rule is that a document is named and not which
 * punctuation names it: `Seznam faktur 3g`, which the codebase grew, `3g` (20 Seznam faktur),
 * which `10d` writes for code, and `20 Seznam faktur` 3g, where the anchor falls outside the
 * backticks — see `NAMED_CITATION`.
 *
 * ## Why the index is copied here
 *
 * `ANCHORS` is a port of `10d`'s *Drží* column with the letter ranges expanded, across the
 * thirty documents that draw. Nothing offline can derive it, so a screen added in the
 * design without a line added here makes this test confidently wrong: it would call a valid new
 * anchor dangling, or let a fresh collision through. `10d` puts that obligation on the drawing
 * rather than on us — *„Rejstřík je součást změny, ne dokumentace o ní"* — and this constant is
 * the same obligation on this side of the wire.
 *
 * The component library, the token documents and `00 Úvod a mapa` are absent because they draw no
 * screen: a component's anchor is its name (`popover`), a token section's a number, and the map only
 * links out. A citation naming one of them with a screen's anchor is a citation of something it does
 * not draw, and is meant to fail.
 *
 * ## What it reaches
 *
 * `app/` only. The anchor shape is common enough to collide with prose that means something
 * else — `1x` and `2x` in the `modern-web-guidance` guides are resolutions — and the
 * rule design asked for is about citations in code. This file is skipped as well, since its own
 * data table names every retired document and would convict itself.
 *
 * A citation assembled from an expression rather than written out is invisible here, the same
 * price `form-control-names.test.ts` pays for needing no browser. It is not a real gap: these
 * are comments, and a comment is never assembled.
 */

const APP_DIRECTORY = fileURLToPath(new URL('.', import.meta.url))

const SELF = 'design-anchors.test.ts'

const ANCHORS: Record<string, string[]> = {
  '10 Přístup': ['1a', '1b', '2b', '3g', '9b'],
  '11 Nastavení': ['9a', '9p'],
  '11 Nastavení - přístup a podpisy': ['9m', '9n'],
  '11 Nastavení - podstránky': ['9j', '9k', '9l', '9o'],
  '12 Váš podpis': ['9i'],
  '13 Chybové stránky': ['13a', '13b', '13c'],
  '20 Seznam faktur': ['3a', '3b', '3c'],
  '20 Seznam faktur - akce v seznamu': ['3d', '3e', '3g', '9f'],
  '20 Seznam faktur - filtry': ['3j'],
  '20 Seznam faktur - prázdno, mezní obsah a rok': ['3f', '9e', '10b', '10c'],
  '20 Seznam faktur - telefon': ['3h', '3i'],
  '21 Vytvoření faktury': ['2a', '5a', '5e'],
  '21 Vytvoření faktury - kontroly': ['9c'],
  '22 Vystavení a editace faktury': ['5b', '5c', '5d', '5f'],
  '23 Obrazovka faktury': ['7a', '7b', '7c', '7p'],
  '23 Obrazovka faktury - historie a verze': ['7l'],
  '24 Platba a akce dokladu': ['7d', '7g', '7h', '7k'],
  '25 Opravný doklad': ['7i', '7j', '7o'],
  '25 Opravný doklad - vrácení': ['7m', '7n'],
  '26 Storno a odpis faktury': ['7e', '7f', '9h'],
  '27 Doklad': ['6a', '6b', '6c', '6d', '6e'],
  '27 Doklad - mezní stavy': ['9d'],
  /* `8c` moved out on 22 Sep 2026 and kept its number, so the eight series is at home in three
     documents at once. A bare `8a`, `8b` or `8c` still resolves, because no two documents claim
     the same letter. */
  '30 Odeslání faktury': ['8b'],
  '30 Odeslání faktury - e-mail u odběratele': ['8a'],
  '31 Upomínka': ['8c'],
  '40 Odběratel': ['1a', '1b', '1c', '1d', '1e', '1t', '4a'],
  '40 Odběratel - opakování': ['1j', '1k', '1p', '1v', '1z', '4e'],
  '40 Odběratel - opakování, formulář': ['1f', '1g', '1h', '1i', '4f'],
  /* `1n` is missing on purpose and the gap is never closed: it drew the foreign customer, the
     app invoices in the Czech Republic only, and a retired letter is not recycled — so a link
     to `1n` in an old answer can never point at a screen it was not written about
     (`92 Rejstřík kotev` 10d). */
  '40 Odběratel - telefon': ['1w', '1x', '4g', '4h'],
  '40 Odběratel - údaje': ['1l', '1m', '1o', '1q', '1r', '1s', '1u', '1y'],
  '90 Adresy a routování': ['10a'],
  '91 Zpětná vazba': ['9g'],
  '92 Rejstřík kotev': ['10d'],
}

/* A citation may wear a document's full name or drop its area number, since the name is unique
   without it — `10d` itself writes `3g · Seznam faktur`. The short forms below are the ones the
   prose uses where the sentence already carries the noun. */
const SHORT_FORMS: Record<string, string> = {
  odeslání: '30 Odeslání faktury',
  'storno a odpis': '26 Storno a odpis faktury',
  'vystavení a editace': '22 Vystavení a editace faktury',
  vytvoření: '21 Vytvoření faktury',
}

const ALIASES: Record<string, string> = Object.fromEntries([
  ...Object.keys(ANCHORS).flatMap((name) => [
    [name.toLowerCase(), name],
    [name.toLowerCase().replace(/^\d{2} /, ''), name],
  ]),
  ...Object.entries(SHORT_FORMS),
])

/* `10d`'s map of old name to new. A rename cost six issues and two files here, because nothing
   breaks when a document is renamed — the citation still reads correctly and points at nothing.

   The key is the **shortest spelling that must not appear**, matched without case, because the
   codebase writes a document's name the way the sentence wants it: `Detail faktury CZ`,
   `Detail faktury` and `Oprava a zrušení` all stood in `app/` while this table keyed on
   `Detail Faktury CZ` and matched none of them. One capital letter is not a different document.

   Every name that ended in ` CZ` is here since the numbering of 14 Nov 2026 dropped the suffix.
   A name that only lost its suffix and gained a number — `Údaje odběratele` — is not, because
   without the suffix it is also a label the app prints; an anchored citation of it still fails
   the first test. */
const RETIRED: Record<string, string> = {
  'Adresy a routování CZ': '90 Adresy a routování',
  'Akce v seznamu faktur CZ': '20 Seznam faktur - akce v seznamu',
  'Doklad CZ': '27 Doklad',
  'Mezní stavy dokladu CZ': '27 Doklad - mezní stavy',
  'Nastavení CZ': '11 Nastavení',
  'Obrazovka faktury CZ':
    '23 Obrazovka faktury (7a, 7b, 7c) and 23 Obrazovka faktury - historie a verze (7l)',
  'Odběratel CZ': '40 Odběratel',
  'Odeslání Faktury CZ':
    '30 Odeslání faktury (8b) and 30 Odeslání faktury - e-mail u odběratele (8a)',
  'Opakování u odběratele CZ': '40 Odběratel - opakování',
  'Opravný doklad CZ': '25 Opravný doklad (7i, 7j, 7o) and 25 Opravný doklad - vrácení (7m, 7n)',
  'Platba a akce dokladu CZ': '24 Platba a akce dokladu',
  'Přístup CZ': '10 Přístup',
  'Rejstřík kotev CZ': '92 Rejstřík kotev',
  'Seznam faktur CZ': '20 Seznam faktur',
  'mezní obsah a rok CZ': '20 Seznam faktur - prázdno, mezní obsah a rok',
  'Storno a odpis faktury CZ': '26 Storno a odpis faktury',
  'Údaje odběratele CZ': '40 Odběratel - údaje',
  'Upomínka CZ': '31 Upomínka',
  '12 Váš účet': '12 Váš podpis',
  'Váš účet CZ': '12 Váš podpis',
  'Vystavení a Editace Faktury CZ': '22 Vystavení a editace faktury',
  'Vytvoření Faktury CZ':
    '21 Vytvoření faktury (2a, 5a, 5e) and 21 Vytvoření faktury - kontroly (9c)',
  'Zpětná vazba CZ': '91 Zpětná vazba',
  'Flow CZ': '00 Úvod a mapa (00b)',
  '00 Flow': '00 Úvod a mapa (00b)',
  'Detail Faktury':
    '23 Obrazovka faktury (7a, 7b, 7c), its - historie a verze (7l) and 24 Platba a akce dokladu (7d, 7g, 7h, 7k)',
  'Oprava a Zrušení':
    '25 Opravný doklad (7i, 7j, 7o), its - vrácení (7m, 7n) and 26 Storno a odpis faktury (7e, 7f, 9h)',
  'Doklad řádek a vystavení':
    '06 Tvar dokladu (05), 05 Řádek tabulky (06) and 07 Vystavení a historie (07)',
  'Fakturace.dc.html': 'the token documents for values, the component library for shape',
  Komponenty:
    '03 Základ a vstupy, 04 Navigace a hlášky, 06 Tvar dokladu, 05 Řádek tabulky and 07 Vystavení a historie',
  'Flow.dc.html': 'the documents that draw',
  'Odeslání a doručení CZ': '30 Odeslání faktury',
  'Rámec aplikace CZ':
    '90 Adresy a routování (10a), 92 Rejstřík kotev (10d) and 91 Zpětná vazba (9g)',
  'Tokeny CZ': '01 Primitiva a sémantika (01–02) and 02 Zkouška tvar a doklad (03–07)',
  'Vystavení faktury CZ': '21 Vytvoření faktury and 22 Vystavení a editace faktury',
  'Vytvoření a Editace Faktury CZ':
    '21 Vytvoření faktury (2a, 5a, 5e), its - kontroly (9c) and 22 Vystavení a editace faktury (5b, 5c, 5d)',
  'Život dokladu CZ':
    '23 Obrazovka faktury, 24 Platba a akce dokladu, 25 Opravný doklad and 26 Storno a odpis faktury',
}

/* The anchor closes the backticks, which is what keeps `1fr`, `5xl` and `#fcd34d` out. The
   document sits either inside them ahead of the anchor or in parentheses after. */
const CITATION = /`(?:([^`]*?) )?(\d{1,2}[a-z])`(?: \(([^)]+)\))?/g

/* The fourth shape, and the one this test was blind to until 20 Sep 2026: the document closes
   the backticks and the anchor stands bare after them — `Doklad CZ` 9d. Eighteen citations were
   written that way and none was checked, so `9d` went on naming `Doklad CZ` a day after it moved
   to `Mezní stavy dokladu CZ`, and `Detail faktury CZ` 7c survived two days after that document
   was retired. The anchor outside the backticks is what `CITATION` cannot see, so this pattern
   asks for the other half: an initial capital, which every document name has and no token does,
   and a `.dc.html` the citation may or may not spell. */
const NAMED_CITATION = /`([A-ZÁ-Ž][^`]{2,40}?)(?:\.dc\.html)?` (\d{1,2}[a-z])\b/g

function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    let path = join(directory, entry.name)

    if (entry.isDirectory()) return sources(path)
    if (!entry.isFile() || path.endsWith(SELF)) return []
    return path.endsWith('.ts') || path.endsWith('.tsx') ? [path] : []
  })
}

/* The separator is the citation's own punctuation rather than part of the name — `10d` writes
   `3g · Seznam faktur`, and the codebase also writes `Seznam faktur → 3e`. */
function documentNamed(cited: string): string | undefined {
  let normalised = cited
    .toLowerCase()
    .replace(/\.dc\.html$/, '')
    .replace(/[\s→·—–-]+$/, '')
    .trim()

  return ALIASES[normalised]
}

function holdersOf(anchor: string): string[] {
  return Object.keys(ANCHORS).filter((name) => ANCHORS[name]!.includes(anchor))
}

describe('a citation of the design', () => {
  it('names a document that draws the anchor, or a number only one document draws', () => {
    let offenders: string[] = []

    for (let path of sources(APP_DIRECTORY)) {
      let source = readFileSync(path, 'utf8')

      let cites = [...source.matchAll(CITATION)].map(
        (match) => [match[2]!, match[1] ?? match[3]] as const,
      )
      let named = [...source.matchAll(NAMED_CITATION)].map(
        (match) => [match[2]!, match[1]!] as const,
      )

      for (let [anchor, cited] of [...cites, ...named]) {
        let where = `${path.slice(APP_DIRECTORY.length)}: \`${anchor}\``

        if (cited === undefined) {
          let holders = holdersOf(anchor)

          if (holders.length === 1) continue

          offenders.push(
            holders.length === 0
              ? `${where} names no document, and no document draws it`
              : `${where} names no document, and it is drawn by ${holders.join(' and ')}`,
          )
          continue
        }

        let document = documentNamed(cited)

        if (document === undefined) {
          offenders.push(`${where} names "${cited}", which is not a design document`)
        } else if (!ANCHORS[document]!.includes(anchor)) {
          offenders.push(`${where} names ${document}, which does not draw it`)
        }
      }
    }

    assert.deepEqual(offenders, [])
  })

  it('never names a design document that no longer exists', () => {
    let offenders: string[] = []

    for (let path of sources(APP_DIRECTORY)) {
      let source = readFileSync(path, 'utf8')

      let lowered = source.toLowerCase()

      for (let [retired, replacement] of Object.entries(RETIRED)) {
        if (lowered.includes(retired.toLowerCase())) {
          offenders.push(`${path.slice(APP_DIRECTORY.length)}: "${retired}" — now ${replacement}`)
        }
      }
    }

    assert.deepEqual(offenders, [])
  })
})
