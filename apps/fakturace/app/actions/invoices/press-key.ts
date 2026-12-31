import { isFormKey } from '@vednemesicnik/server-kit/key.server.ts'

import type { ActKey } from '../../domain/invoice.ts'

/**
 * Which press this submission is, or nothing when the form carried no key.
 *
 * A value that is not a key the server makes counts as none, and the act is performed: CSRF
 * already decides who may post, and the key only tells a repeated press from a new one.
 */
export function pressed(formData: FormData): ActKey {
  let key = formData.get('actKey')

  return isFormKey(key) ? key : null
}
