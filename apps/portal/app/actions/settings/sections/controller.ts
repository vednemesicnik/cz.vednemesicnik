import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import {
  createAddSectionAction,
  createShowAddSectionAction,
  type SectionActionDependencies,
} from './add-section.tsx'
import { createShowEditSectionAction, createUpdateSectionAction } from './edit-section.tsx'
import { createMoveSectionAction } from './move-section.ts'
import { createAskRemoveSectionAction, createRemoveSectionAction } from './remove-section.tsx'

/**
 * Settings › _Sekce_ (`20a`, `20b`): adding, editing and removing a section, each a dialog, and
 * moving one in the order mode.
 */
export default function createSectionsController(dependencies: SectionActionDependencies) {
  return createController(routes.settings.sections, {
    actions: {
      add: createShowAddSectionAction(dependencies),
      create: createAddSectionAction(dependencies),
      edit: createShowEditSectionAction(dependencies),
      update: createUpdateSectionAction(dependencies),
      askRemove: createAskRemoveSectionAction(dependencies),
      remove: createRemoveSectionAction(dependencies),
      move: createMoveSectionAction(dependencies),
    },
  })
}
