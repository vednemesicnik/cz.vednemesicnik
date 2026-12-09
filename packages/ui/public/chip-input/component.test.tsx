import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ChipInputBox } from '../chip-input-box/component.tsx'
import { ChipInputEmpty } from '../chip-input-empty/component.tsx'
import { ChipInputListbox } from '../chip-input-listbox/component.tsx'
import { ChipInputOption } from '../chip-input-option/component.tsx'
import { ChipInputText } from '../chip-input-text/component.tsx'
import { Field } from '../field/component.tsx'
import { FieldLabel } from '../field-label/component.tsx'
import { ChipInput } from './component.tsx'

function picker(props: { activeIndex?: number | null; error?: string; isOpen?: boolean }) {
  return (
    <Field error={props.error} id="invitees" isRequired>
      <FieldLabel>Lidé a skupiny</FieldLabel>
      <ChipInput activeIndex={props.activeIndex} isOpen={props.isOpen}>
        <ChipInputBox>
          <ChipInputText name="typed" />
        </ChipInputBox>
        <ChipInputListbox>
          <ChipInputOption index={0}>Zdeněk Redl</ChipInputOption>
          <ChipInputOption index={1} isCreate>
            Pozvat ondra@external.test
          </ChipInputOption>
        </ChipInputListbox>
      </ChipInput>
    </Field>
  )
}

describe('ChipInput', () => {
  it('pairs the text box with the field’s label and its hidden suggestions', async () => {
    let html = await renderToString(picker({}))
    assert.match(html, /<label data-field-label="" for="invitees"/)
    let listboxId = /<ul data-chip-input-listbox="" hidden id="([^"]+)"/.exec(html)?.[1]
    assert.ok(listboxId)
    assert.match(
      html,
      new RegExp(
        `<input autocomplete="off" name="typed" aria-autocomplete="list" aria-controls="${listboxId}" aria-expanded="false" aria-required="true" data-chip-input-text="" id="invitees"[^>]*role="combobox" type="text"`,
      ),
    )
    assert.doesNotMatch(html, /aria-activedescendant/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('names the option the keyboard stands on while the suggestions are open', async () => {
    let html = await renderToString(picker({ activeIndex: 1, isOpen: true }))
    let listboxId = /<ul data-chip-input-listbox="" id="([^"]+)"/.exec(html)?.[1]
    assert.ok(listboxId)
    assert.match(html, new RegExp(`aria-activedescendant="${listboxId}-1"`))
    assert.match(html, /aria-expanded="true"/)
    assert.match(
      html,
      new RegExp(
        `<li aria-selected="false" data-chip-input-option="" id="${listboxId}-0" role="option" class="rmxc-[^"]+">Zdeněk Redl</li>`,
      ),
    )
    assert.match(
      html,
      new RegExp(
        `<li aria-selected="true" data-chip-input-option="" data-create="" id="${listboxId}-1"`,
      ),
    )
  })

  it('is invalid with the field’s error, which describes it', async () => {
    let html = await renderToString(picker({ error: 'Chyba' }))
    assert.match(html, /aria-describedby="invitees-error"[^>]*aria-invalid="true"/)
  })

  it('says it found nothing without offering it as an option', async () => {
    let html = await renderToString(
      <ChipInput isOpen>
        <ChipInputListbox>
          <ChipInputEmpty>Nic</ChipInputEmpty>
        </ChipInputListbox>
      </ChipInput>,
    )
    assert.match(
      html,
      /<li data-chip-input-empty="" role="presentation" class="rmxc-[^"]+">Nic<\/li>/,
    )
  })
})
