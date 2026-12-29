import type { Handle } from 'remix/component'
import { clientEntry, css, on } from 'remix/component'

import { Button } from '../../public/button/component.tsx'
import { FieldInput } from '../../public/field-input/component.tsx'
import { FieldLabel } from '../../public/field-label/component.tsx'
import { FieldSelect } from '../../public/field-select/component.tsx'
import { Field } from '../../public/field/component.tsx'
import { RollingNumber } from '../../public/rolling-number/component.tsx'

const LOCALES = [
  { label: 'Čeština (cs-CZ)', value: 'cs-CZ' },
  { label: 'Slovenština (sk-SK)', value: 'sk-SK' },
  { label: 'Angličtina, USA (en-US)', value: 'en-US' },
  { label: 'Angličtina, Indie (en-IN)', value: 'en-IN' },
  { label: 'Němčina (de-DE)', value: 'de-DE' },
  { label: 'Němčina, Švýcarsko (de-CH)', value: 'de-CH' },
  { label: 'Francouzština (fr-FR)', value: 'fr-FR' },
  { label: 'Španělština (es-ES)', value: 'es-ES' },
]

type Format = { label: string; options: Intl.NumberFormatOptions; value: string }

const FORMATS: Format[] = [
  {
    label: 'Koruny',
    options: { currency: 'CZK', maximumFractionDigits: 0, style: 'currency' },
    value: 'czk',
  },
  { label: 'Eura s centy', options: { currency: 'EUR', style: 'currency' }, value: 'eur' },
  { label: 'Číslo', options: {}, value: 'number' },
  {
    label: 'Dvě desetinná místa',
    options: { maximumFractionDigits: 2, minimumFractionDigits: 2 },
    value: 'decimal',
  },
  { label: 'Procenta (1 = 100 %)', options: { style: 'percent' }, value: 'percent' },
]

/* The amounts the donation page offers, then the changes a counter meets one by one. */
const PRESETS = [150, 300, 600, 1200, 999, 1299, 0]
const STEPS = [
  { label: '−1', step: -1 },
  { label: '+1', step: 1 },
]

const demoStyle = css({ display: 'grid', gap: '32px' })

/* The size the number is drawn at on a page where it leads. */
const stageStyle = css({
  alignItems: 'center',
  background: 'var(--bg-secondary)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  display: 'flex',
  fontSize: 'var(--font-size-5xl)',
  fontWeight: 'var(--font-weight-semibold)',
  justifyContent: 'center',
  lineHeight: 1.2,
  minHeight: '180px',
  overflow: 'hidden',
})

const fieldsStyle = css({
  alignItems: 'start',
  display: 'grid',
  gap: '20px',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))',
})

const presetsStyle = css({ display: 'flex', flexWrap: 'wrap', gap: '8px' })

/** `RollingNumber` with its value, language and format to change. */
export const RollingNumberDemo = clientEntry(
  import.meta.url,
  function RollingNumberDemo(handle: Handle) {
    /* As typed, so an emptied field stays empty while the number shows zero. */
    let typed = '300'
    let locale = 'cs-CZ'
    let format = FORMATS[0]!

    function show(value: number): void {
      typed = String(value)
      void handle.update()
    }

    return () => {
      let value = Number(typed)
      return (
        <div mix={demoStyle}>
          <div mix={stageStyle}>
            <RollingNumber format={format.options} locale={locale} value={value} />
          </div>

          <div mix={fieldsStyle}>
            <Field>
              <FieldLabel>Hodnota</FieldLabel>
              <FieldInput
                mix={on('input', (event) => {
                  /* An unfinished number (`-`, `1e`) reads as empty, and writing that back would
                     delete it. */
                  if (event.currentTarget.validity.badInput) return
                  typed = event.currentTarget.value
                  void handle.update()
                })}
                step="any"
                type="number"
                value={typed}
              />
            </Field>
            <Field>
              <FieldLabel>Jazyk</FieldLabel>
              <FieldSelect
                mix={on('change', (event) => {
                  locale = event.currentTarget.value
                  void handle.update()
                })}
                value={locale}
              >
                {LOCALES.map(({ label, value }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </FieldSelect>
            </Field>
            <Field>
              <FieldLabel>Formát</FieldLabel>
              <FieldSelect
                mix={on('change', (event) => {
                  let chosen = event.currentTarget.value
                  format = FORMATS.find((option) => option.value === chosen) ?? format
                  void handle.update()
                })}
                value={format.value}
              >
                {FORMATS.map(({ label, value }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </FieldSelect>
            </Field>
          </div>

          <div aria-label="Rychlé hodnoty" mix={presetsStyle} role="group">
            {STEPS.map(({ label, step }) => (
              <Button
                key={label}
                mix={on('click', () => show(value + step))}
                size="sm"
                type="button"
                variant="outline"
              >
                {label}
              </Button>
            ))}
            {PRESETS.map((preset) => (
              <Button
                key={preset}
                mix={on('click', () => show(preset))}
                size="sm"
                type="button"
                variant="outline"
              >
                {preset.toLocaleString('cs-CZ')}
              </Button>
            ))}
          </div>
        </div>
      )
    }
  },
)
