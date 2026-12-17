import type { ElementContent, Root as HtmlRoot, RootContent as HtmlNode } from 'hast'
import { sanitize } from 'hast-util-sanitize'
import type { Nodes, Parents, PhrasingContent, Root, RootContent } from 'mdast'
import { toHast } from 'mdast-util-to-hast'

import { isAllowedLinkAddress } from './link-address.ts'
import { depthOf, MAX_DEPTH, parseMarkdown } from './parse.ts'
import { GUIDE_SCHEMA } from './sanitize-schema.ts'

/* Where a node stands among blocks rather than inside a line: raw HTML there becomes a paragraph of
   its text, not a bare text node between blocks. */
const FLOW_PARENTS = new Set(['blockquote', 'listItem', 'root'])

/**
 * The portal's step before the HTML tree (`security.md` § What members write, step 2): raw HTML
 * becomes the text it is, an image its alt text, and a heading is clamped into `h2`–`h4` (`#` and
 * `##` are `h2`), since the page's `h1` is the guide's title.
 */
function prepared(node: RootContent, parent: Parents): RootContent {
  if (node.type === 'html') {
    let text: PhrasingContent = { type: 'text', value: node.value }
    return FLOW_PARENTS.has(parent.type) ? { children: [text], type: 'paragraph' } : text
  }
  if (node.type === 'image' || node.type === 'imageReference') {
    return { type: 'text', value: node.alt ?? '' }
  }
  if ((node.type === 'link' || node.type === 'definition') && isAllowedLinkAddress(node.url)) {
    /* The allow-list compares the protocol as written, so `MAILTO:` would lose the link a save
       accepted. */
    let colon = node.url.indexOf(':')
    let url = node.url.slice(0, colon).toLowerCase() + node.url.slice(colon)
    if (node.type === 'definition') return { ...node, url }
    return {
      ...node,
      children: node.children.map((child) => prepared(child, node)),
      url,
    } as RootContent
  }
  if (node.type === 'heading') {
    let depth = Math.min(Math.max(node.depth, 2), 4) as 2 | 3 | 4
    return {
      ...node,
      children: node.children.map((child) => prepared(child, node)),
      depth,
    } as RootContent
  }
  if ('children' in node) {
    let children = (node.children as RootContent[]).map((child) => prepared(child, node))
    return { ...node, children } as RootContent
  }
  return node
}

/**
 * The portal's step after the allow-list (step 4): a link stays only when its address is `https:`
 * or `mailto:` and gets `rel="noopener noreferrer"`; any other `a` gives way to its text.
 */
function withCheckedLinks(nodes: readonly HtmlNode[]): HtmlNode[] {
  return nodes.flatMap((node): HtmlNode[] => {
    if (node.type !== 'element') return [node]
    let children = withCheckedLinks(node.children) as ElementContent[]
    if (node.tagName !== 'a') return [{ ...node, children }]
    let href = node.properties['href']
    if (typeof href !== 'string' || !isAllowedLinkAddress(href)) return children
    return [{ ...node, children, properties: { href, rel: ['noopener', 'noreferrer'] } }]
  })
}

/**
 * A guide's body as the HTML tree its page draws, through the chain `security.md` settled: parse,
 * the portal's step, the HTML tree without raw HTML, the allow-list and the check of links. `null`
 * for a body nested deeper than `MAX_DEPTH`, which a save refuses and a render does not draw.
 */
export function safeTree(body: string): HtmlRoot | null {
  let root: Root = parseMarkdown(body)
  if (depthOf(root) > MAX_DEPTH) return null

  let ready: Root = { ...root, children: root.children.map((child) => prepared(child, root)) }
  let html = toHast(ready as Nodes) as HtmlRoot
  let clean = sanitize(html, GUIDE_SCHEMA) as HtmlRoot
  return { ...clean, children: withCheckedLinks(clean.children) }
}
