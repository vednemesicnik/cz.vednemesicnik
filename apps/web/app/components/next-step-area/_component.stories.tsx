// noinspection JSUnusedGlobalSymbols

import type { Meta, StoryObj } from '@storybook/react-vite'
import { MemoryRouter } from 'react-router'

import { MailHyperlink } from '~/components/mail-hyperlink'
import { NextStepAreaHeading } from '~/components/next-step-area-heading'
import { NextStepAreaLink } from '~/components/next-step-area-link'
import { NextStepAreaText } from '~/components/next-step-area-text'
import { NextStepAreas } from '~/components/next-step-areas'

import { NextStepArea } from './_component'

const meta: Meta<typeof NextStepArea> = {
  argTypes: {
    element: {
      control: 'inline-radio',
      options: ['section', 'aside'],
    },
  },
  component: NextStepArea,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <NextStepAreas>
          <Story />
        </NextStepAreas>
      </MemoryRouter>
    ),
  ],
  parameters: {
    layout: 'padded',
  },
  tags: ['autodocs'],
  title: 'Components/NextStepArea',
}

export default meta
type Story = StoryObj<typeof meta>

/**
 * An area with a link, in the first column of its grid.
 */
export const Playground: Story = {
  args: {
    children: (
      <>
        <NextStepAreaHeading>Přidejte se k redakci</NextStepAreaHeading>
        <NextStepAreaText>
          Chcete s námi psát, fotit nebo se zapojit jinak?
        </NextStepAreaText>
        <NextStepAreaLink
          to={'https://zadosti.vednemesicnik.cz/form/enrolment'}
        >
          Vyplnit přihlášku
        </NextStepAreaLink>
      </>
    ),
    element: 'aside',
  },
}

/**
 * An area whose way on is an address in its sentence (15c).
 */
export const WithAddress: Story = {
  args: {
    children: (
      <>
        <NextStepAreaHeading>Členství ve spolku</NextStepAreaHeading>
        <NextStepAreaText>
          Chcete se stát členem? Napište nám na{' '}
          <MailHyperlink address={'clenstvi@vednemesicnik.test'}>
            clenstvi@vednemesicnik.test
          </MailHyperlink>
          .
        </NextStepAreaText>
      </>
    ),
  },
}
