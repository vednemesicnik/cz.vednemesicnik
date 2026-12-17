import type { Handle } from 'remix/component'
import { css } from 'remix/component'
import { CsrfField } from '@vednemesicnik/ui/csrf-field/component.tsx'
import { Button } from '@vednemesicnik/ui/public/button/component.tsx'
import { Dialog } from '@vednemesicnik/ui/public/dialog/component.tsx'
import { DialogActions } from '@vednemesicnik/ui/public/dialog-actions/component.tsx'
import { DialogBody } from '@vednemesicnik/ui/public/dialog-body/component.tsx'
import { DialogCancel } from '@vednemesicnik/ui/public/dialog-cancel/component.tsx'
import { DialogTitle } from '@vednemesicnik/ui/public/dialog-title/component.tsx'
import { Field } from '@vednemesicnik/ui/public/field/component.tsx'
import { FieldInput } from '@vednemesicnik/ui/public/field-input/component.tsx'
import { FieldLabel } from '@vednemesicnik/ui/public/field-label/component.tsx'
import { FieldSelect } from '@vednemesicnik/ui/public/field-select/component.tsx'
import { RequiredLegend } from '@vednemesicnik/ui/public/required-legend/component.tsx'

import { routes } from '../../routes.ts'
import type { LinkErrors, LinkValues } from './link-form.ts'
import { DESCRIPTION_MAX_LENGTH, LABEL_MAX_LENGTH, URL_HINT, URL_MAX_LENGTH } from './link-words.ts'

/** The link's dialog (`15b`): a new one, or one that exists, at the version it was drawn with. */
export type LinkQuestion = {
  errors: LinkErrors
  link: { id: string; version: number } | null
  /** The sections the person may keep, in their order, then _Pro všechny_. */
  options: readonly { key: string; name: string }[]
  values: LinkValues
}

const formStyle = css({ display: 'flex', flexDirection: 'column', gap: '16px' })

/** The first field the server refused, which takes focus when the dialog comes back. */
function firstRefused(errors: LinkErrors): keyof LinkErrors | null {
  for (let field of ['label', 'url', 'description', 'section'] as const) {
    if (errors[field] !== undefined) return field
  }
  return null
}

/**
 * `15b`, adding and editing a link: its label, its address, an optional description and its
 * section, which starts at the one whose head the person came from. Moving it to another section
 * is choosing that one here.
 */
export function LinkDialog(handle: Handle<{ question: LinkQuestion }>) {
  return () => {
    let { errors, link, options, values } = handle.props.question
    let refused = firstRefused(errors)
    let focus = (field: keyof LinkErrors) =>
      refused === field || (refused === null && field === 'label') ? true : undefined
    let action =
      link === null ? routes.links.create.href() : routes.links.update.href({ id: String(link.id) })
    let back = `${routes.links.index.href()}#section-${values.section}`

    return (
      <Dialog maxWidth="480px">
        {/* A whole page (`data-rmx-document`): `autofocus` on a refused field only takes effect
            when a document loads. */}
        <form action={action} data-rmx-document method="post" mix={formStyle} noValidate>
          <CsrfField />
          {link === null ? null : (
            <input name="version" type="hidden" value={String(link.version)} />
          )}
          <DialogTitle>{link === null ? 'Přidat odkaz' : 'Upravit odkaz'}</DialogTitle>
          <DialogBody>
            <RequiredLegend />
            <Field error={errors.label} isRequired>
              <FieldLabel>Popisek</FieldLabel>
              <FieldInput
                autocomplete="off"
                autofocus={focus('label')}
                maxlength={LABEL_MAX_LENGTH}
                name="label"
                value={values.label}
              />
            </Field>
            <Field error={errors.url} hint={URL_HINT} isRequired>
              <FieldLabel>Adresa</FieldLabel>
              <FieldInput
                autocapitalize="none"
                autocomplete="off"
                autocorrect="off"
                autofocus={focus('url')}
                maxlength={URL_MAX_LENGTH}
                name="url"
                placeholder="https://"
                spellcheck={false}
                type="url"
                value={values.url}
              />
            </Field>
            <Field error={errors.description} isOptional>
              <FieldLabel>Popis</FieldLabel>
              <FieldInput
                autocomplete="off"
                autofocus={focus('description')}
                maxlength={DESCRIPTION_MAX_LENGTH}
                name="description"
                value={values.description}
              />
            </Field>
            <Field error={errors.section}>
              <FieldLabel>Sekce</FieldLabel>
              <FieldSelect autofocus={focus('section')} name="section">
                {options.map((option) => (
                  <option selected={option.key === values.section} value={option.key}>
                    {option.name}
                  </option>
                ))}
              </FieldSelect>
            </Field>
          </DialogBody>
          <DialogActions>
            <DialogCancel href={back}>Zpět</DialogCancel>
            <Button size="sm" type="submit">
              {link === null ? 'Přidat odkaz' : 'Uložit'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    )
  }
}
