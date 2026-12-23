import { type DefaultTreeAdapterTypes, parseFragment } from 'parse5'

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

/** What these hold is no text of the message. */
const DROPPED = new Set(
  'audio canvas embed iframe math noframes object script style svg template title video'.split(' '),
)

const VOID = new Set(['br', 'hr'])

/**
 * The attributes that carry meaning, by the tag and the name, each with the values it may have. A
 * map, since the names come from the mail and one of them may be `constructor`.
 */
const ATTRIBUTES: ReadonlyMap<string, RegExp> = new Map([
  ['a href', /^(?:https?:\/\/|mailto:)/i],
  ['li value', /^\d{1,6}$/],
  ['ol start', /^\d{1,6}$/],
  ['td colspan', /^\d{1,3}$/],
  ['td rowspan', /^\d{1,3}$/],
  ['th colspan', /^\d{1,3}$/],
  ['th rowspan', /^\d{1,3}$/],
])

/** Deeper than any mail a person wrote; what is nested further keeps its text without the tags. */
const MAX_DEPTH = 100

export function cleanMailHtml(html: string): string {
  let written: string[] = []
  /* A stack in place of recursion, which a mail of a hundred thousand nested tags would overflow. */
  let waiting: ({ depth: number; node: MailNode } | string)[] = []
  let wait = (nodes: readonly MailNode[], depth: number) => {
    for (let node of nodes.toReversed()) waiting.push({ depth, node })
  }

  wait(parseFragment(html, { scriptingEnabled: false }).childNodes, 0)
  for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
    if (typeof next === 'string') {
      written.push(next)
      continue
    }
    let { depth, node } = next
    if (node.nodeName === '#text') {
      written.push(escapeHtml((node as DefaultTreeAdapterTypes.TextNode).value))
      continue
    }
    if (!('tagName' in node) || DROPPED.has(node.tagName)) continue
    let { attrs, childNodes, tagName } = node
    if (tagName === 'img') {
      written.push(escapeHtml(attrs.find(({ name }) => name === 'alt')?.value ?? ''))
      continue
    }
    if (!KEPT.has(tagName) || depth >= MAX_DEPTH) {
      wait(childNodes, depth)
      continue
    }
    let kept = attrs.filter(
      ({ name, value }) => ATTRIBUTES.get(`${tagName} ${name}`)?.test(value) === true,
    )
    let attributes = kept.map(({ name, value }) => ` ${name}="${escapeHtml(value)}"`).join('')
    written.push(`<${tagName}${attributes}>`)
    if (VOID.has(tagName)) continue
    waiting.push(`</${tagName}>`)
    wait(childNodes, depth + 1)
  }
  return written.join('')
}
