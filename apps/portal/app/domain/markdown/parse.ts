import type { Root } from 'mdast'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table'
import { gfmTable } from 'micromark-extension-gfm-table'

/**
 * How deep a guide's tree may nest (`security.md` § What members write). The parser keeps a stack
 * of its own; the utilities after it recurse, so a deeper tree is refused before they run.
 */
export const MAX_DEPTH = 32

/**
 * A guide's Markdown as a tree: CommonMark with GFM tables and nothing else, so footnotes, task
 * lists, strikethrough and bare addresses stay text.
 */
export function parseMarkdown(body: string): Root {
  return fromMarkdown(body, { extensions: [gfmTable()], mdastExtensions: [gfmTableFromMarkdown()] })
}

/**
 * How many levels the tree nests below its root, counted with a stack of its own so that a body
 * nested thousands deep is measured without recursing.
 */
export function depthOf(root: Root): number {
  let deepest = 0
  let stack: { depth: number; node: object }[] = [{ depth: 0, node: root }]
  while (stack.length > 0) {
    let { depth, node } = stack.pop() as { depth: number; node: object }
    if (depth > deepest) deepest = depth
    let children = (node as { children?: unknown }).children
    if (!Array.isArray(children)) continue
    for (let child of children) stack.push({ depth: depth + 1, node: child as object })
  }
  return deepest
}
