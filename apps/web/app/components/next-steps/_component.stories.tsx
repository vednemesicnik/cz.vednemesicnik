// noinspection JSUnusedGlobalSymbols

import type { Meta, StoryObj } from '@storybook/react-vite'
import { MemoryRouter } from 'react-router'

import { EditorialBoardNextStep } from '~/components/editorial-board-next-step'
import { MailHyperlink } from '~/components/mail-hyperlink'
import { NextStep } from '~/components/next-step'
import { NextStepHeading } from '~/components/next-step-heading'
import { NextStepLink } from '~/components/next-step-link'
import { NextStepText } from '~/components/next-step-text'

import { NextSteps } from './_component'

const meta: Meta<typeof NextSteps> = {
  argTypes: {
    element: {
      control: 'inline-radio',
      options: ['div', 'aside'],
    },
  },
  component: NextSteps,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  parameters: {
    layout: 'padded',
  },
  tags: ['autodocs'],
  title: 'Components/NextSteps',
}

export default meta
type Story = StoryObj<typeof meta>

/**
 * Two ways on of equal weight, as under an article (12a).
 */
export const Playground: Story = {
  args: {
    children: (
      <>
        <EditorialBoardNextStep />
        <NextStep>
          <NextStepHeading>Podpořte nás</NextStepHeading>
          <NextStepText>
            I díky darům tiskneme Vedneměsíčník a&nbsp;provozujeme web.
          </NextStepText>
          <NextStepLink to={'/donate'}>Darovat</NextStepLink>
        </NextStep>
      </>
    ),
    element: 'aside',
  },
}

/**
 * A lone way on keeps the first column, the line the whole width (15a).
 */
export const Lone: Story = {
  args: {
    children: <EditorialBoardNextStep />,
    element: 'aside',
  },
}

/**
 * A way on that leads to an address in its sentence has no button (15c).
 */
export const WithAddress: Story = {
  args: {
    children: (
      <>
        <NextStep>
          <NextStepHeading>Členství ve spolku</NextStepHeading>
          <NextStepText>
            Chcete se stát členem? Napište nám na{' '}
            <MailHyperlink address={'clenstvi@vednemesicnik.test'}>
              clenstvi@vednemesicnik.test
            </MailHyperlink>
            .
          </NextStepText>
        </NextStep>
        <NextStep>
          <NextStepHeading>Podpořte nás</NextStepHeading>
          <NextStepText>
            Dary a dotace nám pomáhají platit tisk časopisu a provoz webu.
          </NextStepText>
          <NextStepLink to={'/donate'}>Darovat</NextStepLink>
        </NextStep>
      </>
    ),
  },
}
