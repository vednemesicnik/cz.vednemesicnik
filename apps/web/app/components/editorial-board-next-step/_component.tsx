import { NextStep } from '~/components/next-step'
import { NextStepHeading } from '~/components/next-step-heading'
import { NextStepLink } from '~/components/next-step-link'
import { NextStepText } from '~/components/next-step-text'
import { EDITORIAL_BOARD_ENROLMENT_URL } from '~/config/editorial-board-enrolment-config'

/**
 * The way on to the editorial-board application, the same words under every
 * article and on the editorial-board page (design 12a, 15a). The form it leads
 * to, in Žádosti, is the one from the leaflet.
 *
 * @returns The `NextStep`, to stand in `NextSteps`
 */
export const EditorialBoardNextStep = () => (
  <NextStep>
    <NextStepHeading>Přidejte se k redakci</NextStepHeading>
    <NextStepText>
      Chcete s námi psát, fotit nebo se zapojit jinak?
    </NextStepText>
    <NextStepLink to={EDITORIAL_BOARD_ENROLMENT_URL}>
      Vyplnit přihlášku
    </NextStepLink>
  </NextStep>
)
