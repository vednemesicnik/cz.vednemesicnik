import type { Handle } from 'remix/component'

import type { SettingsFormErrors, SettingsFormValues } from '../../domain/public/settings-form.ts'
import { routes } from '../../routes.ts'
import { CsrfField } from '../../ui/csrf-field.tsx'
import { Field, gridStyle, SelectField, stackStyle } from '../../ui/field.tsx'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { primaryButton } from '../../ui/public/button.ts'
import { recurrencePlansIssuing } from '../../ui/public/plurals.ts'
import { sectionColumnStyle } from './section-column.ts'

/**
 * Údaje spolku — who the association is on the document, and who signs for it.
 *
 * Every field here but one is copied onto an invoice at the moment it is created and never
 * again, which is why the screen says so under its heading rather than leaving somebody to
 * discover it from a draft that printed an old address. *Za spolek podepisuje* is the one:
 * it is read at issue, and the subtitle carries that difference rather than hiding it under
 * a plural that would then be false.
 *
 * One flat list of fields and no `Fieldset`. `9a` gives a section screen a single heading —
 * its own — and a legend under it would name the screen twice. Grouping headings belong to
 * Číselníky, which is the one section holding two lists that need telling apart.
 */

const FORM_ID = 'settings-organization-form'

/** The pickable accounts, display-name order — everybody who has ever signed in. */
export type SigningAccount = {
  displayName: string
  id: string
}

export type OrganizationPageProps = {
  accounts: readonly SigningAccount[]
  editor?: LayoutEditor
  /**
   * How many standing orders would write an invoice with no signature strip on it — zero
   * unless nobody is appointed to sign.
   *
   * A count rather than a flag because the sentence prints it: what makes the state worth
   * a banner is that documents are already going out that way, and how many rules are doing
   * it is the difference between an oversight and a habit.
   */
  unsignedPlans: number
  errors: SettingsFormErrors
  orgName: string
  values: SettingsFormValues
}

export function OrganizationPage(handle: Handle<OrganizationPageProps>) {
  return () => {
    let { accounts, editor, errors, orgName, unsignedPlans, values } = handle.props

    return (
      <Layout
        actions={
          <button form={FORM_ID} mix={primaryButton} type="submit">
            Uložit
          </button>
        }
        /* No action link on it: the field that puts the banner out stands directly below,
           and a link would lead to the screen somebody is already on. */
        banner={
          unsignedPlans === 0
            ? undefined
            : `Za spolek nikdo nepodepisuje — ${recurrencePlansIssuing(unsignedPlans)} faktury bez podpisového pruhu.`
        }
        breadcrumbs={[
          { href: routes.settings.index.href(), label: 'Nastavení' },
          { label: 'Údaje spolku' },
        ]}
        editor={editor}
        heading="Údaje spolku"
        orgName={orgName}
        section="settings"
        subtitle="Kopírují se do faktury v okamžiku jejího vytvoření — kdo za spolek podepisuje, se bere až při vystavení."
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
              *Zatím nikdo* is in the list always, not only when it is empty: without it an
              appointment could be made and never taken back, and a field that only ratchets
              one way is a field somebody has to ask us to reset.

              The options are the accounts that have signed in — an account is written on
              first sign-in, so somebody who has never opened the app is not here to pick.
              That is stated in the hint rather than left to be discovered.
            */}
            <SelectField
              hint="Za koho se vystavují opakované faktury. Na faktuře se pak tiskne jeho jméno a podpis; dokud tu nikdo není, netiskne se ani jedno."
              label="Za spolek podepisuje"
              name="signingAccountId"
              options={[
                ...accounts.map((account) => ({ label: account.displayName, value: account.id })),
                { label: 'Zatím nikdo', value: '' },
              ]}
              value={values.signingAccountId}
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
