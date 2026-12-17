import { signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Meeting, VoteValue } from '../../data/meetings.server.ts'
import { now } from '../../domain/time.ts'
import { overviewFor, visitorStatusFor } from '../../domain/votes.ts'
import type { sessionSecrets } from '../../environment.server.ts'
import { MeetingPage, type OwnBallot, type Viewer, type VisitorForm } from './meeting-page.tsx'
import type { OrganiserNameOf } from '../../mail/organiser-name.ts'
import type { PageContext } from './page-context.ts'
import { sharedHeaders } from './shared-headers.ts'

/* What the open link's form stamp is signed for, so no other form's stamp passes. */
export const VISITOR_FORM_PURPOSE = 'schuzky-open-link-drawn:'

export type RenderVisitor = ReturnType<typeof createRenderVisitor>

/** The drawing of a meeting's page for a visitor of the open link. */
export function createRenderVisitor({
  domain,
  formSecrets,
  organiserNameOf,
}: {
  /** Without the `@`. */
  domain: string
  formSecrets: ReturnType<typeof sessionSecrets>
  organiserNameOf: OrganiserNameOf
}) {
  /** The visitor's form (`17c`), empty or as a refused send or _Zadat jinou adresu_ brought it. */
  async function renderVisitor(
    context: PageContext,
    meeting: Meeting,
    linkKey: string,
    state: Partial<Omit<VisitorForm, 'domain' | 'drawnAt' | 'linkKey'>> & {
      choices?: ReadonlyMap<string, VoteValue>
      missing?: ReadonlySet<string>
    } = {},
    status = 200,
  ): Promise<Response> {
    let organiserName = await organiserNameOf(meeting)
    let viewer: Viewer = {
      domain,
      drawnAt: signFormStamp(VISITOR_FORM_PURPOSE, formSecrets, now()),
      email: state.email ?? '',
      emailError: state.emailError,
      isEditingEmail: state.isEditingEmail,
      kind: 'visitor',
      linkKey,
      name: state.name ?? '',
      nameError: state.nameError,
      refusal: state.refusal,
    }
    let ballot: OwnBallot = {
      calendar: new Map(),
      choices: state.choices ?? new Map(),
      inviteeId: null,
      missing: state.missing ?? new Set(),
      votedAt: null,
      withoutVote: new Set(),
    }
    let at = now()
    return context.render(
      <MeetingPage
        at={at}
        ballot={ballot}
        meeting={meeting}
        organiserName={organiserName}
        overview={overviewFor(meeting, null, organiserName, at, null)}
        status={visitorStatusFor(meeting)}
        toast={takeToast(context)}
        viewer={viewer}
      />,
      { headers: sharedHeaders(), status },
    )
  }

  return renderVisitor
}
