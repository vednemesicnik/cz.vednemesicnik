import { RuleTester } from 'oxlint/plugins-dev'
import { describe, it } from 'remix/test'
import plugin from './plugin.ts'

RuleTester.describe = describe
RuleTester.it = it

let tester = new RuleTester({
  languageOptions: { sourceType: 'module', parserOptions: { lang: 'tsx' } },
})

function handWritten(...names: string[]) {
  return names.map(
    (name) =>
      `\`${name}\` is a design-system class written by hand: draw it through a packages/ui component (Component API, § A design-system component is drawn through the package’s component).`,
  )
}

tester.run('vdm/no-design-system-class', plugin.rules['no-design-system-class'], {
  valid: [
    { name: 'the one utility', code: '<span class="vdm-sr-only">x</span>' },
    { name: 'a custom property', code: "css({ gap: 'var(--vdm-space-4)' })" },
    { name: 'an attribute', code: "let attribute = 'data-vdm-x'" },
    { name: 'a relative import', code: "import { VdmLogo } from '../vdm-logo/component.tsx'" },
    {
      name: 'an import of the package',
      code: "import { VdmLogo } from '@vednemesicnik/ui/public/vdm-logo/component.tsx'",
    },
    { name: 'a dynamic import', code: "await import('./vdm-logo/component.tsx')" },
    { name: 'a re-export', code: "export { VdmLogo } from './vdm-logo/component.tsx'" },
    { name: 'a path in a string', code: "let path = 'public/vdm-logo/component.tsx'" },
    {
      name: 'a keyframe name the file declares',
      code: "css({ '@keyframes vdm-wait-line-slide': {}, animation: 'vdm-wait-line-slide 1.6s' })",
    },
    {
      name: 'a keyframe used above its declaration',
      code: "let x = { animation: 'vdm-slide 1s' }\nlet y = { '@keyframes vdm-slide': {} }",
    },
    {
      name: 'a keyframe name in a template',
      code: 'new RegExp(`${STYLE}@keyframes vdm-wait-line-slide`)',
    },
    { name: 'a comment', code: "/* The design system's `.vdm-btn`. */\nlet x = 1 // vdm-table" },
    { name: 'a regular expression', code: 'assert.doesNotMatch(html, /vdm-logo/)' },
    { name: 'text of a page', code: '<p>vdm-btn</p>' },
  ],
  invalid: [
    { name: 'a class', code: '<button class="vdm-btn">x</button>', errors: handWritten('vdm-btn') },
    {
      name: 'a class in a list',
      code: "<span class={['vdm-chip', tone]}>x</span>",
      errors: handWritten('vdm-chip'),
    },
    {
      name: 'a class in a template',
      code: '<table class={`vdm-table ${extra}`} />',
      errors: handWritten('vdm-table'),
    },
    {
      name: 'a css() selector',
      code: "css({ '& .vdm-callout__title': { margin: 0 } })",
      errors: handWritten('vdm-callout__title'),
    },
    {
      name: 'a modifier',
      code: "let name = 'vdm-btn--primary'",
      errors: handWritten('vdm-btn--primary'),
    },
    {
      name: 'a name that only starts as the utility',
      code: "let name = 'vdm-sr-only-x'",
      errors: handWritten('vdm-sr-only-x'),
    },
    {
      name: 'two classes in one string',
      code: '<div class="vdm-field vdm-field__hint" />',
      errors: handWritten('vdm-field', 'vdm-field__hint'),
    },
    {
      name: 'a keyframe name the file does not declare',
      code: "css({ animation: 'vdm-spin 1s' })",
      errors: handWritten('vdm-spin'),
    },
    {
      name: 'a keyframe name a comment declares',
      code: "/* @keyframes vdm-chip */\nlet name = 'vdm-chip'",
      errors: handWritten('vdm-chip'),
    },
    {
      name: 'a class built in a template',
      code: '<p class={`vdm-${block}__title`} />',
      errors: handWritten('vdm-'),
    },
    {
      name: 'a class built by concatenation',
      code: "let name = 'vdm-' + block",
      errors: handWritten('vdm-'),
    },
    {
      name: 'a string type',
      code: "type Name = 'vdm-badge'",
      errors: handWritten('vdm-badge'),
    },
  ],
})

tester.run('vdm/no-inline-svg', plugin.rules['no-inline-svg'], {
  valid: [
    { name: 'the icon', code: '<Icon name="check" />' },
    { name: 'another element', code: '<span aria-hidden="true" />' },
    { name: 'a string', code: 'assert.match(html, /<svg aria-hidden/)' },
  ],
  invalid: [
    {
      name: 'an svg in place',
      code: '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" /></svg>',
      errors: [
        'An `<svg>` drawn in place: draw the icon through `Icon` (`packages/ui/public/icon/`), adding it to the list there if it is new.',
      ],
    },
  ],
})
