import { createAction } from 'remix/router'

import { accessOf } from '../../auth/access.server.ts'
import type { Guide } from '../../data/guides.server.ts'
import { now } from '../../domain/time.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { formText } from '../settings/change-steps.ts'
import { eventTime } from './event-time.ts'
import { canWrite, readableGuide, visibilityKey, visibilityOptions } from './guide-access.ts'
import { checkGuide, type GuideValues, previewErrors, readGuideValues } from './guide-form.ts'
import type { EditedGuide } from './guide-form-page.tsx'
import { notKeeper, toGuide } from './guide-steps.ts'
import { NOT_SAVED_MESSAGE, SAVED_MESSAGE, whoOf } from './guide-words.ts'
import { type GuideDependencies, renderGuideForm, renderMissing } from './render-guides.tsx'

function editedOf(guide: Guide, version = guide.version): EditedGuide {
  return { isShared: guide.sectionId === null, key: guide.key, title: guide.title, version }
}

function valuesOf(guide: Guide): GuideValues {
  return {
    body: guide.body,
    key: guide.key,
    title: guide.title,
    visibility: visibilityKey(guide.sectionId),
  }
}

/** _Upravit návod_ (`13a`), filled in as the guide stands. */
export function createShowEditGuideAction(dependencies: GuideDependencies) {
  return createAction(routes.guides.edit, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { membership } = await accessOf(context, person)
      let guide = await readableGuide(dependencies.guides, membership, context.params.key)
      if (guide === null || !canWrite(membership, guide.sectionId)) {
        return renderMissing(context, person)
      }
      return renderGuideForm(context, dependencies, membership, {
        errors: {},
        guide: editedOf(guide),
        person,
        values: valuesOf(guide),
      })
    },
  })
}

/**
 * The edit sent, on the version its form was drawn with. _Náhled_ draws it again and stores
 * nothing, keeping that version. _Uložit návod_ stores it once its fields hold; when somebody
 * saved first, nothing is stored and the form comes back with the guide as it is now and the
 * person's own text beside it (`13c`, decision 12).
 */
export function createUpdateGuideAction(dependencies: GuideDependencies) {
  return createAction(routes.guides.update, {
    middleware: [requirePerson()],
    async handler(context) {
      let { guides } = dependencies
      let person = context.auth.identity
      let { keeper, membership } = await accessOf(context, person)
      let guide = await readableGuide(guides, membership, context.params.key)
      if (guide === null || !canWrite(membership, guide.sectionId)) {
        return renderMissing(context, person)
      }

      let version = Number(formText(context, 'version'))
      let drawn = editedOf(guide, version)
      let values = { ...readGuideValues(context), key: guide.key }
      if (formText(context, 'intent') === 'preview') {
        let errors = previewErrors(values)
        let isRefused = Object.keys(errors).length > 0
        return renderGuideForm(
          context,
          dependencies,
          membership,
          { errors, guide: drawn, person, preview: isRefused ? undefined : values.body, values },
          { status: isRefused ? 400 : 200 },
        )
      }

      let writable = new Set(visibilityOptions(membership, guide.key).map(({ key }) => key))
      let check = checkGuide(values, guide.key, writable)
      if (!check.ok) {
        return renderGuideForm(
          context,
          dependencies,
          membership,
          { errors: check.errors, guide: drawn, person, values: check.values },
          { status: 400 },
        )
      }

      let result = await guides.update(keeper, guide.id, version, check.draft, now())
      if (result.ok) return toGuide(context, guide.key, SAVED_MESSAGE)
      if (result.reason === 'not-found') return renderMissing(context, person)
      if (result.reason !== 'changed') return notKeeper(context, guide.key, NOT_SAVED_MESSAGE)

      let current = await readableGuide(guides, membership, guide.key)
      if (current === null) return renderMissing(context, person)
      return renderGuideForm(
        context,
        dependencies,
        membership,
        {
          errors: {},
          guide: editedOf(current),
          person,
          savedMeanwhile: {
            time: eventTime(current.updatedAt),
            unsaved: values.body,
            who: whoOf(current.updatedBy),
          },
          values: valuesOf(current),
        },
        { status: 409 },
      )
    },
  })
}
