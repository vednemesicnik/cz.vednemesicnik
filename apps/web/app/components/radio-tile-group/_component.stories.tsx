// noinspection JSUnusedGlobalSymbols

import type { Meta, StoryObj } from '@storybook/react-vite'

import { RadioGroup } from '~/components/radio-group'
import { RadioTile } from '~/components/radio-tile'
import { VisuallyHidden } from '~/components/visually-hidden'

import { RadioTileGroup } from './_component'

const meta: Meta<typeof RadioTileGroup> = {
  component: RadioTileGroup,
  decorators: [
    (Story) => (
      <RadioGroup>
        <legend>
          <VisuallyHidden>Rychlá volba</VisuallyHidden>
        </legend>
        <Story />
      </RadioGroup>
    ),
  ],
  parameters: {
    layout: 'padded',
  },
  tags: ['autodocs'],
  title: 'Components/RadioTileGroup',
}

export default meta
type Story = StoryObj<typeof meta>

/**
 * The amounts on the donate page, one of them chosen (15f).
 */
export const Playground: Story = {
  args: {
    children: (
      <>
        <RadioTile name={'amount'} value={150}>
          150 Kč
        </RadioTile>
        <RadioTile defaultChecked={true} name={'amount'} value={300}>
          300 Kč
        </RadioTile>
        <RadioTile name={'amount'} value={600}>
          600 Kč
        </RadioTile>
        <RadioTile name={'amount'} value={1200}>
          1 200 Kč
        </RadioTile>
      </>
    ),
  },
}
