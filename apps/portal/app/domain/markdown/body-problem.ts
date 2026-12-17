import type { Definition, Nodes, Root } from 'mdast'

import { isAllowedLinkAddress } from './link-address.ts'
import { depthOf, MAX_DEPTH, parseMarkdown } from './parse.ts'

/**
 * What a save refuses in a guide's body, beyond its length (`13e`, `security.md` § What members
 * write): an image, a link anywhere but `https:` or `mailto:`, named by its text, and a tree
 * nested deeper than `MAX_DEPTH`.
 */
export type BodyProblem = { kind: 'image' } | { kind: 'link'; text: string } | { kind: 'too-deep' }

/* The text a person reads in a node, for naming a link in the error. The tree is within
   `MAX_DEPTH` here, so the recursion is bounded. */
function textOf(node: Nodes): string {
  if (node.type === 'text' || node.type === 'inlineCode') return node.value
  if ('children' in node) return node.children.map((child) => textOf(child as Nodes)).join('')
  return ''
}

function definitionsOf(root: Root): Map<string, Definition> {
  let definitions = new Map<string, Definition>()
  let visit = (node: Nodes) => {
    if (node.type === 'definition' && !definitions.has(node.identifier)) {
      definitions.set(node.identifier, node)
    }
    if ('children' in node) for (let child of node.children) visit(child as Nodes)
  }
  visit(root)
  return definitions
}

/**
 * The first thing a save refuses in `body`, in the order it is written, or `null`. Raw HTML is not
 * among them: it renders as the text it is (product decision 18).
 */
export function bodyProblem(body: string): BodyProblem | null {
  let root = parseMarkdown(body)
  if (depthOf(root) > MAX_DEPTH) return { kind: 'too-deep' }

  let definitions = definitionsOf(root)
  let referenced = new Set<string>()
  let found: BodyProblem | null = null
  let visit = (node: Nodes) => {
    if (found !== null) return
    if (node.type === 'image' || node.type === 'imageReference') {
      found = { kind: 'image' }
      return
    }
    if (node.type === 'link' && !isAllowedLinkAddress(node.url)) {
      found = { kind: 'link', text: textOf(node) }
      return
    }
    if (node.type === 'linkReference') {
      referenced.add(node.identifier)
      let definition = definitions.get(node.identifier)
      if (definition !== undefined && !isAllowedLinkAddress(definition.url)) {
        found = { kind: 'link', text: textOf(node) }
        return
      }
    }
    if ('children' in node) for (let child of node.children) visit(child as Nodes)
  }
  visit(root)
  if (found !== null) return found

  /* A definition nothing uses renders nothing, but it is refused as its link would be, so a body
     never stores an address the save would refuse elsewhere. */
  for (let [identifier, definition] of definitions) {
    if (!referenced.has(identifier) && !isAllowedLinkAddress(definition.url)) {
      return { kind: 'link', text: definition.label ?? identifier }
    }
  }
  return null
}
