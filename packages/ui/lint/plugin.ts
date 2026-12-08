import type { RuleTester } from 'oxlint/plugins-dev'

type Rule = Parameters<RuleTester['run']>[1]

/**
 * A design-system class as written, modifiers included, or the bare prefix a class is built from
 * (`` `vdm-${block}` ``). A letter, `-`, `/` or `@` before it, or a `/` after it, makes it part of
 * something else: a custom property (`--vdm-space-4`), an attribute (`data-vdm-x`) or a path
 * (`../vdm-logo/component.tsx`).
 */
const CLASS_PATTERN = /(?<![\w/@-])vdm-[a-z0-9_-]*(?![\w/-])/g

/** The design system's one utility, which a source may write itself; `public/styles.css` styles it. */
const ALLOWED = new Set(['vdm-sr-only'])

/** A keyframe name a string of the file declares, which its `animation` values name too. */
const KEYFRAMES_PATTERN = /@keyframes\s+(vdm-[a-z0-9_-]+)/g

const IMPORT_SOURCES = new Set([
  'ImportDeclaration',
  'ExportNamedDeclaration',
  'ExportAllDeclaration',
  'ImportExpression',
])

const noDesignSystemClass = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'A design-system component is drawn through its packages/ui component, never by its vdm-* classes.',
    },
    messages: {
      handWritten:
        '`{{name}}` is a design-system class written by hand: draw it through a packages/ui component (Component API, § A design-system component is drawn through the package’s component).',
    },
  },
  create(context) {
    type Node = NonNullable<Parameters<typeof context.report>[0]['node']>

    /* The strings are reported once the file is read, since a keyframe may be declared below its
       use; a name counts as a keyframe only when a string declares it, never a comment. */
    let strings: { node: Node; text: string }[] = []
    let keyframes = new Set<string>()

    function collect(node: Node, text: string): void {
      strings.push({ node, text })
      for (let [, name] of text.matchAll(KEYFRAMES_PATTERN)) keyframes.add(name)
    }

    return {
      Literal(node) {
        if (typeof node.value !== 'string') return
        if (IMPORT_SOURCES.has(node.parent?.type ?? '')) return
        collect(node, node.value)
      },
      TemplateElement(node) {
        collect(node, node.value.cooked ?? node.value.raw)
      },
      'Program:exit'() {
        for (let { node, text } of strings) {
          for (let [name] of text.matchAll(CLASS_PATTERN)) {
            if (ALLOWED.has(name) || keyframes.has(name)) continue
            context.report({ node, messageId: 'handWritten', data: { name } })
          }
        }
      },
    }
  },
} satisfies Rule

const noInlineSvg = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'An icon is drawn through packages/ui’s Icon, from the one list of icons in use, never as an <svg> in place.',
    },
    messages: {
      inPlace:
        'An `<svg>` drawn in place: draw the icon through `Icon` (`packages/ui/public/icon/`), adding it to the list there if it is new.',
    },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type === 'JSXIdentifier' && node.name.name === 'svg') {
          context.report({ node, messageId: 'inPlace' })
        }
      },
    }
  },
} satisfies Rule

/**
 * The repository's oxlint plugin, loaded through `jsPlugins` by every Remix app's
 * `.oxlintrc.json` and by the package's own. `vdm/no-design-system-class` reports a `vdm-*` class,
 * or the bare prefix a class is built from, in a string, a template or a `css()` selector, except
 * `vdm-sr-only`; comments, regular expressions, import paths and the keyframe names a string of
 * the file declares pass. `vdm/no-inline-svg` reports an `<svg>` in JSX: an icon is drawn through
 * `Icon`, and the package's own config lets only the icon and the magazine's mark draw one.
 */
export default {
  meta: { name: 'vdm' },
  rules: { 'no-design-system-class': noDesignSystemClass, 'no-inline-svg': noInlineSvg },
}
