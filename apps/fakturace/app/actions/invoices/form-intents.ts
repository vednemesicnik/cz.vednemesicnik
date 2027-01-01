import type { Customer } from '../../domain/customer.ts'
import {
  applyPickedCustomer,
  applyRegistryParty,
  checkIco,
  createEmptyItem,
  noErrors,
} from '../../domain/invoice-form.ts'
import type { InvoiceFormErrors, InvoiceFormValues } from '../../domain/invoice-form.ts'
import type { RegistryNote } from '../../domain/public/registry.ts'
import { LOOKUP_REGISTRY_INTENT, registryNote } from '../../domain/public/registry.ts'
import { startingUnit } from '../../domain/public/units.ts'
import type { Registry as BusinessRegistry } from '../../registry/registry.server.ts'

/** The form's `Náhled`, read by both handlers that save one. */
export const SAVE_AND_PREVIEW = 'save-and-preview'

/** The form's _Vystavit…_, which saves the draft and asks how to go on. */
export const ISSUE = 'issue'

const REMOVE_ITEM_PREFIX = 'remove-item:'

/** The form back on screen after an act that saves nothing. */
type FormRedraw = {
  /** Only a refused act has any; the rest leave the fields as quiet as they were. */
  errors?: InvoiceFormErrors
  registry?: RegistryNote
  values: InvoiceFormValues
}

/**
 * Handles the buttons that put the form back on screen rather than saving it.
 *
 * Adding and removing a row is a server round trip: the browser posts the whole
 * form, the server changes the row set and re-renders with everything the user had
 * already typed still in place. No validation runs — the person is still filling the
 * form in and has not asked for it to be checked.
 *
 * Returns what to redraw, or `null` when the intent was one of the saves.
 */
export async function applyNonSavingIntent(
  intent: string,
  values: InvoiceFormValues,
  customers: readonly Customer[],
  registry: BusinessRegistry,
  units: readonly string[],
): Promise<FormRedraw | null> {
  if (intent === 'pick-customer') {
    return { values: applyPickedCustomer(values, customers) }
  }

  if (intent === LOOKUP_REGISTRY_INTENT) {
    return await lookUpRegistry(values, registry)
  }

  if (intent === 'add-item') {
    return { values: { ...values, items: [...values.items, createEmptyItem(startingUnit(units))] } }
  }

  if (intent.startsWith(REMOVE_ITEM_PREFIX)) {
    let index = Number(intent.slice(REMOVE_ITEM_PREFIX.length))
    // The last row may go too: an empty table has its own way back, *+ První položka* (`9c/6`).
    return {
      values: { ...values, items: values.items.filter((_unused, position) => position !== index) },
    }
  }

  return null
}

/**
 * *Načíst z ARES* as a round trip — what runs when no island intercepted the press.
 *
 * An IČO that cannot be one is refused at its field and never sent: the press is the refused
 * act that lights the error (`9c`, 16 Sep 2026). Every answer after that renders its sentence
 * (`9c/5`), and only `found` writes anything, into the billing block alone.
 */
async function lookUpRegistry(
  values: InvoiceFormValues,
  registry: BusinessRegistry,
): Promise<FormRedraw> {
  let icoError = checkIco(values.customer.identificationNumber, { isRequired: true })
  if (icoError !== undefined) {
    let errors = noErrors()
    errors.customer.identificationNumber = icoError
    return { errors, values }
  }

  let lookup = await registry.lookup(values.customer.identificationNumber)

  return {
    registry: registryNote(lookup, values.customer.taxNumber),
    values: lookup.status === 'found' ? applyRegistryParty(values, lookup.party) : values,
  }
}
