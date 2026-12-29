/**
 * The signed-in person, as the shell needs them. Structurally identical to the
 * `Editor` the auth middleware resolves, but declared here so the UI does not
 * reach into a `.server` module for a shape this small.
 *
 * Its own module because three components draw it — the panel's account row, the
 * sign-out dialog and every page that passes one through — and none of them owns it.
 */
export type LayoutEditor = {
  displayName: string
  email: string
}
