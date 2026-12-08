# 0119. A hand-written design-system class is a lint error, `packages/ui` included

- Date: 2026-12-08
- Issues: #1254, #1251, #1279

## Context

Log 0111 put the check that no source writes a design-system `vdm-*` class by hand into each
Remix app's suite: `app/design-system-classes.test.ts` held the sites that still did, counted by
`packages/ui/hand-written-classes.ts`, a scanner that dropped comments by the line. It answered
only when the tests ran, and a ` // ` inside a string ended a line early. A lint rule had to wait
for the lists to empty, since oxlint has no file of bulk suppressions. #1336 and #1337 emptied
Publikace's, the last one, and by then epic #1274 had ported every `packages/ui` component to a
`css()` of its own: no source in the apps or the package wrote a `vdm-*` class but
`vdm-sr-only`.

## Outcome

**`vdm/no-design-system-class`, an oxlint JS plugin in `packages/ui/lint/plugin.ts`, fails on a
`vdm-*` class in a string, a template or a `css()` selector, modifiers and the bare prefix a class
is built from (`` `vdm-${block}` ``) included, except `vdm-sr-only`.** Publikace, Účty, Schůzky and
`packages/ui` load it through `jsPlugins` and enable it as an error, with no exception for the
package. It reads the tree, so comments, JSX text and regular expressions never count; an import
path, a `--vdm-*` custom property, a `data-vdm-*` attribute and a keyframe name a string of the file
declares after `@keyframes` pass. The plugin's own folder turns it off, since its test names classes
to test it. The tests and the scanner are gone.

## What follows

- The rule is Component API's § A design-system component is drawn through the package's
  component (`apps/publikace/.agents/rules/component-api/RULE.md`). A site it flags is drawn
  through the package, never silenced with a disable comment.
- oxlint runs the same plugins in the editor (`oxlint --lsp`), so a class shows as it is typed.
- #1279 keeps the rest of its work: the entry stylesheet that stops serving `components.css`,
  and the move of `vdm-sr-only`'s rule. If `vdm-sr-only` gets a component there, the rule's one
  allowed name goes with it.
- A new Remix app loads the plugin in its `.oxlintrc.json` from its first commit.

## Turned down

- **Exempting `packages/ui`**, as #1254 first planned while the package still wrote the classes.
  Epic #1274 left nothing there to exempt, and #1279 wants one check everywhere.
- **Keeping the test beside the rule.** Two checks of one rule, one of them weaker.
- **Renaming the keyframes away from `vdm-`.** They are not classes, and reading the file's
  `@keyframes` names lets them keep the package's prefix.
