// noinspection JSUnusedGlobalSymbols

import type { Meta, StoryObj } from '@storybook/react-vite'

import { PageHeroEyebrow } from '~/components/page-hero-eyebrow'
import { PageHeroHeadline } from '~/components/page-hero-headline'
import { PageHeroSubheadline } from '~/components/page-hero-subheadline'

import { PageHero } from './_component'

const meta: Meta<typeof PageHero> = {
  component: PageHero,
  parameters: {
    layout: 'fullscreen',
  },
  tags: ['autodocs'],
  title: 'Components/PageHero',
}

export default meta
type Story = StoryObj<typeof meta>

/**
 * The donate page's band with all its parts (15f).
 */
export const Playground: Story = {
  args: {
    children: (
      <>
        <PageHeroEyebrow>Staňte se podporovatelem</PageHeroEyebrow>
        <PageHeroHeadline>Dobré nápady si zaslouží prostor</PageHeroHeadline>
        <PageHeroSubheadline>
          Díky darům můžeme vydávat Vedneměsíčník a provozovat web, a dávat tak
          studentům prostor psát, tvořit a být slyšet.
        </PageHeroSubheadline>
      </>
    ),
  },
}
