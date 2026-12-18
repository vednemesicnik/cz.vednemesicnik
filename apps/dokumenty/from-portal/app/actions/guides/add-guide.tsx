import { createAction } from 'remix/router'

import { accessOf } from '../../auth/access.server.ts'
import { now } from '../../domain/time.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { formText } from '../settings/change-steps.ts'
import { initialVisibility, readableGuide, visibilityOptions } from './guide-access.ts'
import { checkGuide, previewErrors, readGuideValues, withOfferedKey } from './guide-form.ts'
import { toGuide } from './guide-steps.ts'
import { CREATED_MESSAGE, keyTaken, VISIBILITY_MISSING } from './guide-words.ts'
import { type GuideDependencies, renderGuideForm, renderMissing } from './render-guides.tsx'

/**
 * _Nový návod_ (`13b`), on the section whose members keep content. Somebody who may write no guide
 * gets `12e`, as for any address they cannot use.
 */
export function createShowAddGuideAction(dependencies: GuideDependencies) {
  return createAction(routes.guides.add, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { membership } = await accessOf(context, person)
      if (visibilityOptions(membership, '').length === 0) return renderMissing(context, person)

      let values = { body: '', key: '', title: '', visibility: initialVisibility(membership) }
      return renderGuideForm(context, dependencies, membership, {
        errors: {},
        guide: null,
        person,
        values,
      })
    },
  })
}

/**
 * The form of a new guide sent: _Náhled_ draws it again with the preview and stores nothing;
 * _Přidat návod_ stores it once its fields hold, and a taken key names the guide that has it when
 * the person may read that guide.
 */
export function createAddGuideAction(dependencies: GuideDependencies) {
  return createAction(routes.guides.create, {
    middleware: [requirePerson()],
    async handler(context) {
      let { guides } = dependencies
      let person = context.auth.identity
      let { keeper, membership } = await accessOf(context, person)
      let options = visibilityOptions(membership, '')
      if (options.length === 0) return renderMissing(context, person)

      let values = readGuideValues(context)
      if (formText(context, 'intent') === 'preview') {
        let errors = previewErrors(values)
        let isRefused = Object.keys(errors).length > 0
        return renderGuideForm(
          context,
          dependencies,
          membership,
          {
            errors,
            guide: null,
            person,
            preview: isRefused ? undefined : values.body,
            values: withOfferedKey(values, null),
          },
          { status: isRefused ? 400 : 200 },
        )
      }

      let check = checkGuide(values, null, new Set(options.map(({ key }) => key)))
      if (!check.ok) {
        return renderGuideForm(
          context,
          dependencies,
          membership,
          { errors: check.errors, guide: null, person, values: check.values },
          { status: 400 },
        )
      }

      let result = await guides.create(keeper, check.key, check.draft, now())
      if (!result.ok && result.reason === 'key-taken') {
        let holder = await readableGuide(guides, membership, check.key)
        return renderGuideForm(
          context,
          dependencies,
          membership,
          { errors: { key: keyTaken(holder?.title ?? null) }, guide: null, person, values },
          { status: 400 },
        )
      }
      if (result.ok) return toGuide(context, check.key, CREATED_MESSAGE)
      /* The right to the chosen place went while the form stood open, or its section was removed:
         the form comes back with the text, to be placed again. */
      return renderGuideForm(
        context,
        dependencies,
        membership,
        { errors: { visibility: VISIBILITY_MISSING }, guide: null, person, values },
        { status: 400 },
      )
    },
  })
}
