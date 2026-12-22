// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'

import type { AuthorDeleteBlock } from '~/utils/author-references/get-author-delete-block'

import { AuthorDeleteBlockedDialog } from './_component'

const originalShowModal = HTMLDialogElement.prototype.showModal

beforeEach(() => {
  // jsdom opens no modal dialogs.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true
  }
})

afterEach(() => {
  cleanup()
  HTMLDialogElement.prototype.showModal = originalShowModal
})

const block: AuthorDeleteBlock = {
  account: 'deletable',
  contentCounts: {
    articleCategories: 0,
    articles: 2,
    articleTags: 0,
    issues: 0,
    podcastEpisodes: 0,
    podcasts: 0,
  },
  deletable: false,
  hasApprovals: true,
  hasHistory: true,
  isOnRoster: false,
}

const renderDialog = (isOnRoster: boolean) =>
  render(
    <MemoryRouter>
      <AuthorDeleteBlockedDialog
        block={{ ...block, isOnRoster }}
        contentHref={'/administration/authors/author#content'}
        name={'Jana Nová'}
        onClose={() => {}}
      />
    </MemoryRouter>,
  )

describe('AuthorDeleteBlockedDialog', () => {
  test('names only the roster for an author on it, whatever else holds them', () => {
    renderDialog(true)

    expect(screen.getByText(/v soupisce redakce/)).toBeTruthy()
    expect(screen.queryByText(/Autor je uveden/)).toBeNull()
    expect(screen.queryByText(/účet/)).toBeNull()
    expect(screen.queryByText('Zobrazit obsah')).toBeNull()
  })

  test('names the content and leads to it for an author the roster does not have', () => {
    renderDialog(false)

    expect(screen.queryByText(/v soupisce redakce/)).toBeNull()
    expect(screen.getByText(/Autor je uveden/)).toBeTruthy()
    expect(screen.getByText('Zobrazit obsah')).toBeTruthy()
  })
})
