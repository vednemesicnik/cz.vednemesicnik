import * as assert from 'remix/assert'
import { css } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Button } from './component.tsx'

describe('Button', () => {
  it('draws a medium solid primary of type button', async () => {
    let html = await renderToString(<Button>Uložit</Button>)
    assert.match(
      html,
      /<button data-size="md" data-tone="primary" data-variant="solid" type="button" class="rmxc-[^"]+">Uložit<\/button>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('draws its look with its own style, not the stylesheet', async () => {
    let html = await renderToString(<Button>Uložit</Button>)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&\[data-variant="outline"\]/)
  })

  it('stands off the tint of a Callout, of a SelectionBar and of what just changed', async () => {
    let html = await renderToString(<Button variant="outline">Upravit</Button>)
    let tints = '\\[data-callout\\], \\[data-changed\\], \\[data-selection-bar\\]'
    let onTint = `:is\\(${tints}\\) &\\[data-variant="outline"\\]`
    assert.match(html, new RegExp(`${onTint} \\{\\s*background-color: var\\(--bg-primary\\)`))
    assert.match(
      html,
      new RegExp(
        `${onTint}\\[data-tone="neutral"\\] \\{\\s*border-color: var\\(--border-on-tint\\)`,
      ),
    )
  })

  it('adds the size and the full width', async () => {
    let small = await renderToString(
      <Button size="sm" tone="danger" type="submit">
        Odebrat
      </Button>,
    )
    assert.match(small, /data-size="sm" data-tone="danger" data-variant="solid" type="submit"/)

    let large = await renderToString(
      <Button isFullWidth size="lg" variant="outline">
        Poslat
      </Button>,
    )
    assert.match(
      large,
      /data-full-width="" data-size="lg" data-tone="neutral" data-variant="outline"/,
    )
  })

  it('keeps a mix of its caller beside its style', async () => {
    let html = await renderToString(
      <Button mix={css({ marginTop: '8px' })} variant="ghost">
        Zpět
      </Button>,
    )
    assert.match(html, /<button [^>]*class="rmxc-[^" ]+ rmxc-[^" ]+">Zpět/)
  })

  it('waits with the spinner and the pending label, locked', async () => {
    let html = await renderToString(
      <Button isPending pendingLabel="Ukládá se…" type="submit">
        Uložit
      </Button>,
    )
    assert.match(html, /<button [^>]*disabled type="submit"/)
    assert.match(
      html,
      /><span aria-hidden="true" data-spinner="" class="rmxc-[^"]+"><\/span>Ukládá se…<\/button>/,
    )
    assert.doesNotMatch(html, /Uložit/)
  })

  it('keeps its label through the wait where the pending one would widen it', async () => {
    let html = await renderToString(
      <Button isLabelKept isPending pendingLabel="Adresa se ověřuje…" type="submit">
        Přidat
      </Button>,
    )
    assert.match(html, /<button [^>]*data-label-kept=""[^>]*disabled/)
    assert.match(html, /data-spinner=""[^>]*><\/span>Přidat<\/button>/)

    let ready = await renderToString(<Button isLabelKept>Přidat</Button>)
    assert.doesNotMatch(ready, /<button [^>]*data-label-kept/)
  })

  it('is locked without a spinner when only disabled', async () => {
    let html = await renderToString(
      <Button disabled size="sm" variant="ghost">
        Zpět
      </Button>,
    )
    assert.match(html, /disabled/)
    assert.doesNotMatch(html, /data-spinner/)
    assert.match(html, />Zpět<\/button>/)
  })

  it('passes the attributes of a `<button>` through', async () => {
    let html = await renderToString(
      <Button
        aria-describedby="about"
        data-own-wait
        name="isAdmin"
        type="submit"
        value="1"
        variant="outline"
      >
        Nastavit
      </Button>,
    )
    assert.match(html, /aria-describedby="about"/)
    assert.match(html, /data-own-wait/)
    assert.match(html, /name="isAdmin"/)
    assert.match(html, /value="1"/)
  })
})
