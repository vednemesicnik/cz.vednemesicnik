import { createController } from 'remix/router'

import { routes } from '../../../routes.ts'
import { accept, type AcceptDependencies, askAccept } from './accept.ts'
import { askRefuse, refuse, type RefuseDependencies } from './refuse.ts'

/**
 * The two ways an enrolment is decided (`22d`, `22f`), each a dialog over it at its own address.
 * The pages under them, the correction of the name and _Poslat znovu_ are at the addresses every
 * kind shares (`../requests/`).
 */
export default function createEnrolmentsController(
  dependencies: AcceptDependencies & RefuseDependencies,
) {
  return createController(routes.admin.enrolments, {
    actions: {
      accept: accept(dependencies),
      askAccept: askAccept(dependencies),
      askRefuse: askRefuse(dependencies),
      refuse: refuse(dependencies),
    },
  })
}
