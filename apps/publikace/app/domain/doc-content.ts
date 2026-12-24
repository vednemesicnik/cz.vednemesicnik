/**
 * What a reader sees of an article's Doc, written so that two readings of the same Doc can be
 * compared: its words and its formatting, without anything a suggestion nobody accepted leaves behind.
 */

type Json = Record<string, unknown>

/**
 * The elements the Docs API describes whole. It is a list of what is known, so whatever else Google
 * puts in a Doc, today or later, makes the Doc one that cannot be compared: a picture's address
 * changes with every answer, and of an equation or a drawing only its place is given.
 */
const WHOLE_ELEMENTS = new Set([
  'autoText',
  'columnBreak',
  'dateElement',
  'footnoteReference',
  'horizontalRule',
  'pageBreak',
  'person',
  'richLink',
  'textRun',
])
const WHOLE_BLOCKS = new Set(['paragraph', 'sectionBreak', 'table', 'tableOfContents'])

/** Where each part kept beside the text is named from; one nothing names is not in the Doc. */
const REFERENCES = [
  { key: /^footnoteId$/, part: 'footnotes' },
  { key: /FooterId$/, part: 'footers' },
  { key: /HeaderId$/, part: 'headers' },
  { key: /^listId$/, part: 'lists' },
] as const

/** What the API writes in a text in place of something it does not describe. */
const PLACEHOLDER = '\uE907'

/** What Google answers for a cell's alignment it has no word for: two of them read the same. */
const UNSUPPORTED = /_UNSUPPORTED$/

/**
 * Whether a list's level says what stands before its items. A checklist's does not: neither its box
 * nor whether it is ticked is in the answer.
 */
function isNumberedOrMarked(level: unknown): boolean {
  if (!isObject(level)) return false
  let { glyphSymbol, glyphType = 'GLYPH_TYPE_UNSPECIFIED' } = level
  return typeof glyphSymbol === 'string' || glyphType !== 'GLYPH_TYPE_UNSPECIFIED'
}

/** Thrown out of any depth once the Doc holds something that cannot be compared. */
const NOT_DESCRIBED = new Error('the Doc holds something Google does not describe whole')

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function objectOf(value: unknown): Json {
  if (!isObject(value)) throw new TypeError('expected an object')
  return value
}

/** Positions shift with every open suggestion, and a suggestion's own marks are not the text. */
function isLeftOut(key: string): boolean {
  return key === 'startIndex' || key === 'endIndex' || key.startsWith('suggested')
}

function expectWhole(entry: unknown, known: ReadonlySet<string>): void {
  let kinds = Object.keys(objectOf(entry)).filter((key) => !isLeftOut(key))
  if (kinds.length !== 1 || !known.has(kinds[0]!)) throw NOT_DESCRIBED
}

type TextRun = { run: { content: string }; style: string }

/** The elements of a paragraph, with a text a suggestion had cut in pieces put together again. */
function comparableElements(elements: readonly unknown[]): unknown[] {
  let result: unknown[] = []
  let last = null as TextRun | null
  for (let element of elements) {
    expectWhole(element, WHOLE_ELEMENTS)
    let run = objectOf(element)['textRun']
    if (run === undefined) {
      last = null
      result.push(comparable(element))
      continue
    }
    let { content, ...rest } = objectOf(run)
    if (typeof content !== 'string') throw new TypeError('expected a text')
    if (content.includes(PLACEHOLDER)) throw NOT_DESCRIBED
    let look = objectOf(comparable({ textStyle: {}, ...rest }))
    let style = JSON.stringify(look)
    if (last?.style === style) last.run.content += content
    else {
      last = { run: { content, ...look }, style }
      result.push(last.run)
    }
  }
  return result
}

function comparable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(comparable)
  if (typeof value === 'string' && UNSUPPORTED.test(value)) throw NOT_DESCRIBED
  if (!isObject(value)) return value
  let result: Json = {}
  for (let key of Object.keys(value).sort()) {
    let inner = value[key]
    if (isLeftOut(key)) continue
    if (key === 'positionedObjectIds' && Array.isArray(inner) && inner.length > 0) {
      throw NOT_DESCRIBED
    }
    if (key === 'elements' && Array.isArray(inner)) result[key] = comparableElements(inner)
    else if (key === 'content' && Array.isArray(inner)) {
      for (let block of inner) expectWhole(block, WHOLE_BLOCKS)
      result[key] = inner.map(comparable)
    } else if (key === 'paragraphStyle' && isObject(inner)) {
      /* Google's own name for the place, which no reader sees. */
      let { headingId: _, ...style } = inner
      result[key] = comparable(style)
    } else result[key] = comparable(inner)
  }
  return result
}

/** Whether every item of a list in `value` stands on a level that says what is before it. */
function hasDescribedItems(value: unknown, lists: Json): boolean {
  if (Array.isArray(value)) return value.every((inner) => hasDescribedItems(inner, lists))
  if (!isObject(value)) return true
  return Object.entries(value).every(([key, inner]) => {
    if (key !== 'bullet' || !isObject(inner)) return hasDescribedItems(inner, lists)
    let { listId, nestingLevel = 0 } = inner
    let { listProperties } = objectOf(lists[String(listId)] ?? {})
    let { nestingLevels } = objectOf(listProperties ?? {})
    return Array.isArray(nestingLevels) && isNumberedOrMarked(nestingLevels[Number(nestingLevel)])
  })
}

/** Every part `value` names, as `part` and `id`. */
function referencesIn(value: unknown): { id: string; part: string }[] {
  if (Array.isArray(value)) return value.flatMap(referencesIn)
  if (!isObject(value)) return []
  return Object.entries(value).flatMap(([key, inner]) => {
    if (typeof inner !== 'string') return referencesIn(inner)
    let reference = REFERENCES.find((each) => each.key.test(key))
    return reference === undefined ? [] : [{ id: inner, part: reference.part }]
  })
}

function comparableTab(tab: unknown): unknown {
  let { childTabs = [], documentTab, tabProperties = {} } = objectOf(tab)
  let source = objectOf(documentTab)
  if (!Array.isArray(objectOf(source['body'])['content'])) throw new TypeError('expected a text')
  if (!Array.isArray(childTabs)) throw new TypeError('expected tabs')
  let { iconEmoji = null, title = null } = objectOf(tabProperties)
  let text = comparable({
    body: source['body'],
    documentStyle: source['documentStyle'] ?? {},
    namedStyles: source['namedStyles'] ?? {},
  })

  let parts = new Map<string, unknown>()
  let waiting = referencesIn(text)
  for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
    let name = `${next.part} ${next.id}`
    if (parts.has(name)) continue
    let found = objectOf(source[next.part] ?? {})[next.id]
    if (found === undefined) throw NOT_DESCRIBED
    let part = comparable(found)
    parts.set(name, part)
    waiting.push(...referencesIn(part))
  }
  if (!hasDescribedItems([text, ...parts.values()], objectOf(source['lists'] ?? {}))) {
    throw NOT_DESCRIBED
  }
  return {
    childTabs: childTabs.map(comparableTab),
    iconEmoji,
    parts: [...parts].sort(([one], [other]) => (one < other ? -1 : 1)),
    text,
    title,
  }
}

/**
 * The content of a document the Docs API answered without its suggestions, as one text: equal for two
 * readings only when a reader sees the same words with the same formatting. `null` for a Doc with
 * something the API does not describe whole, whose change could therefore not be ruled out. Throws for
 * an answer that is not a whole document.
 *
 * What the final versions keep is the hash of this text, so writing it another way makes every approved
 * article whose Doc has a suggestion count as edited.
 */
export function comparableContent(document: unknown): string | null {
  let { tabs } = objectOf(document)
  if (!Array.isArray(tabs) || tabs.length === 0) throw new TypeError('expected tabs')
  try {
    return JSON.stringify(tabs.map(comparableTab))
  } catch (error) {
    if (error === NOT_DESCRIBED) return null
    throw error
  }
}
