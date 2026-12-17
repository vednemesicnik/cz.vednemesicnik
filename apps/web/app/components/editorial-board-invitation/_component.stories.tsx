// noinspection JSUnusedGlobalSymbols

import type { Meta, StoryObj } from '@storybook/react-vite'
import { MemoryRouter } from 'react-router'

import { EditorialBoardInvitation } from './_component'

const meta: Meta<typeof EditorialBoardInvitation> = {
  component: EditorialBoardInvitation,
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
  title: 'Components/EditorialBoardInvitation',
}

export default meta
type Story = StoryObj<typeof meta>

/**
 * The invitation at the end of an article and of the editorial-board page.
 */
export const Playground: Story = {}
