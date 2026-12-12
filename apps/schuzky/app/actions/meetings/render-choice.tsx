import { GuestChoicePage } from './guest-card-page.tsx'
import type { PageContext } from './page-context.ts'

export type RenderChoice = ReturnType<typeof createRenderChoice>

/** The drawing of the card for somebody the meeting does not know (`10c`). */
export function createRenderChoice({ domain }: { /** Without the `@`. */ domain: string }) {
  /** The choice card (`10c`), with what a refused send brought back. */
  function renderChoice(
    context: PageContext,
    meetingKey: string,
    state: { email?: string; error?: string; refusal?: string } = {},
    init?: ResponseInit,
  ): Response {
    return context.render(
      <GuestChoicePage
        domain={domain}
        email={state.email ?? ''}
        error={state.error}
        meetingKey={meetingKey}
        refusal={state.refusal}
      />,
      init,
    )
  }

  return renderChoice
}
