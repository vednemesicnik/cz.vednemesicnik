import type { Handle, SerializableProps } from 'remix/component'
import { attrs, clientEntry, css, on } from 'remix/component'

import type { BillingParty } from '../../../domain/invoice.ts'
import type { RegistryLookup, RegistryNote } from '../../../domain/public/registry.ts'
import {
  fillFromRegistry,
  isWellFormedIco,
  LOOKUP_REGISTRY_INTENT,
  normalizeIco,
  registryNote,
} from '../../../domain/public/registry.ts'
import { secondaryButton } from '../../../ui/public/button.ts'
import { focusRing } from '../../../ui/public/focus.ts'
import { inputStyle } from '../../../ui/public/input-style.ts'
import { watchRedraw } from '../../../ui/public/server-redraw.ts'
import { beginWaiting } from '../../public/waiting.ts'

/**
 * The customer's billing block — name, IČO, DIČ and address — with *Načíst z ARES* beside the
 * IČO (`9c/5`).
 *
 * An island because the lookup writes into the fields beside the button, which a plain form
 * can only do by a round trip. Without JavaScript that round trip is what happens: the button
 * is an ordinary submit, and the controller asks the register and draws the same sentences.
 *
 * ## Only a press asks the register
 *
 * Never typing, never leaving the field, never opening the form — each lookup is a query to a
 * public service, and it is asked by whoever wants the answer. A press while one is out is
 * dropped, and the button has no waiting state: the wait is the Odběratel block's line.
 *
 * ## Typing wins
 *
 * *„Ruční přepsání má vždy přednost"* twice over: what somebody changes after a fill stays as
 * they typed it, which the fields do by being theirs; and an answer that lands after anything
 * was typed into the block since the press is not written at all, sentence included. An IČO
 * change puts away whatever the last answer said, because it no longer speaks of the value in
 * the field.
 */

/** The field names, in the order the form draws them. */
type PartyField = keyof BillingParty

interface BillingPartyProps extends SerializableProps {
  /** The id of the field the caret is owed, when a refused act named one of these. */
  autofocusId?: string
  errors: Partial<Record<PartyField, string>>
  /** The `<datalist>` of stored customers' names, which the page draws beside the block. */
  listId: string
  /** `routes.registry.lookup` — the island cannot import the route map. */
  lookupHref: string
  /** What the last answer said, when the page is a round trip's answer to *Načíst z ARES*. */
  note?: RegistryNote
  values: BillingParty
}

/**
 * The address `app/ui/waiting-line` is drawn under, above the block.
 *
 * A literal on both sides, for the reason `WaitingLine` gives for its own attributes: the page
 * draws the line from a `.tsx` this module cannot import.
 */
const WAITING_LINE = 'billing-party'

/**
 * Past the server's own four seconds, so it is the server that says *nepodařilo se načíst*
 * and this only catches a request that never came back at all.
 */
const LOOKUP_TIMEOUT_MS = 10_000

/* The shapes of `Field` and `gridStyle` in `app/ui/field.tsx`, which this module cannot reach:
   the six inputs have to look exactly like the ones around them. */
const fieldStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5px',
  minWidth: 0,
})

const pairStyle = css({
  display: 'grid',
  gap: '12px',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
})

/* The sentence sits 5 px under the IČO row, as `5a` sets the note under the picker. */
const pairGroupStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5px',
})

/* `1fr auto`, as `9c/5` draws the IČO with its button. */
const icoRowStyle = css({
  alignItems: 'center',
  display: 'grid',
  gap: '8px',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
})

const labelStyle = css({
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

const requiredStyle = css({ color: 'var(--color-accent-2)' })

const errorStyle = css({
  color: 'var(--color-danger-ink)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

/*
 * The frame of the answer, on the IČO alone (`9c/5`): green for found, amber for a register that
 * did not answer, nothing for *nenalezeno*. One block for every state, because each `css()`
 * block is its own cascade layer and a second one could not be outranked by specificity. The
 * focus ring keeps the accent — somebody typing is being told about the field, not the answer.
 */
const icoAnswerStyle = css({
  '&[data-registry-answer^="found"]:not(:focus)': {
    borderColor: 'var(--color-ok-line)',
    boxShadow: '0 0 0 3px color-mix(in srgb, var(--color-ok-line) 12%, transparent)',
  },
  '&[data-registry-answer="unreachable"]:not(:focus)': {
    borderColor: 'var(--color-warn-line)',
    boxShadow: '0 0 0 3px color-mix(in srgb, var(--color-warn-line) 12%, transparent)',
  },
})

/* The hint's voice for the idle sentence and *nenalezeno*; the two answers from the register
   that carry a frame take its ink. */
const sentenceStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
  margin: 0,

  '&[data-registry-answer^="found"]': { color: 'var(--color-ok-ink)' },
  '&[data-registry-answer="unreachable"]': { color: 'var(--color-warn-ink)' },
})

/* An act inside a sentence: underlined in the sentence's own ink — `Základ a vstupy → 01 · Odkaz a
   akční slovo`. A button, because without JavaScript it has to submit the form. */
const retryStyle = css({
  background: 'none',
  border: 0,
  borderRadius: 'var(--radius-sm)',
  color: 'inherit',
  cursor: 'pointer',
  font: 'inherit',
  padding: 0,
  textDecoration: 'underline',

  ...focusRing,
})

const HINT =
  'Načtení z ARES přepíše název, adresu a DIČ — i dosud vyplněné údaje. Pokud ARES DIČ nevrátí, dosavadní DIČ se smaže.'

const MANUAL_FALLBACK = 'Údaje odběratele lze doplnit ručně a fakturu uložit i bez ARES.'

const NOTES: Record<RegistryNote, string> = {
  found: 'Název, adresa a DIČ načteny z ARES.',
  'found-tax-number-removed':
    'Název a adresa načteny z ARES. Dosavadní DIČ bylo odstraněno — ARES ho neposkytl.',
  'found-without-tax-number': 'Název a adresa načteny z ARES. DIČ nevyplněno — ARES ho neposkytl.',
  'not-found': `Zkontrolujte IČO — ARES ho nezná. ${MANUAL_FALLBACK}`,
  unreachable: `Údaje z ARES se nepodařilo načíst. ${MANUAL_FALLBACK}`,
}

/** What a found party writes, the IČO aside — it is the value that was asked about. */
const FILLED_FIELDS: readonly PartyField[] = ['name', 'taxNumber', 'street', 'zip', 'city']

function fieldId(field: PartyField): string {
  return `field-customer-${field}`
}

export const BillingPartyIsland = clientEntry(
  import.meta.url,
  function BillingPartyIsland(handle: Handle<BillingPartyProps>) {
    let party: BillingParty = { ...handle.props.values }
    let errors: Partial<Record<PartyField, string>> = { ...handle.props.errors }
    let note: RegistryNote | undefined = handle.props.note

    let isRedrawn = watchRedraw(handle.props.values)

    /** The lookup in the air, and whether anything was typed into the block since its press. */
    let pending: { isStale: boolean } | null = null

    function edit(field: PartyField, value: string): void {
      party = { ...party, [field]: value }

      // The field's loud phase ends at the first change of its value (`Chybový stav pole`).
      if (errors[field] !== undefined) errors = { ...errors, [field]: undefined }
      if (field === 'identificationNumber') note = undefined
      if (pending !== null) pending.isStale = true
    }

    function lookUp(event: MouseEvent & { currentTarget: HTMLButtonElement }): void {
      if (pending !== null) {
        event.preventDefault()
        return
      }

      // Let the round trip have it: the controller refuses it at the field with the sentence
      // saving would give, and nothing is sent to the register.
      if (!isWellFormedIco(party.identificationNumber)) return

      event.preventDefault()

      let button = event.currentTarget
      let asked = { isStale: false }
      pending = asked
      // Not a submission: *Uložit* pressed while the register is being asked still saves.
      let endWaiting = beginWaiting(WAITING_LINE, { holdsSubmissions: false })

      let url = `${handle.props.lookupHref}?ico=${encodeURIComponent(normalizeIco(party.identificationNumber))}`

      /*
       * `manual`, because an expired session answers with a redirect to sign-in, and a followed
       * redirect ends in a page that reports `ok`. Declining to follow leaves that case its own
       * shape, and the press is handed back to the form: the round trip is what takes somebody
       * to sign in and back.
       */
      fetch(url, {
        headers: { Accept: 'application/json' },
        redirect: 'manual',
        signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
      })
        .then(async (response): Promise<RegistryLookup | null> => {
          if (response.type === 'opaqueredirect') return null
          if (!response.ok) return { status: 'unreachable' }
          return (await response.json()) as RegistryLookup
        })
        .catch((): RegistryLookup => ({ status: 'unreachable' }))
        .then((lookup) => {
          endWaiting()
          pending = null

          if (lookup === null) {
            button.form?.requestSubmit(button)
            return
          }
          if (asked.isStale) return

          note = registryNote(lookup, party.taxNumber)
          if (lookup.status !== 'found') {
            handle.update()
            return
          }

          let before = party
          party = fillFromRegistry(party, lookup.party)
          let changed = FILLED_FIELDS.filter((field) => party[field] !== before[field])

          /*
           * A fill is a change of each value it writes, and the page hears of a change through
           * `input`: the band above the form takes a field's bullet on it, and each field's own
           * loud error ends on it (`Chybový stav pole`). Dispatched once the new values are on
           * the inputs, so the handlers read what the register sent. Never on the IČO, whose
           * change would put away the answer that just landed.
           */
          handle.update().then(() => {
            for (let field of changed) {
              document
                .getElementById(fieldId(field))
                ?.dispatchEvent(new Event('input', { bubbles: true }))
            }
          })
        })
    }

    function label(text: string, isRequired = false) {
      return (
        <span mix={labelStyle}>
          {text}
          {isRequired ? <span mix={requiredStyle}> *</span> : null}
        </span>
      )
    }

    function error(field: PartyField) {
      let message = errors[field]
      if (message === undefined) return null

      return (
        <span id={`${fieldId(field)}-error`} mix={errorStyle}>
          {message}
        </span>
      )
    }

    /* `Field`'s input, with the handler `Field` cannot take. */
    function input(field: PartyField, options: { isNumeric?: boolean } = {}) {
      let message = errors[field]

      return (
        <input
          aria-describedby={message === undefined ? undefined : `${fieldId(field)}-error`}
          aria-invalid={message === undefined ? undefined : 'true'}
          autofocus={handle.props.autofocusId === fieldId(field)}
          class={options.isNumeric === true ? 'num' : undefined}
          id={fieldId(field)}
          mix={[
            inputStyle,
            on('input', (event) => {
              edit(field, event.currentTarget.value)
              handle.update()
            }),
          ]}
          name={`customer.${field}`}
          type="text"
          value={party[field]}
        />
      )
    }

    function lookupButton(text: string, style: typeof retryStyle | typeof secondaryButton) {
      /*
       * `formnovalidate` for the reason *Načíst* at the picker has it: this writes nothing, and
       * the native check would refuse the press on behalf of an empty `Název / jméno` — the very
       * field the answer is about to fill.
       */
      return (
        <button
          formnovalidate
          mix={[style, on('click', lookUp)]}
          name="intent"
          type="submit"
          value={LOOKUP_REGISTRY_INTENT}
        >
          {text}
        </button>
      )
    }

    return () => {
      if (isRedrawn(handle.props.values)) {
        party = { ...handle.props.values }
        errors = { ...handle.props.errors }
        note = handle.props.note
        // An answer still out was asked about fields that are no longer on screen.
        if (pending !== null) pending.isStale = true
      }

      let nameError = errors.name

      return (
        <>
          <label for={fieldId('name')} mix={fieldStyle}>
            {label('Název / jméno', true)}
            {/* `list` through `attrs()`, for the reason `Field` gives. */}
            <input
              aria-describedby={nameError === undefined ? undefined : `${fieldId('name')}-error`}
              aria-invalid={nameError === undefined ? undefined : 'true'}
              autocomplete="off"
              autofocus={handle.props.autofocusId === fieldId('name')}
              id={fieldId('name')}
              mix={[
                inputStyle,
                attrs({ list: handle.props.listId }),
                on('input', (event) => {
                  edit('name', event.currentTarget.value)
                  handle.update()
                }),
              ]}
              name="customer.name"
              required
              type="text"
              value={party.name}
            />
            {error('name')}
          </label>

          {/*
            Its own row rather than a column beside the DIČ: the button takes its width from the
            field, and in a pair the eight digits would get a quarter of the page where the form
            turns two-column (`9c/5`, 17 Sep 2026).
          */}
          <div mix={pairGroupStyle}>
            <div mix={fieldStyle}>
              <label for={fieldId('identificationNumber')} mix={labelStyle}>
                IČO
              </label>
              <div mix={icoRowStyle}>
                <input
                  aria-describedby={
                    errors.identificationNumber === undefined
                      ? 'registry-answer'
                      : `${fieldId('identificationNumber')}-error`
                  }
                  aria-invalid={errors.identificationNumber === undefined ? undefined : 'true'}
                  autofocus={handle.props.autofocusId === fieldId('identificationNumber')}
                  class="num"
                  data-registry-answer={note}
                  id={fieldId('identificationNumber')}
                  mix={[
                    inputStyle,
                    icoAnswerStyle,
                    on('input', (event) => {
                      edit('identificationNumber', event.currentTarget.value)
                      handle.update()
                    }),
                  ]}
                  name="customer.identificationNumber"
                  type="text"
                  value={party.identificationNumber}
                />
                {lookupButton('Načíst z ARES', secondaryButton)}
              </div>
              {error('identificationNumber')}
            </div>

            {/*
              One place for the idle hint and every answer, right under the IČO row and across the
              whole block (`9c/5`): they speak of the IČO, and *Dosavadní DIČ bylo odstraněno*
              then stands above the field it is about. Polite, because an answer lands seconds
              after the press, where somebody reading the page would otherwise never hear it did.
            */}
            <p
              aria-live="polite"
              data-registry-answer={note}
              id="registry-answer"
              mix={sentenceStyle}
            >
              {note === undefined ? HINT : NOTES[note]}
              {note === 'unreachable' ? <> {lookupButton('Zkusit znovu', retryStyle)}</> : null}
            </p>
          </div>

          <div mix={pairStyle}>
            <label for={fieldId('taxNumber')} mix={fieldStyle}>
              {label('DIČ')}
              {input('taxNumber', { isNumeric: true })}
            </label>
          </div>

          <label for={fieldId('street')} mix={fieldStyle}>
            {label('Ulice a číslo')}
            {input('street')}
            {error('street')}
          </label>

          <div mix={pairStyle}>
            <label for={fieldId('zip')} mix={fieldStyle}>
              {label('PSČ')}
              {input('zip', { isNumeric: true })}
              {error('zip')}
            </label>
            <label for={fieldId('city')} mix={fieldStyle}>
              {label('Obec')}
              {input('city')}
              {error('city')}
            </label>
          </div>
        </>
      )
    }
  },
)
