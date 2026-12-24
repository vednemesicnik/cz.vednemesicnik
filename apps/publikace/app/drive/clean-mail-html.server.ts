import { type DefaultTreeAdapterTypes, defaultTreeAdapter, parseFragment } from 'parse5'

import { escapeHtml } from '../mail/association.server.ts'

/**
 * Somebody's e-mail made safe to put into a document of the app's: its text with the little
 * structure that carries meaning, written out anew from a list of what is let through. Nothing in
 * it can run, load anything from elsewhere or reach out of its own message, and a text a style hid
 * shows, as a record of what came should have it.
 */

type MailNode = DefaultTreeAdapterTypes.ChildNode

/** Kept as they are. The text of any other element stays without it. */
const KEPT = new Set(
  (
    'a abbr address b big blockquote br caption center cite code dd del div dl dt em ' +
    'h1 h2 h3 h4 h5 h6 hr i ins li ol p pre q s small span strike strong sub sup ' +
    'table tbody td tfoot th thead tr tt u ul'
  ).split(' '),
)

/** Each stands on lines of its own, so it is written as a `div`: the texts of two must not join. */
const BLOCKS = new Set(
  (
    'article aside details fieldset figcaption figure footer form header legend main nav ' +
    'optgroup option section summary'
  ).split(' '),
)

/** What these hold is no text of the message. */
const DROPPED = new Set(
  'audio canvas embed iframe noframes script style template title video'.split(' '),
)

const VOID = new Set(['br', 'hr'])

/**
 * The attributes that carry meaning, by the tag and the name, each with the values it may have. A
 * map, since the names come from the mail and one of them may be `constructor`.
 */
const ATTRIBUTES: ReadonlyMap<string, RegExp> = new Map([
  ['a href', /^(?:https?:\/\/|mailto:)[^]{0,2000}$/i],
  ['li value', /^\d{1,6}$/],
  ['ol start', /^\d{1,6}$/],
  ['td colspan', /^\d{1,3}$/],
  ['td rowspan', /^\d{1,3}$/],
  ['th colspan', /^\d{1,3}$/],
  ['th rowspan', /^\d{1,3}$/],
])

/** Deeper than any mail a person wrote; what is nested further keeps its text without the tags. */
const MAX_DEPTH = 100

/**
 * More than any mail a person wrote. A few kilobytes of tags left open can make the parser build
 * millions of elements, and running out of memory ends the process, whatever would catch an error.
 */
const MAX_ELEMENTS = 50_000
const MAX_LENGTH = 2_000_000

/** The parsed mail, or `null` for one over the limits. */
function parsed(html: string): DefaultTreeAdapterTypes.DocumentFragment | null {
  if (html.length > MAX_LENGTH) return null
  let elements = 0
  let createElement: typeof defaultTreeAdapter.createElement = (...given) => {
    elements += 1
    if (elements > MAX_ELEMENTS) throw new RangeError('too many elements')
    return defaultTreeAdapter.createElement(...given)
  }
  try {
    return parseFragment(html, {
      scriptingEnabled: false,
      treeAdapter: { ...defaultTreeAdapter, createElement },
    })
  } catch (error) {
    if (elements > MAX_ELEMENTS) return null
    throw error
  }
}

/**
 * The clean HTML, or `null` for a mail too large to be read as HTML or to be written in `room`
 * characters; its plain text stands in. A tag left open is written again in every paragraph after
 * it, so the length of what came says nothing about the length of what is written.
 */
export function cleanMailHtml(html: string, room: number): string | null {
  let mail = parsed(html)
  if (mail === null) return null
  let written: string[] = []
  let length = 0
  let write = (part: string) => {
    written.push(part)
    length += part.length
  }
  /* A stack in place of recursion, which a mail of a hundred thousand nested tags would overflow. */
  let waiting: ({ depth: number; node: MailNode } | string)[] = []
  let wait = (nodes: readonly MailNode[], depth: number) => {
    for (let node of nodes.toReversed()) waiting.push({ depth, node })
  }

  wait(mail.childNodes, 0)
  for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
    if (length > room) return null
    if (typeof next === 'string') {
      write(next)
      continue
    }
    let { depth, node } = next
    if (node.nodeName === '#text') {
      write(escapeHtml((node as DefaultTreeAdapterTypes.TextNode).value))
      continue
    }
    if (!('tagName' in node) || DROPPED.has(node.tagName)) continue
    let { attrs, childNodes, tagName } = node
    if (tagName === 'img') {
      write(escapeHtml(attrs.find(({ name }) => name === 'alt')?.value ?? ''))
      continue
    }
    let name = BLOCKS.has(tagName) ? 'div' : tagName
    if (!KEPT.has(name) || depth >= MAX_DEPTH) {
      wait(childNodes, depth)
      continue
    }
    let kept = attrs.filter(
      (attribute) => ATTRIBUTES.get(`${name} ${attribute.name}`)?.test(attribute.value) === true,
    )
    let attributes = kept.map((attribute) => ` ${attribute.name}="${escapeHtml(attribute.value)}"`)
    write(`<${name}${attributes.join('')}>`)
    if (VOID.has(name)) continue
    waiting.push(`</${name}>`)
    wait(childNodes, depth + 1)
  }
  return length > room ? null : written.join('')
}
