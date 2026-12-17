import { href } from 'react-router'

import { NextStepArea } from '~/components/next-step-area'
import { NextStepAreaHeading } from '~/components/next-step-area-heading'
import { NextStepAreaLink } from '~/components/next-step-area-link'
import { NextStepAreaText } from '~/components/next-step-area-text'
import { NextStepAreas } from '~/components/next-step-areas'

import styles from './_styles.module.css'

/**
 * The invitation to the editorial-board application, the last thing on every
 * article and on the editorial-board page (design 12a, 12d, 15a). The same for
 * everyone, signed in or not, and in previews too: the form it leads to is the
 * one from the leaflet (15e).
 *
 * @returns The invitation, an `aside` named by its heading
 */
export const EditorialBoardInvitation = () => (
  <NextStepAreas className={styles.invitation}>
    <NextStepArea element={'aside'}>
      <NextStepAreaHeading>Přidejte se k redakci</NextStepAreaHeading>
      <NextStepAreaText>
        Chcete s námi psát, fotit nebo se zapojit jinak?
      </NextStepAreaText>
      <NextStepAreaLink to={href('/editorial-board/enrolment')}>
        Vyplnit přihlášku
      </NextStepAreaLink>
    </NextStepArea>
  </NextStepAreas>
)
