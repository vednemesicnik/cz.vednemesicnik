/** Who the fake app's donation requests come from, in turn: one of each type of donor. */
export const FAKE_DONORS: readonly {
  account: readonly string[]
  birthDate?: string
  city: string
  companyName?: string
  companyNumber?: string
  donorType: string
  /** The address before its `@`. */
  email: string
  firstName?: string
  lastName?: string
  message: string
  postalCode: string
  street: string
}[] = [
  {
    account: ['1234567899/0800', 'SK75 0900 0000 0012 3456 7899'],
    birthDate: '14. 5. 1990',
    city: 'České Budějovice',
    donorType: 'person',
    email: 'jana.novotna',
    firstName: 'Jana',
    lastName: 'Novotná',
    message: 'Dar přišel ve dvou splátkách, druhá ze slovenského účtu.',
    postalCode: '370 01',
    street: 'Květná 12',
  },
  {
    account: ['2400500118/2010'],
    city: 'Olomouc',
    companyNumber: '12345679',
    donorType: 'sole_trader',
    email: 'ondrej.benes',
    firstName: 'Ondřej',
    lastName: 'Beneš',
    message: '',
    postalCode: '779 00',
    street: 'Polní 7',
  },
  {
    account: [
      '19000107/0300',
      '2400500118/2010',
      '1100200303/0100',
      '4300211/0600',
      '2900418364/0800',
      '7700100207/5500',
      '5500119/0300',
      '9100200/0100',
      '1234567899/0800',
      'SK75 0900 0000 0012 3456 7899',
    ],
    city: 'Větrní',
    companyName: 'Papírna U Řeky, s. r. o.',
    companyNumber: '12345679',
    donorType: 'company',
    email: 'papirna',
    message: '',
    postalCode: '382 11',
    street: 'Nábřežní 3',
  },
]
