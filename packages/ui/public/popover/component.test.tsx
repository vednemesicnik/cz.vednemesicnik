import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ActionMenu } from '../action-menu/component.tsx'
import { FieldTextarea } from '../field-textarea/component.tsx'
import { Field } from '../field/component.tsx'
import { PopoverActions } from '../popover-actions/component.tsx'
import { PopoverClose } from '../popover-close/component.tsx'
import { PopoverPanel } from '../popover-panel/component.tsx'
import { PopoverTitle } from '../popover-title/component.tsx'
import { PopoverTrigger } from '../popover-trigger/component.tsx'
import { Popover } from './component.tsx'

function note(id?: string) {
  return (
    <Popover id={id}>
      <PopoverTrigger>Upravit poznámku</PopoverTrigger>
      <PopoverPanel>
        <PopoverTitle>Interní poznámka</PopoverTitle>
        <Field>
          <FieldTextarea name="note" />
        </Field>
        <PopoverActions>
          <PopoverClose>Hotovo</PopoverClose>
        </PopoverActions>
      </PopoverPanel>
    </Popover>
  )
}

describe('Popover', () => {
  it('is opened and shut by the browser, a dialog named by its title', async () => {
    let html = await renderToString(note('note-14'))
    assert.match(
      html,
      /<button (?=[^>]*data-popover-trigger="")(?=[^>]*data-variant="outline")(?=[^>]*popovertarget="note-14")(?=[^>]*type="button")/,
    )
    assert.match(
      html,
      /<div (?=[^>]*aria-labelledby="note-14-title")(?=[^>]*id="note-14")(?=[^>]*popover="auto")(?=[^>]*role="dialog")/,
    )
    assert.match(html, /<h2 id="note-14-title"[^>]*>Interní poznámka<\/h2>/)
    assert.match(
      html,
      /<button (?=[^>]*data-size="sm")(?=[^>]*popovertarget="note-14")(?=[^>]*popovertargetaction="hide")[^>]*>Hotovo/,
    )
  })

  it('ties the panel to its trigger, and two panels each to its own', async () => {
    let html = await renderToString(
      <div>
        {note()}
        {note()}
      </div>,
    )
    let anchors = [...html.matchAll(/style="anchor-name: (--[\w-]+)/g)].map((match) => match[1])
    let positions = [...html.matchAll(/--vdm-popover-trigger: (--[\w-]+)/g)].map(
      (match) => match[1],
    )
    assert.equal(new Set(anchors).size, 2)
    assert.deepEqual(positions, anchors)
    assert.match(
      html,
      /&:has\(\[data-popover-trigger\]\) \{\s*--vdm-popover-anchor: var\(--vdm-popover-trigger\)/,
    )
  })

  it('hangs under what opens it from outside where it has no trigger of its own', async () => {
    let html = await renderToString(
      <div>
        <ActionMenu items={[{ label: 'Upravit', popoverId: 'note-14' }]} label="Další akce" />
        <Popover id="note-14">
          <PopoverPanel>
            <PopoverTitle>Interní poznámka</PopoverTitle>
          </PopoverPanel>
        </Popover>
      </div>,
    )
    assert.match(html, /<summary [^>]*style="anchor-name: --[\w-]+, --vdm-popover-note-14;?"/)
    assert.match(html, /--vdm-popover-outside: --vdm-popover-note-14/)
    assert.match(html, /--vdm-popover-anchor: var\(--vdm-popover-outside\)/)
  })

  it('leaves the place to a browser without anchors and is a sheet on a phone', async () => {
    let html = await renderToString(note())
    assert.match(
      html,
      /@supports \(position-area: bottom\) \{[^@]*inset: auto;[^@]*position-area: bottom/,
    )
    assert.match(
      html,
      /@media \(max-width: 639\.98px\) \{[^@]*inset: auto 0 0 0;[^@]*safe-area-inset-bottom/,
    )
    /* `display` on the element itself would show a closed panel. */
    assert.match(html, /&:popover-open \{\s*display: flex/)
  })

  it('gives a text in it four lines', async () => {
    let html = await renderToString(note())
    assert.match(html, /\[data-popover-panel\] & \{[^}]*height: calc\(4lh \+ 22px\)/)
  })
})
