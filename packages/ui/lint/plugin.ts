import type { RuleTester } from 'oxlint/plugins-dev'

type Rule = Parameters<RuleTester['run']>[1]

/**
 * A design-system class as written, modifiers included. A letter, `-`, `/` or `@` before it, or a
 * `/` after it, makes it part of something else: a custom property (`--vdm-space-4`), an
 * attribute (`data-vdm-x`) or a path (`../vdm-logo/component.tsx`).
 */
const CLASS_PATTERN = /(?<![\w/@-])vdm-[a-z0-9_-]+(?![\w/-])/g

/** The design system's one utility, which a source may write itself. */
const ALLOWED = new Set(['vdm-sr-only'])

/** A keyframe name the file declares, which its `animation` values name too. */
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
    let keyframes = new Set(
      [...context.sourceCode.text.matchAll(KEYFRAMES_PATTERN)].map(([, name]) => name),
    )

    function check(
      node: NonNullable<Parameters<typeof context.report>[0]['node']>,
      text: string,
    ): void {
      for (let [name] of text.matchAll(CLASS_PATTERN)) {
        if (ALLOWED.has(name) || keyframes.has(name)) continue
        context.report({ node, messageId: 'handWritten', data: { name } })
      }
    }

    return {
      Literal(node) {
        if (typeof node.value !== 'string') return
        if (IMPORT_SOURCES.has(node.parent?.type ?? '')) return
        check(node, node.value)
      },
      TemplateElement(node) {
        check(node, node.value.cooked ?? node.value.raw)
      },
    }
  },
} satisfies Rule

/**
 * The repository's oxlint plugin, loaded through `jsPlugins` by every Remix app's
 * `.oxlintrc.json` and by the package's own. `vdm/no-design-system-class` reports a `vdm-*` class
 * in a string, a template or a `css()` selector, except `vdm-sr-only`; comments, regular
 * expressions, import paths and the file's own keyframe names pass.
 */
export default {
  meta: { name: 'vdm' },
  rules: { 'no-design-system-class': noDesignSystemClass },
}
