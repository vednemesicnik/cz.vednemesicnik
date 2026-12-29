import type { Handle } from 'remix/component'

import type { SettingsFormErrors, SettingsFormValues } from '../../domain/public/settings-form.ts'
import { routes } from '../../routes.ts'
import { CsrfField } from '../../ui/csrf-field.tsx'
import { Field, gridStyle, stackStyle } from '../../ui/field.tsx'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { primaryButton } from '../../ui/public/button.ts'
import { sectionColumnStyle } from './section-column.ts'

/**
 * Údaje spolku — who the association is on the document.
 *
 * Saving this copies every field onto the open drafts, and an issued invoice keeps its own
 * (`stampOpenDrafts`), which the line under the heading says.
 *
 * One flat list of fields and no `Fieldset`. `9a` gives a section screen a single heading —
 * its own — and a legend under it would name the screen twice. Grouping headings belong to
 * Číselníky, which is the one section holding two lists that need telling apart.
 */

const FORM_ID = 'settings-organization-form'

export type OrganizationPageProps = {
  editor?: LayoutEditor
  errors: SettingsFormErrors
  orgName: string
  values: SettingsFormValues
}

export function OrganizationPage(handle: Handle<OrganizationPageProps>) {
  return () => {
    let { editor, errors, orgName, values } = handle.props

    return (
      <Layout
        actions={
          <button form={FORM_ID} mix={primaryButton} type="submit">
            Uložit
          </button>
        }
        breadcrumbs={[
          { href: routes.settings.index.href(), label: 'Nastavení' },
          { label: 'Údaje spolku' },
        ]}
        editor={editor}
        heading="Údaje spolku"
        orgName={orgName}
        section="settings"
        subtitle="Uložením změníte údaje dodavatele ve všech konceptech, ale vystavené faktury zůstanou beze změny."
        title="Údaje spolku"
      >
        <form
          action={routes.settings.saveOrganization.href()}
          id={FORM_ID}
          method="post"
          mix={sectionColumnStyle}
          data-rmx-reset-scroll="false"
        >
          <CsrfField />
          <div mix={stackStyle}>
            <Field
              error={errors.supplier.name}
              label="Název"
              name="supplier.name"
              required
              value={values.supplier.name}
            />
            <Field label="Ulice a číslo" name="supplier.street" value={values.supplier.street} />
            <div mix={gridStyle}>
              <Field label="PSČ" name="supplier.zip" numeric value={values.supplier.zip} />
              <Field label="Obec" name="supplier.city" value={values.supplier.city} />
            </div>
            <div mix={gridStyle}>
              <Field
                error={errors.supplier.ico}
                label="IČO"
                name="supplier.ico"
                numeric
                value={values.supplier.ico}
              />
              <Field label="Web" name="supplier.web" value={values.supplier.web} />
            </div>
            <Field
              error={errors.supplier.email}
              label="E‑mail"
              name="supplier.email"
              type="email"
              value={values.supplier.email}
            />
            <Field
              label="Zápis ve spolkovém rejstříku"
              name="supplier.registration"
              value={values.supplier.registration}
            />
            {/*
              A locked field rather than a heading and a paragraph: `9a` draws the mode as a
              value you can read and cannot change, with the reason underneath — which is the
              app's own shape for a field somebody will try to edit and must not (Vystavení a historie,
              *Zamčené pole*: it stays readable and the reason stands directly below it).

              Disabled, so the browser leaves it out of the submission entirely — which is why
              `readOrganizationForm` has no field for it and could not be made to read one.
              Nothing stores a VAT mode at all, so the value is the constant the document
              already prints under.

              The sentence takes the app as its subject because it explains the lock, not the
              value: the value is the field itself, one line above. It promises nothing —
              the association will not register for VAT, so a sentence about a switch
              elsewhere or later would be describing a feature nobody will build.
            */}
            <Field
              disabled
              hint="Aplikace podporuje pouze režim neplátce DPH."
              label="Režim DPH"
              name="vatMode"
              value="Neplátce DPH"
            />
            <Field label="Poznámka k DPH" name="invoice.vatNote" value={values.invoice.vatNote} />
          </div>
        </form>
      </Layout>
    )
  }
}
