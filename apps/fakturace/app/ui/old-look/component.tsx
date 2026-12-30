import type { Handle, RemixNode } from 'remix/component'

/**
 * Around what still draws on the app's own tokens (`../tokens.ts`): a screen, or a dialog that
 * stands beside the shell. The sheet names many a token as the shared one does, so its values hold
 * inside this element alone and the shared parts keep their own. #1954 redraws those screens on
 * `@vednemesicnik/ui` and takes it away.
 *
 * It fills the height the page leaves, so a screen can push its foot to the bottom edge.
 */
export function OldLook(handle: Handle<{ children?: RemixNode }>) {
  return () => <div data-old-look="">{handle.props.children}</div>
}
