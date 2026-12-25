import { randomInt } from 'node:crypto'

import { CODE_ALPHABET } from './code.ts'

function characters(count: number): string {
  return Array.from({ length: count }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join(
    '',
  )
}

/**
 * What an application for membership is named by, `VDM-7K3Q-2P` (`10w`), the same shape the web's
 * applications have. It proves nothing and opens nothing: it helps to find an application somebody
 * asks about.
 */
export function newApplicationCode(): string {
  return `VDM-${characters(4)}-${characters(2)}`
}
