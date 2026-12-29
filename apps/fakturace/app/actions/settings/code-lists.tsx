import type { Handle } from 'remix/component'
import { css } from 'remix/component'

import type { CodeListsFormErrors, CodeListsFormValues } from '../../domain/code-lists-form.ts'
import { MAX_UNIT_LENGTH } from '../../domain/public/units.ts'
import { routes } from '../../routes.ts'
import { CsrfField } from '../../ui/csrf-field.tsx'
import { Fieldset, stackStyle } from '../../ui/field.tsx'
import type { LayoutEditor } from '../../ui/layout-editor.ts'
import { Layout } from '../../ui/layout/component.tsx'
import { primaryButton } from '../../ui/public/button.ts'
import { inputStyle } from '../../ui/public/input-style.ts'

/**
 * Číselníky — the lists this app offers rather than asks somebody to type.
 *
 * One list so far, and a section like the other five: its own address, its own breadcrumb
 * and its own `Uložit`, which saves the list and nothing else. That separation is what keeps
 * a rarely-touched list out of the way of a frequently-touched one — the supplier's address
 * changes when the association moves, the units the first week somebody bills something new,
 * and one button over both would rewrite each every time the other was edited.
 */

const noteStyle = css({
  color: 'var(--color-ink-soft)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  margin: '0 0 12px',
  maxWidth: '62ch',
})

const textareaStyle = css({
  fontFamily: 'var(--font-mono)',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  minHeight: '220px',
  padding: '9px 11px',
  resize: 'vertical',
  width: '100%',
})

const errorStyle = css({
  color: 'var(--color-danger-ink)',
  display: 'block',
  fontSize: 'var(--font-size-xs)',
  lineHeight: 'var(--line-height-xs)',
  marginTop: '6px',
})

const FORM_ID = 'code-lists-form'

export type CodeListsPageProps = {
  editor?: LayoutEditor
  errors: CodeListsFormErrors
  orgName: string
  values: CodeListsFormValues
}

export function CodeListsPage(handle: Handle<CodeListsPageProps>) {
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
          { label: 'Číselníky' },
        ]}
        editor={editor}
        heading="Číselníky"
        orgName={orgName}
        section="settings"
        subtitle="Seznamy, které formuláře nabízejí místo volného psaní."
        title="Číselníky"
      >
        <form
          action={routes.settings.saveCodeLists.href()}
          id={FORM_ID}
          method="post"
          data-rmx-reset-scroll="false"
        >
          <CsrfField />
          <Fieldset legend="Měrné jednotky">
            <div mix={stackStyle}>
              <p mix={noteStyle}>
                Jedna jednotka na řádek, v pořadí, v jakém se mají nabízet — první je ta, kterou
                dostane nová položka. Na faktuře se tiskne přesně to, co je tady napsané, takže
                nejvýš {MAX_UNIT_LENGTH} znaků a bez popisu. Nabídku vždycky otevírá volba „—“ pro
                položky bez jednotky, jako je paušál nebo dar; tu do seznamu psát nemusíte.
              </p>
              {/*
                Removing a unit is safe and worth saying so on the screen: an invoice
                keeps its own copy of the unit as text, the same way it keeps the
                customer's address, so nothing already issued changes.
              */}
              <p mix={noteStyle}>
                Odebrání jednotky nemění doklady, které už ji mají vytištěné — mění jen to, co jde
                vybrat u nové položky.
              </p>
              <textarea
                aria-invalid={errors.units === undefined ? undefined : 'true'}
                aria-label="Měrné jednotky, jedna na řádek"
                mix={[inputStyle, textareaStyle]}
                name="units"
                rows={12}
                value={values.units}
              />
              {errors.units === undefined ? null : <span mix={errorStyle}>{errors.units}</span>}
            </div>
          </Fieldset>
        </form>
      </Layout>
    )
  }
}
