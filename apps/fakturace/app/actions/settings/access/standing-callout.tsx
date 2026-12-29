import { ButtonLink } from '@vednemesicnik/ui/public/button-link/component.tsx'
import { Callout } from '@vednemesicnik/ui/public/callout/component.tsx'
import { CalloutActions } from '@vednemesicnik/ui/public/callout-actions/component.tsx'
import { CalloutTitle } from '@vednemesicnik/ui/public/callout-title/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { Handle } from 'remix/component'

import type { Standing } from '../../../auth/standing.ts'
import { routes } from '../../../routes.ts'

export type StandingCalloutProps = {
  /** Without a group the empty list says it in its place. */
  hasGroup: boolean
  standing: Standing
}

/**
 * Why an administrator's panel holds Settings alone (`9m`): they are in none of the groups, or
 * nobody could verify it now.
 */
export function StandingCallout(handle: Handle<StandingCalloutProps>) {
  return () => {
    let { hasGroup, standing } = handle.props
    if (standing === 'member' || !hasGroup) return null
    if (standing === 'outside') {
      return (
        <Callout tone="info">
          <CalloutTitle>{tied`Faktury a odběratele teď nevidíte`}</CalloutTitle>
          <p style={{ margin: 0 }}>
            {tied`Požádejte správce domény, aby vás přidal do některé ze skupin níže. Zatím nejste v žádné.`}
          </p>
        </Callout>
      )
    }
    return (
      <Callout tone="warning">
        <CalloutTitle>{tied`V panelu mohou chybět faktury a odběratelé`}</CalloutTitle>
        <p style={{ margin: 0 }}>
          {tied`Zkuste to za chvíli znovu. Alespoň u jedné skupiny se členství nepodařilo ověřit.`}
        </p>
        <CalloutActions>
          <ButtonLink href={routes.settings.index.href()} size="sm" variant="outline">
            {tied`Zkusit znovu`}
          </ButtonLink>
        </CalloutActions>
      </Callout>
    )
  }
}
