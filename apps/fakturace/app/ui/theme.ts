import { createContextKey } from 'remix/router'

/**
 * The editor's theme, as far as anything that renders is concerned.
 *
 * Two stored values and an absence. **The absence is the third choice** — "podle
 * systému" — and it deliberately has no value of its own: somebody who never chose
 * carries no cookie, and `:root { color-scheme: light dark }` in `tokens.ts` follows
 * the operating system for them, live, without a media query or a line of script.
 *
 * That is also why this is not a three-member union with a `'system'` arm. A stored
 * `'system'` would have to be translated back into "write no attribute" at every
 * point that reads it, and the first place that forgot would pin the theme.
 */
export type ThemeChoice = 'light' | 'dark'

/**
 * Read with `getContext().get(Theme)` while rendering.
 *
 * The key lives here rather than with its middleware for the reason `Toasts` does in
 * `toast.tsx`: what reads it is a component, not a controller.
 */
export const Theme = createContextKey<ThemeChoice | undefined>()

/**
 * The cookie's value as the browser sends it, narrowed to what may be rendered.
 *
 * A cookie is user input — it is `httpOnly`, but nothing stops somebody editing it in
 * devtools or a proxy adding one — so anything that is not one of the two stored
 * values is treated as no choice at all rather than trusted onto the `<html>` element.
 */
export function parseTheme(raw: string | null | undefined): ThemeChoice | undefined {
  return raw === 'light' || raw === 'dark' ? raw : undefined
}

/**
 * The three choices, in the words they are offered in.
 *
 * Here rather than in the switch that draws them, because two screens name the same choice:
 * the switch on the account, and the rozcestník's row saying which one is in force. Two
 * copies would mean relabelling one and leaving the other saying something nobody can find
 * on the control it describes — the argument `couldNotSave` makes for its half of the same
 * problem.
 *
 * `system` is not a `ThemeChoice`: it is the word the form posts to mean "no choice", and
 * the action turns anything it does not recognise into an expired cookie.
 */
export const THEME_OPTIONS = [
  { label: 'Světlý', value: 'light' },
  { label: 'Tmavý', value: 'dark' },
  { label: 'Podle systému', value: 'system' },
]

/** What the chosen theme is called, for a screen that reports it rather than sets it. */
export function themeLabel(choice: ThemeChoice | undefined): string {
  return THEME_OPTIONS.find((option) => option.value === (choice ?? 'system'))!.label
}
