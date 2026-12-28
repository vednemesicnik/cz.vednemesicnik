import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { SettingsFormValues } from '../../domain/public/settings-form.ts'
import { routes } from '../../routes.ts'
import { CsrfField } from '../../ui/csrf-field.tsx'
import { stackStyle } from '../../ui/field.tsx'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { primaryButton } from '../../ui/public/button.ts'
import { inputStyle } from '../../ui/public/input-style.ts'
import { sectionColumnStyle } from './section-column.ts'

/**
 * E-maily — the texts an invoice and a reminder go out with by default.
 *
 * Nothing on this screen can be wrong, so nothing on it is validated: a template left empty
 * is a template the association meant to leave empty, and a misspelt placeholder is caught
 * where the message is composed, against the invoice it is composed from.
 */

const FORM_ID = 'settings-email-form'

const fieldStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '5px',
  minWidth: 0,
})

const labelStyle = css({
  color: 'var(--color-neutral-700)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
})

/* Mixed onto `inputStyle`, which carries the size — so the leading is `sm`'s. */
const textareaStyle = css({
  fontFamily: 'var(--font-body)',
  lineHeight: 'var(--line-height-sm)',
  minHeight: '120px',
  resize: 'vertical',
})

const hintStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-2xs)',
  lineHeight: 'var(--line-height-2xs)',
})

/**
 * A multi-line field.
 *
 * Not part of `Field`, which is deliberately an `<input>`: the invoice form's fields are all
 * single-line and giving that component a second element type would make every call site
 * read as though it had a choice to make. The e-mail templates are the only multi-line
 * values in the app.
 */
function Textarea(handle: Handle<{ hint?: string; label: string; name: string; value: string }>) {
  return () => {
    let { hint, label, name, value } = handle.props
    let id = `field-${name.replace(/\./g, '-')}`

    return (
      <label mix={fieldStyle} for={id}>
        <span mix={labelStyle}>{label}</span>
        <textarea id={id} mix={[inputStyle, textareaStyle]} name={name} rows={5} value={value} />
        {hint === undefined ? null : <span mix={hintStyle}>{hint}</span>}
      </label>
    )
  }
}

export type EmailPageProps = {
  editor?: LayoutEditor
  orgName: string
  values: SettingsFormValues
}

export function EmailPage(handle: Handle<EmailPageProps>) {
  return () => {
    let { editor, orgName, values } = handle.props

    return (
      <Layout
        actions={
          <button form={FORM_ID} mix={primaryButton} type="submit">
            Uložit
          </button>
        }
        breadcrumbs={[
          { href: routes.settings.index.href(), label: 'Nastavení' },
          { label: 'E‑maily' },
        ]}
        editor={editor}
        heading="E‑maily"
        orgName={orgName}
        section="settings"
        subtitle="Výchozí texty. Před odesláním jdou u každé faktury upravit."
        title="E‑maily"
      >
        <form
          action={routes.settings.saveEmail.href()}
          id={FORM_ID}
          method="post"
          mix={sectionColumnStyle}
          data-rmx-reset-scroll="false"
        >
          <CsrfField />
          <div mix={stackStyle}>
            <Textarea
              hint="Značky {cislo}, {castka}, {splatnost}, {odberatel}, {predmet} a {dodavatel} vyplní aplikace z faktury, ke které se e‑mail skládá. Text jde před odesláním u každé faktury upravit."
              label="Text e‑mailu s fakturou"
              name="invoice.emailTemplate"
              value={values.invoice.emailTemplate}
            />
            <Textarea
              label="Text upomínky"
              name="invoice.reminderTemplate"
              value={values.invoice.reminderTemplate}
            />
          </div>
        </form>
      </Layout>
    )
  }
}
