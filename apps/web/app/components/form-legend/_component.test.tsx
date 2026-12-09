// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'

import { FormLegend } from './_component'

afterEach(() => {
  cleanup()
})

// The text a screen reader reaches: everything but what is aria-hidden.
const spokenText = (element: Element): string =>
  [...element.childNodes]
    .map((node) => {
      if (node.nodeType === node.TEXT_NODE) return node.textContent ?? ''
      if (!(node instanceof Element)) return ''
      if (node.getAttribute('aria-hidden') === 'true') return ''
      return spokenText(node)
    })
    .join('')

describe('FormLegend', () => {
  test('shows the sentence with the asterisk', () => {
    const { container } = render(<FormLegend />)

    expect(container.querySelector('p')?.textContent).toBe(
      'Pole označená *hvězdičkou jsou povinná.',
    )
    expect(screen.getByText('*')).toBeTruthy()
  })

  test('hides the asterisk from readers, not the sentence', () => {
    const { container } = render(<FormLegend />)
    const paragraph = container.querySelector('p')

    expect(paragraph?.getAttribute('aria-hidden')).toBeNull()
    expect(screen.getByText('*').getAttribute('aria-hidden')).toBe('true')
  })

  test('a reader hears „hvězdičkou“ in place of the asterisk', () => {
    const { container } = render(<FormLegend />)
    const paragraph = container.querySelector('p')

    expect(paragraph && spokenText(paragraph)).toBe(
      'Pole označená hvězdičkou jsou povinná.',
    )
  })
})
