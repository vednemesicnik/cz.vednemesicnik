import { tied } from '@vednemesicnik/ui/public/typography.ts'

/** Why a public form or its code step sent no code (`10a`, `10b`): one of the app's limits. */
export type FormRefusal =
  | { kind: 'daily-cap' }
  | { kind: 'network' }
  /** Three codes to the address within the hour; the next one can go at `at`. */
  | { at: string; kind: 'address' }

export function refusalText(refusal: FormRefusal): string {
  switch (refusal.kind) {
    case 'network':
      return tied`Zkuste to znovu za hodinu. Z tohoto připojení už přišlo příliš mnoho žádostí.`
    case 'daily-cap':
      return tied`O kód zkuste požádat později.`
    case 'address':
      return tied`O další kód požádejte nejdřív v ${refusal.at}.`
  }
}
