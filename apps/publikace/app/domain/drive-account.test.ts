import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { accountWords, disconnectedBanner, notConnectedBanner } from './drive-account.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'

/** The tied text as typed: `tied` keeps one-letter words with the next one. */
function plain(text: string): string {
  return text.replaceAll(NBSP, ' ')
}

const EXPECTED = 'publikace.app@vednemesicnik.test'

describe('the words of 14g and 14c (fxmhsx1r)', () => {
  it('asks Google for the files on Drive', () => {
    assert.equal(accountWords(true).permission, 'pracovat se soubory na Disku')
  })

  it('names the account short in the banners', () => {
    assert.equal(
      notConnectedBanner(EXPECTED),
      'Připojte účet publikace.app@. Bez připojení nejde zakládat vydání ani pracovat se soubory na Disku.',
    )
    assert.equal(
      disconnectedBanner(EXPECTED),
      'Znovu připojte účet publikace.app@. Bez připojení nejde zakládat vydání ani pracovat se soubory na Disku.',
    )
  })

  it('names the Registr on the card only when the deployment has one (14j, 14c)', () => {
    assert.equal(
      plain(accountWords(true).texts.connected),
      'Pod tímto účtem běží úlohy na pozadí. Aplikace pod ním zakládá složky a dokumenty na sdíleném disku a zapisuje do Registru a Evidence. Soubory patří disku.',
    )
    assert.equal(
      plain(accountWords(false).texts.connected),
      'Pod tímto účtem běží úlohy na pozadí. Aplikace pod ním zakládá složky a dokumenty na sdíleném disku a zapisuje do Evidence. Soubory patří disku.',
    )
    assert.equal(
      plain(accountWords(true).texts.disconnected),
      'Připojte účet znovu, aby aplikace mohla pracovat se soubory na Disku. Po připojení účtu aplikace do Registru a Evidence doplní všechny čekající změny.',
    )
    assert.equal(
      plain(accountWords(false).texts.disconnected),
      'Připojte účet znovu, aby aplikace mohla pracovat se soubory na Disku. Po připojení účtu aplikace do Evidence doplní všechny čekající změny.',
    )
  })
})
