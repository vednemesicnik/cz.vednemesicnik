import { createController } from 'remix/router'

import { routes } from '../../routes.ts'
import {
  createAddLinkAction,
  createShowAddLinkAction,
  type LinkActionDependencies,
} from './add-link.tsx'
import { createShowEditLinkAction, createUpdateLinkAction } from './edit-link.tsx'
import { createMoveLinkAction } from './move-link.ts'
import { createRemoveLinkAction } from './remove-link.ts'
import { createRestoreLinkAction } from './restore-link.ts'
import { createShowLinksAction } from './show-links.tsx'

/**
 * Odkazy (`15a`–`15d`): every signed-in person reads it; adding, editing, ordering and removing
 * are a member's of the association, in the sections they are in and _Pro všechny_.
 */
export default function createLinksController(dependencies: LinkActionDependencies) {
  return createController(routes.links, {
    actions: {
      index: createShowLinksAction(dependencies),
      add: createShowAddLinkAction(dependencies),
      create: createAddLinkAction(dependencies),
      edit: createShowEditLinkAction(dependencies),
      update: createUpdateLinkAction(dependencies),
      remove: createRemoveLinkAction(dependencies),
      restore: createRestoreLinkAction(dependencies),
      move: createMoveLinkAction(dependencies),
    },
  })
}
