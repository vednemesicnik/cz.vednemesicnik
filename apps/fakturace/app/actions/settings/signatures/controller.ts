import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import { createAppointSignatoryAction, createAskSignatoryAction } from './appoint-signatory.ts'
import { createCheckSignatoryAction } from './check-signatory.ts'
import type { SignaturesDependencies } from './dependencies.ts'
import { createAskRemoveSignatureAction, removeSignature } from './remove-signature.ts'

/**
 * _Podpisy_ in Settings (`9a`, `9n`). Every action is an administrator's; the store checks it again
 * inside the change, so a role lost meanwhile is seen.
 */
export default function createSignaturesController(dependencies: SignaturesDependencies) {
  return createController(routes.settings.signatures, {
    actions: {
      appointSignatory: createAppointSignatoryAction(dependencies),
      askRemove: createAskRemoveSignatureAction(dependencies),
      askSignatory: createAskSignatoryAction(dependencies),
      checkSignatory: createCheckSignatoryAction(dependencies),
      remove: removeSignature,
    },
  })
}
